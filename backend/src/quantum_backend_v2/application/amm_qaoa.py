"""Run bounded, cardinality-preserving AMM QAOA searches through the compute mesh."""

from __future__ import annotations

import asyncio
import math
import time
from itertools import combinations
from typing import Annotated, Any

import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator
from qiskit import transpile
from qiskit.circuit import QuantumCircuit
from qiskit.circuit.library import QAOAAnsatz
from qiskit.primitives import StatevectorEstimator
from qiskit.quantum_info import SparsePauliOp, Statevector

from quantum_backend_v2.application.compute_tasks import AMM_QAOA_BATCH, run_amm_qaoa_batch
from quantum_backend_v2.application.financial_portfolio import (
    _assign_qaoa_parameters,
    _build_initial_parameter_candidates,
    _build_ring_xy_mixer,
    _circuit_to_qasm,
    _evaluate_qaoa_candidates,
    _qubo_to_ising,
)
from quantum_backend_v2.application.peer_tasks import LOCAL, PeerTaskDispatcher, TaskOutcome

_REPS = 2
_BATCH_SIZE = 8
_BATCH_COUNT = 4
_MIN_QUBITS = 4
_MAX_QUBITS = 6

_Coefficient = Annotated[float, Field(ge=-1.0, le=1.0, allow_inf_nan=False)]
_Angle = Annotated[float, Field(ge=0.0, le=math.pi, allow_inf_nan=False)]
_Candidate = Annotated[list[_Angle], Field(min_length=2 * _REPS, max_length=2 * _REPS)]


