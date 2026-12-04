from fastapi import FastAPI
from fastapi.testclient import TestClient

from quantum_backend_v2.api.deps import auth
from quantum_backend_v2.api.errors import register_exception_handlers
from quantum_backend_v2.api.routers.amm import build_amm_router
from quantum_backend_v2.application.peer_tasks import PeerTaskDispatcher


def test_amm_router_rejects_unordered_windows_before_calling_rpc(monkeypatch):
    monkeypatch.setattr(auth, "_auth_required", False)
    app = FastAPI()
    app.include_router(build_amm_router(dispatcher=PeerTaskDispatcher(discovery_service=None)))
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/amm/arbitrum/analyze",
            json={"first_block": 15, "training_end_block": 12, "last_block": 14},
        )
    assert response.status_code == 422


def test_fee_quote_returns_wire_safe_token_amounts_and_requires_auth(monkeypatch):
    monkeypatch.setattr(auth, "_auth_required", True)
    monkeypatch.setattr(auth, "_allow_dev_bearer_tokens", True)
    app = FastAPI()
    register_exception_handlers(app)
    app.include_router(build_amm_router(dispatcher=PeerTaskDispatcher(discovery_service=None)))
    with TestClient(app) as client:
        path = "/api/v1/amm/arbitrum/competitive-fee"
        body = {
            "gross_output": "1000000000000000000",
            "rival_output": "995000000000000000",
            "edge_pips": 0,
        }
        assert client.post(path, json=body).status_code == 401
        quote = client.post(path, json=body, headers={"Authorization": "Bearer dev-test"})
    assert quote.status_code == 200
    result = quote.json()
    assert result["can_compete"] is True
    assert int(result["user_output"]) >= int(result["min_output"])
    assert int(result["user_output"]) + int(result["fee_amount"]) == 10**18


def test_analyze_returns_live_module_report_without_wallet(monkeypatch):
    from quantum_backend_v2.api.routers import amm
    from quantum_backend_v2.application.amm_market_data import Swap, SwapWindow

    monkeypatch.setattr(auth, "_auth_required", False)
    monkeypatch.setenv("QB2_ARBITRUM_ONE_RPC_URL", "https://example.org/rpc")
    calls = []

    async def load(_client, _url, first, last):
        calls.append((first, last))
        price = 2**96
        record = Swap(first, 0, 0, 0, -100, 100 if first == 10 else 95, price, 1_000, 500)
        return SwapWindow(first, last, (record,))

    monkeypatch.setattr(amm, "load_swap_window", load)
    app = FastAPI()
    app.include_router(build_amm_router(dispatcher=PeerTaskDispatcher(discovery_service=None)))
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/amm/arbitrum/analyze",
            json={"first_block": 10, "training_end_block": 11, "last_block": 14},
        )
    assert response.status_code == 200
    assert calls == [(10, 11), (12, 14)]
    report = response.json()
    assert report["market"]["chain_id"] == 42161
    assert report["quantum"]["dispatch"]["mode"] == "local_fallback"
    assert report["execution_risk"]["exact_weighted_fraction"] == 1.0
