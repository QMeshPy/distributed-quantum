"""Replay Arbitrum swap volume against candidate Uniswap v4 ranges."""

from __future__ import annotations

import json
from itertools import combinations
from pathlib import Path

from qiskit import QuantumCircuit, qasm2, transpile
from qiskit.circuit.library import QAOAAnsatz
from qiskit.primitives import StatevectorEstimator
from qiskit.quantum_info import Statevector

from quantum_backend_v2.application.financial_portfolio import (
    _assign_qaoa_parameters,
    _build_ring_xy_mixer,
    _qubo_to_ising,
    _search_qaoa_parameters,
)

FIXTURE = Path(__file__).with_name("fixtures") / "arbitrum_eth_usdc_swaps.json"
FIXED = (1, 2)


def covered_volume(
    volumes: dict[int, int], ranges: list[tuple[int, int]], selection: tuple[int, ...]
) -> int:
    # shortcut: post-swap tick coverage, use tick-by-tick liquidity replay for fee or P&L estimates.
    return sum(
        volume
        for tick, volume in volumes.items()
        if any(ranges[index][0] <= tick < ranges[index][1] for index in selection)
    )


def replay() -> dict:
    fixture = json.loads(FIXTURE.read_text())
    training = fixture["training"]
    holdout = fixture["holdout"]
    spacing = fixture["tick_spacing"]
    center = training["last_observed_tick"] // spacing * spacing
    ranges = [
        (center + (offset - 4) * spacing, center + (offset + 4) * spacing)
        for offset in (-6, -2, 2, 6)
    ]
    train = {int(tick): volume for tick, volume in training["usdc_base_units_by_tick"].items()}
    test = {int(tick): volume for tick, volume in holdout["usdc_base_units_by_tick"].items()}
    total_train, total_test = sum(train.values()), sum(test.values())
    choices = tuple(combinations(range(len(ranges)), 2))
    train_scores = {pair: covered_volume(train, ranges, pair) for pair in choices}
    exact = max(choices, key=train_scores.__getitem__)

    single = [covered_volume(train, ranges, (index,)) for index in range(len(ranges))]
    cost, _, _, _ = _qubo_to_ising(
        asset_count=len(ranges),
        linear_terms=[-volume / total_train for volume in single],
        pair_terms={
            (left, right): (single[left] + single[right] - score) / total_train
            for (left, right), score in train_scores.items()
        },
        constant_term=0.0,
    )
    initial = QuantumCircuit(len(ranges))
    initial.x(FIXED)
    ansatz = QAOAAnsatz(
        cost_operator=cost,
        initial_state=initial,
        mixer_operator=_build_ring_xy_mixer(len(ranges)),
        reps=1,
        flatten=True,
    )
    search = _search_qaoa_parameters(
        ansatz=ansatz,
        cost_operator=cost,
        estimator=StatevectorEstimator(),
        qaoa_reps=1,
        parameter_search_steps=4,
    )
    parameters = search["best_parameters"]
    circuit = _assign_qaoa_parameters(
        ansatz, beta_values=parameters[:1], gamma_values=parameters[1:]
    )
    probabilities = Statevector.from_instruction(circuit).probabilities()
    feasible = {pair: float(probabilities[sum(1 << index for index in pair)]) for pair in choices}
    quantum = max(choices, key=feasible.__getitem__)

    def summarize(selection: tuple[int, int]) -> dict:
        return {
            "selection": selection,
            "training_coverage": train_scores[selection] / total_train,
            "holdout_coverage": covered_volume(test, ranges, selection) / total_test,
        }

    return {
        "chain_id": fixture["chain_id"],
        "pool_manager": fixture["pool_manager"],
        "pool_id": fixture["pool_id"],
        "metric": "share of absolute USDC swap volume at covered post-swap ticks",
        "ranges": ranges,
        "training": {key: training[key] for key in ("first_block", "last_block", "swap_count")},
        "holdout": {key: holdout[key] for key in ("first_block", "last_block", "swap_count")},
        "fixed": summarize(FIXED),
        "exact": summarize(exact),
        "quantum": {
            **summarize(quantum),
            "backend": "qiskit_statevector",
            "qubits": len(ranges),
            "parameter_evaluations": search["parameter_evaluations"],
            "feasible_probability": sum(feasible.values()),
            "selection_probability": feasible[quantum],
            "circuit_qasm": qasm2.dumps(
                transpile(circuit, basis_gates=["u3", "cx"], optimization_level=0)
            ),
        },
    }


if __name__ == "__main__":
    print(json.dumps(replay(), indent=2))
