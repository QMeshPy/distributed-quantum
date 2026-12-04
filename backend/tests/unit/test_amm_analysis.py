from math import sqrt

import pytest

from quantum_backend_v2.application.amm_analysis import analyze_liquidity
from quantum_backend_v2.application.amm_market_data import Swap, SwapWindow
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher


def swap(block, tick, amount0, amount1):
    return Swap(
        block_number=block,
        transaction_index=0,
        log_index=0,
        tick=tick,
        amount0=amount0,
        amount1=amount1,
        sqrt_price_x96=int(sqrt(1.0001**tick) * 2**96),
        liquidity=10**12,
        fee_pips=500,
    )


@pytest.mark.asyncio
async def test_analysis_reports_fee_inventory_and_quantum_execution_risk():
    training = SwapWindow(
        10, 12, (swap(10, -60, -100, 95), swap(11, 20, 100, -110), swap(12, 0, -100, 97))
    )
    holdout = SwapWindow(13, 14, (swap(13, 0, -100, 100), swap(14, 20, 100, -120)))
    report = await analyze_liquidity(
        training,
        holdout,
        capital_usdc=1_000,
        gas_usdc=2,
        shortfall_bps=50,
        dispatcher=PeerTaskDispatcher(discovery_service=None),
    )

    assert report["market"]["training"]["swap_count"] == 3
    assert report["market"]["holdout"]["swap_count"] == 2
    assert len(report["market"]["holdout"]["input_sha256"]) == 64
    assert report["exact"]["training_coverage"] >= report["quantum"]["training_coverage"]
    assert len(set(report["quantum"]["selection"])) == 2
    assert report["fixed"]["estimated_fee_usdc"] >= 0
    assert report["fixed"]["net_vs_hold_usdc"] == pytest.approx(
        report["fixed"]["position_value_usdc"]
        + report["fixed"]["estimated_fee_usdc"]
        - report["fixed"]["hold_value_usdc"]
        - 2,
        abs=1e-6,
    )
    risk = report["execution_risk"]
    assert risk["swap_count"] == 2
    assert risk["shortfall_threshold_bps"] == 50
    assert risk["exact_weighted_fraction"] == 0.5
    assert risk["confidence_interval"][0] <= 0.5 <= risk["confidence_interval"][1]


@pytest.mark.asyncio
async def test_analysis_rejects_empty_holdout():
    with pytest.raises(ValueError, match="at least one swap"):
        await analyze_liquidity(
            SwapWindow(10, 12, (swap(12, 0, -100, 97),)),
            SwapWindow(13, 15, ()),
            capital_usdc=1_000,
            gas_usdc=0,
            shortfall_bps=50,
            dispatcher=PeerTaskDispatcher(discovery_service=None),
        )