class _ParameterBatch(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    linear_terms: list[_Coefficient] = Field(min_length=_MIN_QUBITS, max_length=_MAX_QUBITS)
    pair_terms: list[_Coefficient] = Field(
        min_length=math.comb(_MIN_QUBITS, 2), max_length=math.comb(_MAX_QUBITS, 2)
    )
    initial_selection: list[int] = Field(min_length=2, max_length=2)
    candidates: list[_Candidate] = Field(min_length=_BATCH_SIZE, max_length=_BATCH_SIZE)

    @model_validator(mode="after")
    def validate_problem(self) -> _ParameterBatch:
        qubits = len(self.linear_terms)
        left, right = self.initial_selection
        if not 0 <= left < right < qubits:
            raise ValueError("initial selection must contain two ordered, distinct qubit indices")
        if len(self.pair_terms) != math.comb(qubits, 2):
            raise ValueError("pair coefficients must cover every ordered qubit pair")
        coefficients = self.linear_terms + self.pair_terms
        if max(map(abs, coefficients)) not in (0.0, 1.0):
            raise ValueError("nonzero QUBO coefficients must be normalized to unit maximum")
        if any(beta > math.pi / 2 for candidate in self.candidates for beta in candidate[:_REPS]):
            raise ValueError("mixer angles must be at most pi/2")
        return self


class _BatchWinner(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    candidate_index: int = Field(ge=0, lt=_BATCH_SIZE)
    energy: float = Field(allow_inf_nan=False)


def _build_ansatz(batch: _ParameterBatch) -> tuple[QAOAAnsatz, SparsePauliOp]:
    qubits = len(batch.linear_terms)
    pair_terms = {
        pair: coefficient
        for pair, coefficient in zip(combinations(range(qubits), 2), batch.pair_terms, strict=True)
        if coefficient
    }
    if any(batch.linear_terms) or pair_terms:
        cost, *_ = _qubo_to_ising(
            asset_count=qubits,
            linear_terms=batch.linear_terms,
            pair_terms=pair_terms,
            constant_term=0.0,
        )
    else:
        # A constant offset preserves all rankings and keeps the estimator observable nonempty.
        cost = SparsePauliOp.from_list([("I" * qubits, 1.0)])
    initial_state = QuantumCircuit(qubits)
    initial_state.x(batch.initial_selection)
    return (
        QAOAAnsatz(
            cost_operator=cost,
            reps=_REPS,
            initial_state=initial_state,
            mixer_operator=_build_ring_xy_mixer(qubits),
            flatten=True,
        ),
        cost,
    )


def evaluate_parameter_batch(payload: dict[str, Any]) -> dict[str, Any]:
    """Simulate a fixed number of candidates and return the lowest-energy candidate index."""
    batch = _ParameterBatch.model_validate(payload)
    ansatz, cost = _build_ansatz(batch)
    evaluated = _evaluate_qaoa_candidates(
        ansatz=ansatz,
        cost_operator=cost,
        estimator=StatevectorEstimator(),
        # Qiskit omits the cost angles when the Hamiltonian is a constant.
        candidates=[np.asarray(angles[: ansatz.num_parameters]) for angles in batch.candidates],
        cache={},
    )
    index, (_, energy) = min(enumerate(evaluated), key=lambda item: item[1][1])
    return _BatchWinner(candidate_index=index, energy=energy).model_dump()


def _check_winner(
    payload: _ParameterBatch,
    output: dict[str, Any],
    ansatz: QAOAAnsatz,
    cost: SparsePauliOp,
) -> tuple[float, QuantumCircuit, Statevector]:
    winner = _BatchWinner.model_validate(output)
    angles = np.asarray(payload.candidates[winner.candidate_index][: ansatz.num_parameters])
    circuit = _assign_qaoa_parameters(
        ansatz, beta_values=angles[:_REPS], gamma_values=angles[_REPS:]
    )
    state = Statevector.from_instruction(circuit)
    energy = float(state.expectation_value(cost).real)
    if not math.isclose(energy, winner.energy, rel_tol=1e-9, abs_tol=1e-10):
        raise ValueError("returned energy disagrees with the assigned candidate")
    return energy, circuit, state


def _collect_results(
    inputs: list[dict[str, Any]],
    outcomes: list[TaskOutcome | None],
    attempted_peers: list[list[str]],
    dispatch_started: float,
) -> dict[str, Any]:
    batches = [_ParameterBatch.model_validate(payload) for payload in inputs]
    ansatz, cost = _build_ansatz(batches[0])
    evaluations = []
    reports = []
    executors: set[str] = set()
    for index, (payload, batch, outcome) in enumerate(zip(inputs, batches, outcomes, strict=True)):
        assert outcome is not None  # Independent batches each complete or raise in the dispatcher.
        try:
            evaluation = _check_winner(batch, outcome.output, ansatz, cost)
        except ValueError:
            if outcome.executed_by == LOCAL:
                raise
            started = time.perf_counter()
            outcome = TaskOutcome(
                output=run_amm_qaoa_batch(payload),
                executed_by=LOCAL,
                attempts=outcome.attempts + 1,
                elapsed_seconds=time.perf_counter() - started,
            )
            evaluation = _check_winner(batch, outcome.output, ansatz, cost)
        evaluations.append(evaluation)
        executors.add(outcome.executed_by)
        reports.append(
            {
                "batch_index": index,
                "executed_by": outcome.executed_by,
                "attempts": outcome.attempts,
                "attempted_peer_ids": attempted_peers[index],
                "elapsed_seconds": outcome.elapsed_seconds,
            }
        )

    dispatch_seconds = time.perf_counter() - dispatch_started
    _, circuit, state = min(evaluations, key=lambda evaluation: evaluation[0])
    probabilities = state.probabilities()
    qubits = circuit.num_qubits
    feasible = {
        (left, right): float(probabilities[(1 << left) | (1 << right)])
        for left, right in combinations(range(qubits), 2)
    }
    selection = max(feasible, key=feasible.__getitem__)
    circuit.measure_all()
    portable = transpile(circuit, basis_gates=["u3", "cx"], optimization_level=1)
    peer_ids = sorted(executors - {LOCAL})
    if not peer_ids:
        mode = "local_fallback"
    elif LOCAL in executors:
        mode = "hybrid"
    else:
        mode = "distributed" if len(peer_ids) > 1 else "single_peer"
    return {
        "selection": selection,
        "backend": "qiskit_statevector_simulator",
        "qubits": qubits,
        "parameter_evaluations": sum(len(batch.candidates) for batch in batches),
        "feasible_probability": min(1.0, sum(feasible.values())),
        "selection_probability": min(1.0, feasible[selection]),
        "circuit_qasm": _circuit_to_qasm(portable),
        "dispatch": {
            "mode": mode,
            "peer_ids": peer_ids,
            "batches": reports,
            "elapsed_seconds": dispatch_seconds,
        },
    }


async def optimize_ranges(
    linear_terms: list[float],
    pair_terms: dict[tuple[int, int], float],
    initial_selection: tuple[int, int],
    dispatcher: PeerTaskDispatcher,
) -> dict[str, Any]:
    started = time.perf_counter()
    qubits = len(linear_terms)
    if not _MIN_QUBITS <= qubits <= _MAX_QUBITS:
        raise ValueError("AMM QAOA requires four to six range candidates")
    pairs = list(combinations(range(qubits), 2))
    if pair_terms.keys() - set(pairs):
        raise ValueError("QUBO pairs must reference distinct qubits in ascending order")
    scale = max(abs(value) for value in [*linear_terms, *pair_terms.values()]) or 1.0
    candidates = _build_initial_parameter_candidates(
        qaoa_reps=_REPS, candidate_count=_BATCH_SIZE * _BATCH_COUNT
    )
    inputs = [
        _ParameterBatch(
            linear_terms=[value / scale for value in linear_terms],
            pair_terms=[pair_terms.get(pair, 0.0) / scale for pair in pairs],
            initial_selection=sorted(initial_selection),
            candidates=[
                candidate.tolist() for candidate in candidates[offset : offset + _BATCH_SIZE]
            ],
        ).model_dump()
        for offset in range(0, len(candidates), _BATCH_SIZE)
    ]

    attempted_peers: list[list[str]] = [[] for _ in inputs]

    def record_attempt(index: int, state: str, peer_id: str | None, _detail: str | None) -> None:
        if state == "running" and peer_id is not None and peer_id != LOCAL:
            attempted_peers[index].append(peer_id)

    dispatch_started = time.perf_counter()
    outcomes = await dispatcher.run(
        AMM_QAOA_BATCH, inputs, run_locally=run_amm_qaoa_batch, on_task=record_attempt
    )
    result = await asyncio.to_thread(
        _collect_results, inputs, outcomes, attempted_peers, dispatch_started
    )
    result["elapsed_seconds"] = time.perf_counter() - started
    return result
