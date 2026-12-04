"""Historical Uniswap v4 liquidity analysis and defensive execution benchmarks."""

from __future__ import annotations

import asyncio
import hashlib
import json
import math
from collections import Counter
from dataclasses import asdict
from itertools import combinations
from time import perf_counter
from typing import Any

from quantum_backend_v2.application.amm_market_data import (
    ARBITRUM_ONE_CHAIN_ID,
    POOL_ID,
    POOL_MANAGER,
    TICK_SPACING,
    Swap,
    SwapWindow,
)
from quantum_backend_v2.application.amm_qaoa import optimize_ranges
from quantum_backend_v2.application.amm_quantum_risk import MAX_SCENARIO_BINS, estimate_exposure
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher

_RANGE_COUNT_MIN = 4
_RANGE_COUNT_MAX = 6
_MIN_TICK = -887270
_MAX_TICK = 887270
_USDC_UNIT = 10**6
_Q96 = 2**96
_PIPS = 10**6
_FIXED = (1, 2)


def validate_ranges(ranges: tuple[tuple[int, int], ...]) -> None:
    if not _RANGE_COUNT_MIN <= len(ranges) <= _RANGE_COUNT_MAX or len(set(ranges)) != len(ranges):
        raise ValueError("Provide four to six distinct candidate ranges.")
    if any(
        not _MIN_TICK <= lower < upper <= _MAX_TICK or lower % TICK_SPACING or upper % TICK_SPACING
        for lower, upper in ranges
    ):
        raise ValueError("Ranges must be within v4 bounds and aligned to 10 ticks.")


def _covered(swaps: tuple[Swap, ...], ranges: tuple[tuple[int, int], ...]) -> int:
    return sum(
        abs(swap.amount1)
        for swap in swaps
        if any(lower <= swap.tick < upper for lower, upper in ranges)
    )


def _holding(sqrt_price: float, lower: float, upper: float) -> tuple[float, float]:
    price = min(max(sqrt_price, lower), upper)
    return 1 / price - 1 / upper, price - lower


def _position(
    start: Swap,
    swaps: tuple[Swap, ...],
    ranges: tuple[tuple[int, int], ...],
    capital_usdc: float,
    gas_usdc: float,
) -> dict[str, float | int]:
    start_sqrt = start.sqrt_price_x96 / _Q96
    end_sqrt = swaps[-1].sqrt_price_x96 / _Q96
    end_price = end_sqrt**2
    allocation = capital_usdc * _USDC_UNIT / len(ranges)
    position_value = hold_value = fees_value = 0.0
    fee_bearing_swaps = 0
    allocations = []
    for lower, upper in ranges:
        lower_sqrt, upper_sqrt = 1.0001 ** (lower / 2), 1.0001 ** (upper / 2)
        token0, token1 = _holding(start_sqrt, lower_sqrt, upper_sqrt)
        position_liquidity = allocation / (token0 * start_sqrt**2 + token1)
        allocations.append((lower, upper, position_liquidity))
        hold_value += position_liquidity * (token0 * end_price + token1)
        token0, token1 = _holding(end_sqrt, lower_sqrt, upper_sqrt)
        position_value += position_liquidity * (token0 * end_price + token1)

    previous = start
    for swap in swaps:
        # shortcut: skip uncertain attribution; use tick and fee-growth replay for exact fees.
        if swap.liquidity == previous.liquidity > 0:
            active = [
                (lower, upper, size)
                for lower, upper, size in allocations
                if lower <= swap.tick < upper
            ]
            consistently_active = sum(
                size for lower, upper, size in active if lower <= previous.tick < upper
            )
            if consistently_active:
                gross_fee = (
                    (max(0, -swap.amount0) * end_price + max(0, -swap.amount1))
                    * swap.fee_pips
                    / _PIPS
                )
                fees_value += (
                    gross_fee
                    * consistently_active
                    / (swap.liquidity + sum(size for _, _, size in active))
                )
                fee_bearing_swaps += 1
        previous = swap
    return {
        "position_value_usdc": position_value / _USDC_UNIT,
        "estimated_fee_usdc": fees_value / _USDC_UNIT,
        "hold_value_usdc": hold_value / _USDC_UNIT,
        "assumed_gas_usdc": gas_usdc,
        "net_vs_hold_usdc": (position_value + fees_value - hold_value) / _USDC_UNIT - gas_usdc,
        "estimated_fee_swap_observations": fee_bearing_swaps,
    }


def _shortfall_scenarios(
    start: Swap, swaps: tuple[Swap, ...], threshold_bps: float
) -> tuple[list[int], list[bool]]:
    previous = start
    buckets: Counter[int] = Counter()
    midpoint = MAX_SCENARIO_BINS // 2
    width = max(1.0, threshold_bps / midpoint)
    for swap in swaps:
        price = (previous.sqrt_price_x96 / _Q96) ** 2
        previous = swap
        if swap.amount0 < 0 < swap.amount1:
            quoted, actual = -swap.amount0 * price, swap.amount1
        elif swap.amount1 < 0 < swap.amount0:
            quoted, actual = -swap.amount1 / price, swap.amount0
        else:
            continue
        shortfall = (1 - actual / quoted) * 10_000
        bucket = math.floor((shortfall - threshold_bps) / width) + midpoint
        buckets[max(0, min(MAX_SCENARIO_BINS - 1, bucket))] += 1
    if not buckets:
        raise ValueError("The evaluation window has no swaps with positive input and output.")
    return list(buckets.values()), [bucket >= midpoint for bucket in buckets]


