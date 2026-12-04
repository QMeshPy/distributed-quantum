"""Bounded AMM QAOA tasks over the generic compute protocol."""

from types import SimpleNamespace

import pytest
from qiskit import qasm2
from qiskit.quantum_info import Statevector

from quantum_backend_v2.application.amm_qaoa import optimize_ranges
from quantum_backend_v2.application.compute_tasks import AMM_QAOA_BATCH
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher
from quantum_backend_v2.libp2p.fragment_worker import PeerFragmentWorker
from quantum_backend_v2.protocols.compute import ComputeTaskRequest, ComputeTaskResponse

pytestmark = pytest.mark.anyio


class Network:
    def __init__(self, *, fail=(), corrupt=None):
        self.fail = fail
        self.corrupt = corrupt or {}
        self.settings = SimpleNamespace(rendezvous_namespace="qmesh")
        self.workers = {peer: PeerFragmentWorker(peer_id=peer) for peer in ("peer-a", "peer-b")}
        self.calls = []
        self.registry = SimpleNamespace(
            list_peers=lambda **_: [
                SimpleNamespace(peer_id=peer, health_status="healthy", network_addresses=())
                for peer in self.workers
            ],
            get_peer=lambda _: None,
        )

    async def request_peer_rpc(self, *, peer_id, protocol_id, payload, **_):
        assert protocol_id == "/qb2/qmesh/compute/task/1.0.0"
        request = ComputeTaskRequest.model_validate_json(payload)
        assert request.kind == AMM_QAOA_BATCH
        self.calls.append(peer_id)
        if peer_id in self.fail:
            raise ConnectionError("peer unreachable")
        raw = await self.workers[peer_id].handle_task(payload)
        if peer_id in self.corrupt:
            response = ComputeTaskResponse.model_validate_json(raw)
            assert response.ok
            response.output.update(self.corrupt[peer_id])
            return response.model_dump_json().encode()
        return raw


def dispatcher(network):
    return PeerTaskDispatcher(
        discovery_service=network,
        local_peer_id="coordinator",
        timeout_seconds=5,
    )


async def test_optimizer_dispatches_real_batches_and_exports_the_winning_state():
    network = Network()
    result = await optimize_ranges(
        [-0.2, -0.8, -0.6, -0.1], {(1, 2): -0.2}, (0, 3), dispatcher(network)
    )

    dispatch = result["dispatch"]
    assert dispatch["mode"] == "distributed"
    assert dispatch["peer_ids"] == sorted(set(network.calls)) == ["peer-a", "peer-b"]
    assert len(dispatch["batches"]) == 4
    assert all(
        batch["attempts"] == 1 and batch["elapsed_seconds"] > 0 for batch in dispatch["batches"]
    )
    assert result["backend"] == "qiskit_statevector_simulator"
    assert result["qubits"] == 4 and result["parameter_evaluations"] == 32
    assert result["feasible_probability"] == pytest.approx(1.0)
    assert result["selection"] == (1, 2)
    circuit = qasm2.loads(result["circuit_qasm"]).remove_final_measurements(inplace=False)
    assert set(circuit.count_ops()) <= {"u3", "cx"}
    probabilities = Statevector.from_instruction(circuit).probabilities()
    selected_state = sum(1 << index for index in result["selection"])
    assert result["selection_probability"] == pytest.approx(probabilities[selected_state])


async def test_optimizer_records_local_fallback_after_failed_rpc():
    network = Network(fail=("peer-a", "peer-b"))
    result = await optimize_ranges(
        [-0.2, -0.8, -0.6, -0.1], {(1, 2): -0.2}, (0, 3), dispatcher(network)
    )

    dispatch = result["dispatch"]
    assert dispatch["mode"] == "local_fallback"
    assert dispatch["peer_ids"] == []
    assert set(network.calls) == {"peer-a", "peer-b"}
    assert {batch["executed_by"] for batch in dispatch["batches"]} == {"local"}
    assert set().union(*(set(batch["attempted_peer_ids"]) for batch in dispatch["batches"])) == {
        "peer-a",
        "peer-b",
    }
    assert sum(batch["attempts"] for batch in dispatch["batches"]) == 4 + len(network.calls)


async def test_optimizer_recomputes_inconsistent_remote_results_locally():
    network = Network(corrupt={"peer-a": {"energy": 2.0}, "peer-b": {"energy": 2.0}})
    result = await optimize_ranges([0.0] * 4, {}, (0, 1), dispatcher(network))

    assert result["dispatch"]["mode"] == "local_fallback"
    assert result["dispatch"]["peer_ids"] == []
    assert all(batch["attempts"] == 2 for batch in result["dispatch"]["batches"])
    assert result["feasible_probability"] == pytest.approx(1.0)


async def test_optimizer_uses_other_peer_and_local_after_invalid_candidate_index():
    network = Network(corrupt={"peer-a": {"candidate_index": 8}})
    result = await optimize_ranges(
        [-0.2, -0.8, -0.6, -0.1, 0.3, 0.15], {(1, 2): -0.2}, (0, 5), dispatcher(network)
    )

    dispatch = result["dispatch"]
    assert result["qubits"] == 6
    assert result["feasible_probability"] == pytest.approx(1.0)
    assert dispatch["mode"] == "hybrid"
    assert dispatch["peer_ids"] == ["peer-b"]
    for batch in dispatch["batches"]:
        if batch["executed_by"] == "local":
            assert batch["attempts"] == 2 and batch["attempted_peer_ids"] == ["peer-a"]
        else:
            assert batch["attempts"] == 1 and batch["attempted_peer_ids"] == ["peer-b"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"linear_terms": [0.0] * 7},
        {"linear_terms": [0.0, 0.0, 0.0, "0"]},
        {"linear_terms": [0.0, 0.0, 0.0, float("inf")]},
        {"linear_terms": [0.0, 0.0, 0.0, 0.1]},
        {"linear_terms": [0.0, 0.0, 0.0, 1.1]},
        {"pair_terms": [0.0] * 5},
        {"initial_selection": [1, 1]},
        {"initial_selection": [0, 4]},
        {"candidates": [[0.1, 0.2, 0.3, 0.4]] * 9},
        {"candidates": [[0.1, 3.0, 0.3, 0.4]] * 8},
        {"candidates": [[0.1, 0.2, 0.3, 4.0]] * 8},
    ],
)
async def test_worker_rejects_invalid_payload_before_simulation(overrides):
    payload = {
        "linear_terms": [0.0] * 4,
        "pair_terms": [0.0] * 6,
        "initial_selection": [0, 1],
        "candidates": [[0.1, 0.2, 0.3, 0.4]] * 8,
    }
    worker = PeerFragmentWorker(peer_id="peer-a")
    request = ComputeTaskRequest(
        task_id="task-0001", kind=AMM_QAOA_BATCH, input={**payload, **overrides}
    )
    response = ComputeTaskResponse.model_validate_json(
        await worker.handle_task(request.model_dump_json().encode())
    )
    assert response.ok is False
    assert "ValidationError" in response.error
    assert worker.heartbeat_snapshot() == (0, 0)
