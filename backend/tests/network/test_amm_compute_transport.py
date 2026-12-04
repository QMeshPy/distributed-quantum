"""Execute AMM quantum batches with real loopback libp2p peers."""

import asyncio
from types import SimpleNamespace

import pytest

from quantum_backend_v2.application.amm_qaoa import optimize_ranges
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher
from quantum_backend_v2.config import Libp2pSettings
from quantum_backend_v2.discovery.service import LibP2pNetworkThread
from quantum_backend_v2.libp2p import create_real_libp2p_runtime
from quantum_backend_v2.libp2p.fragment_worker import PeerFragmentWorker
from quantum_backend_v2.libp2p.protocol_ids import build_execution_protocol_ids


@pytest.mark.asyncio
async def test_amm_batches_cross_libp2p_and_preserve_local_result(tmp_path):
    namespace = "qmesh-amm-test"
    protocol_id = build_execution_protocol_ids(namespace).compute_task
    runtimes = []
    threads = []
    peers = []
    try:
        for label in ("coordinator", "worker-a", "worker-b"):
            settings = Libp2pSettings(
                peer_id=f"{namespace}-{label}",
                peerstore_path=tmp_path / f"{label}.sqlite3",
                listen_multiaddrs=("/ip4/127.0.0.1/tcp/0",),
                activate_listeners=True,
                dev_service_peer_count=0,
                rendezvous_namespace=namespace,
            )
            runtime = create_real_libp2p_runtime(settings)
            runtimes.append(runtime)
            peer_id = str(runtime.host.get_id())
            handler = PeerFragmentWorker(peer_id=peer_id).handle_task
            thread = LibP2pNetworkThread(
                settings,
                runtime,
                None,
                service_ids=(),
                request_handlers={protocol_id: handler},
                consume_discovery=False,
            )
            threads.append(thread)
            thread.start()
            peers.append(
                SimpleNamespace(
                    peer_id=peer_id,
                    health_status="healthy",
                    network_addresses=tuple(str(addr) for addr in runtime.host.get_addrs()),
                )
            )

        async def request_peer_rpc(**kwargs):
            return await asyncio.to_thread(threads[0].request_bytes, **kwargs)

        registry = SimpleNamespace(list_peers=lambda **_: peers)
        discovery = SimpleNamespace(
            registry=registry,
            request_peer_rpc=request_peer_rpc,
            settings=settings,
        )
        live = PeerTaskDispatcher(
            discovery_service=discovery,
            timeout_seconds=10,
            local_peer_id=peers[0].peer_id,
        )
        problem = ([-0.2, -0.8, -0.6, -0.1], {(1, 2): -0.2}, (0, 3))
        result = await optimize_ranges(*problem, live)
        local = await optimize_ranges(*problem, PeerTaskDispatcher(discovery_service=None))
        assert result["dispatch"]["mode"] == "distributed"
        assert set(result["dispatch"]["peer_ids"]) == {peer.peer_id for peer in peers[1:]}
        assert result["selection"] == local["selection"] == (1, 2)
        assert result["selection_probability"] == pytest.approx(local["selection_probability"])
    finally:
        for thread in reversed(threads):
            thread.stop()
        for runtime in runtimes:
            runtime.peerstore.close()
