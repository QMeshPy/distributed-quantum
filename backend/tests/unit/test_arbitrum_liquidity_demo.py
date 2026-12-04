import json
import subprocess
import sys
from pathlib import Path

import pytest
from qiskit import qasm2
from qiskit.quantum_info import Statevector


def test_arbitrum_replay_compares_feasible_strategies_on_held_out_swaps():
    script = Path(__file__).resolve().parents[2] / "scripts" / "arbitrum_liquidity_demo.py"
    result = subprocess.run(
        [sys.executable, str(script)], capture_output=True, text=True, check=True, timeout=30
    )
    report = json.loads(result.stdout)

    assert report["chain_id"] == 42161
    assert report["pool_id"] == (
        "0x864abca0a6202dba5b8868772308da953ff125b0f95015adbf89aaf579e903a8"
    )
    assert report["training"]["swap_count"] == 966
    assert report["holdout"]["swap_count"] == 428
    assert report["training"]["last_block"] < report["holdout"]["first_block"]
    assert report["quantum"]["backend"] == "qiskit_statevector"
    assert report["quantum"]["qubits"] == len(report["ranges"]) == 4
    assert report["quantum"]["feasible_probability"] == pytest.approx(1)
    assert len(set(report["quantum"]["selection"])) == len(set(report["exact"]["selection"])) == 2
    assert report["exact"]["training_coverage"] >= report["quantum"]["training_coverage"]
    assert report["exact"]["training_coverage"] == pytest.approx(0.8684098)
    assert report["exact"]["holdout_coverage"] == pytest.approx(0.9573966)
    assert 0 <= report["quantum"]["holdout_coverage"] <= 1
    assert 0 <= report["fixed"]["holdout_coverage"] <= 1

    circuit = qasm2.loads(report["quantum"]["circuit_qasm"])
    outcome = sum(1 << index for index in report["quantum"]["selection"])
    probability = Statevector.from_instruction(circuit).probabilities()[outcome]
    assert probability == pytest.approx(report["quantum"]["selection_probability"])
