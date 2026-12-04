"""Estimate the marked fraction of an empirical scenario distribution."""

from collections.abc import Sequence
from math import sqrt

MAX_SCENARIO_BINS = 64
_SHOTS_PER_ROUND = 1024
_EPSILON = 0.02
_ALPHA = 0.05


def estimate_exposure(weights: Sequence[int], outside_range: Sequence[bool]) -> dict[str, object]:
    """Run iterative amplitude estimation on a seeded, shot-based Qiskit statevector simulator.

    Oracle queries count logical uses of the scenario-membership gate across
    all shots. Each shot uses the gate once in state preparation and twice per
    Grover iteration (once forward and once inverse). Circuit depth includes
    measurement and uses a device-independent U/CX basis with no optimization.
    """
    if not 1 <= len(weights) <= MAX_SCENARIO_BINS or len(weights) != len(outside_range):
        raise ValueError(f"Provide 1 to {MAX_SCENARIO_BINS} weights with matching Boolean flags")
    if any(type(weight) is not int or weight < 0 for weight in weights):
        raise ValueError("Scenario weights must be non-negative integers")
    if any(type(flag) is not bool for flag in outside_range):
        raise ValueError("Scenario flags must be booleans")
    total_weight = sum(weights)
    if total_weight == 0:
        raise ValueError("Scenario weights must have a positive sum")

    marked_weight = sum(weight for weight, flag in zip(weights, outside_range, strict=True) if flag)
    exact_fraction = marked_weight / total_weight
    if marked_weight in (0, total_weight):
        return {
            "method": "exact_degenerate",
            "estimation_ran": False,
            "exact_weighted_fraction": exact_fraction,
            "estimated_fraction": exact_fraction,
            "confidence_interval": [exact_fraction, exact_fraction],
            "confidence_level": 1.0,
            "epsilon_target": _EPSILON,
            "circuit_executions": 0,
            "grover_operator_queries": 0,
            "oracle_queries": 0,
            "qubits": 0,
            "max_circuit_depth": 0,
        }

    from numpy.random import default_rng
    from qiskit import QuantumCircuit, transpile
    from qiskit.circuit.library import MCXGate, StatePreparation, grover_operator
    from qiskit.primitives import StatevectorSampler
    from qiskit_algorithms import EstimationProblem, IterativeAmplitudeEstimation

    flag_qubit = (len(weights) - 1).bit_length()
    qubits = flag_qubit + 1
    amplitudes = [sqrt(weight / total_weight) for weight in weights]
    amplitudes.extend([0.0] * ((1 << flag_qubit) - len(weights)))
    state_preparation = QuantumCircuit(qubits)
    state_preparation.append(StatePreparation(amplitudes), range(flag_qubit))

    # Qiskit maps bin index i to the little-endian bits of the index register.
    marker = QuantumCircuit(qubits, name="marked_scenario")
    for bin_index, flag in enumerate(outside_range):
        if flag:
            marker.append(MCXGate(flag_qubit, ctrl_state=bin_index), range(qubits))
    state_preparation.append(marker.to_gate(), range(qubits))

    phase_flip = QuantumCircuit(qubits)
    phase_flip.z(flag_qubit)
    problem = EstimationProblem(
        state_preparation,
        [flag_qubit],
        grover_operator=grover_operator(phase_flip, state_preparation),
    )
    estimator = IterativeAmplitudeEstimation(
        epsilon_target=_EPSILON,
        alpha=_ALPHA,
        # Repeated rounds draw fresh samples from the same seeded generator.
        sampler=StatevectorSampler(default_shots=_SHOTS_PER_ROUND, seed=default_rng(42)),
    )
    result = estimator.estimate(problem)
    powers = result.powers[1:]  # The first entry is the schedule's initial value.
    shots = len(powers) * _SHOTS_PER_ROUND
    grover_queries = int(result.num_oracle_queries)
    deepest_circuit = estimator.construct_circuit(problem, max(powers), measurement=True)
    max_depth = transpile(deepest_circuit, basis_gates=["u", "cx"], optimization_level=0).depth()
    return {
        "method": "qiskit_iqae_statevector",
        "estimation_ran": True,
        "exact_weighted_fraction": exact_fraction,
        "estimated_fraction": float(result.estimation),
        "confidence_interval": [float(bound) for bound in result.confidence_interval],
        "confidence_level": 1 - _ALPHA,
        "epsilon_target": _EPSILON,
        "circuit_executions": shots,
        "grover_operator_queries": grover_queries,
        "oracle_queries": shots + 2 * grover_queries,
        "qubits": qubits,
        "max_circuit_depth": max_depth,
    }
