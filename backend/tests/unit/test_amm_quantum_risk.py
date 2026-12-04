import json

import pytest

from quantum_backend_v2.application.amm_quantum_risk import estimate_exposure


def test_estimates_outside_range_exposure_from_weighted_scenario_bins():
    report = estimate_exposure([20, 1, 33, 16, 30], [False, True, True, False, False])

    assert report["exact_weighted_fraction"] == pytest.approx(0.34)
    assert report["estimated_fraction"] == pytest.approx(0.34, abs=report["epsilon_target"])
    low, high = report["confidence_interval"]
    assert 0 <= low <= 0.34 <= high <= 1
    assert report["estimation_ran"] is True
    assert report["grover_operator_queries"] > 0
    assert report["oracle_queries"] == (
        report["circuit_executions"] + 2 * report["grover_operator_queries"]
    )
    assert report["qubits"] == 4
    assert report["max_circuit_depth"] > 0
    json.dumps(report, allow_nan=False)


@pytest.mark.parametrize(
    ("weights", "outside_range", "fraction"),
    [([3, 0], [False, True], 0.0), ([3, 0], [True, False], 1.0), ([1], [True], 1.0)],
)
def test_reports_known_endpoints_without_running_estimation(weights, outside_range, fraction):
    report = estimate_exposure(weights, outside_range)

    assert report["exact_weighted_fraction"] == fraction
    assert report["estimated_fraction"] == fraction
    assert report["confidence_interval"] == [fraction, fraction]
    assert report["estimation_ran"] is False
    assert report["oracle_queries"] == report["circuit_executions"] == report["qubits"] == 0
    assert report["max_circuit_depth"] == 0


@pytest.mark.parametrize(
    ("weights", "outside_range"),
    [
        ([], []),
        ([1], []),
        ([0], [True]),
        ([-1, 1], [True, False]),
        ([1.5], [True]),
        ([True], [True]),
        ([1], [1]),
        ([1] * 65, [False] * 65),
    ],
)
def test_rejects_invalid_scenario_inputs(weights, outside_range):
    with pytest.raises(ValueError):
        estimate_exposure(weights, outside_range)