def _window_metadata(window: SwapWindow) -> dict[str, str | int]:
    data = json.dumps(
        [asdict(swap) for swap in window.swaps], sort_keys=True, separators=(",", ":")
    ).encode()
    return {
        "first_block": window.first_block,
        "last_block": window.last_block,
        "swap_count": len(window.swaps),
        "input_sha256": hashlib.sha256(data).hexdigest(),
    }


async def analyze_liquidity(
    training: SwapWindow,
    holdout: SwapWindow,
    *,
    capital_usdc: float,
    gas_usdc: float,
    shortfall_bps: float,
    dispatcher: PeerTaskDispatcher,
    candidates: tuple[tuple[int, int], ...] | None = None,
) -> dict[str, Any]:
    if training.last_block + 1 != holdout.first_block:
        raise ValueError("Training and evaluation windows must be contiguous.")
    if not training.swaps or not holdout.swaps:
        raise ValueError("Training and evaluation windows each need at least one swap.")
    if not (1 <= capital_usdc <= 1_000_000 and 0 <= gas_usdc <= capital_usdc):
        raise ValueError("Capital must be 1–1,000,000 USDC and gas cannot exceed capital.")
    if not 1 <= shortfall_bps <= 10_000:
        raise ValueError("Shortfall threshold must be 1–10,000 basis points.")

    start = training.swaps[-1]
    center = start.tick // TICK_SPACING * TICK_SPACING
    center = max(_MIN_TICK + 10 * TICK_SPACING, min(_MAX_TICK - 10 * TICK_SPACING, center))
    ranges = candidates or tuple(
        (center + (offset - 4) * TICK_SPACING, center + (offset + 4) * TICK_SPACING)
        for offset in (-6, -2, 2, 6)
    )
    validate_ranges(ranges)
    total_train = sum(abs(swap.amount1) for swap in training.swaps)
    total_holdout = sum(abs(swap.amount1) for swap in holdout.swaps)
    if not total_train or not total_holdout:
        raise ValueError("Both windows must contain nonzero USDC swap volume.")

    scoring_started = perf_counter()
    choices = tuple(combinations(range(len(ranges)), 2))
    single = [_covered(training.swaps, (interval,)) for interval in ranges]
    scores = {(i, j): _covered(training.swaps, (ranges[i], ranges[j])) for i, j in choices}
    training_scoring_seconds = perf_counter() - scoring_started
    exact_started = perf_counter()
    exact = max(choices, key=scores.__getitem__)
    exact_selection_seconds = perf_counter() - exact_started
    weights, marked = _shortfall_scenarios(start, holdout.swaps, shortfall_bps)
    quantum, risk = await asyncio.gather(
        optimize_ranges(
            [-volume / total_train for volume in single],
            {
                (i, j): (single[i] + single[j] - score) / total_train
                for (i, j), score in scores.items()
            },
            _FIXED,
            dispatcher,
        ),
        asyncio.to_thread(estimate_exposure, weights, marked),
    )

    def summarize(selection: tuple[int, int]) -> dict[str, Any]:
        selected = tuple(ranges[index] for index in selection)
        return {
            "selection": selection,
            "training_coverage": scores[selection] / total_train,
            "holdout_coverage": _covered(holdout.swaps, selected) / total_holdout,
            **_position(start, holdout.swaps, selected, capital_usdc, gas_usdc),
        }

    return {
        "market": {
            "chain_id": ARBITRUM_ONE_CHAIN_ID,
            "pool_manager": POOL_MANAGER,
            "pool_id": POOL_ID,
            "training": _window_metadata(training),
            "holdout": _window_metadata(holdout),
        },
        "capital_usdc": capital_usdc,
        "ranges": ranges,
        "fixed": summarize(_FIXED),
        "exact": {**summarize(exact), "selection_seconds": exact_selection_seconds},
        "training_scoring_seconds": training_scoring_seconds,
        "quantum": {**quantum, **summarize(tuple(quantum["selection"]))},
        "execution_risk": {
            **risk,
            "shortfall_threshold_bps": shortfall_bps,
            "swap_count": sum(weights),
            "baseline": "previous swap's post-swap marginal price before fees",
        },
        "methodology": {
            "coverage": "share of absolute USDC volume at covered post-swap ticks",
            "position": "equal initial capital per range, terminal inventory marked in USDC",
            "fees": "estimated gross fee share for in-range swaps with stable liquidity",
            "risk": "historical execution shortfall including fees and price impact",
        },
    }
