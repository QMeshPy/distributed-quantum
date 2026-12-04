"""Exercise the fixed Uniswap pool reader against a scripted RPC, without network."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest

from quantum_backend_v2.application.amm_market_data import (
    AmmMarketDataError,
    Swap,
    SwapWindow,
    load_swap_window,
)

POOL_MANAGER = "0x360e68faccca8ca495c1b759fd9eee466db9fb32"
POOL_ID = "0x864abca0a6202dba5b8868772308da953ff125b0f95015adbf89aaf579e903a8"
SWAP_TOPIC = "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f"
RPC_URL = "https://rpc.example/private-key"
FIRST = 530_170_049
PAGE_END = FIRST + 1_999
LAST = PAGE_END + 10


def _swap_log(block: int, index: int = 16) -> dict[str, Any]:
    return {
        "address": POOL_MANAGER,
        "topics": [SWAP_TOPIC, POOL_ID, "0x" + "00" * 12 + "ab" * 20],
        "data": (
            "0x"
            "ffffffffffffffffffffffffffffffffffffffffffffffffff2048b3c914b661"
            "0000000000000000000000000000000000000000000000000000000005d0f7bf"
            "00000000000000000000000000000000000000000002949e7abcdcd50f3b5f9c"
            "0000000000000000000000000000000000000000000000000065fec37afc9d78"
            "fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffce796"
            "0000000000000000000000000000000000000000000000000000000000000271"
        ),
        "blockNumber": hex(block),
        "transactionIndex": "0xd",
        "logIndex": hex(index),
        "transactionHash": "0x" + "cd" * 32,
        "blockHash": "0x" + "ef" * 32,
        "removed": False,
    }


def _rpc(
    results: dict[str, Any],
) -> tuple[httpx.AsyncClient, list[dict[str, Any]]]:
    results = {
        "eth_chainId": "0xa4b1",
        "eth_getBlockByNumber": {"number": hex(LAST)},
        **results,
    }
    calls: list[dict[str, Any]] = []

    def handle(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        calls.append(body)
        result = results[body["method"]]
        if callable(result):
            result = result(body["params"])
        if isinstance(result, httpx.Response):
            return result
        return httpx.Response(200, json={"jsonrpc": "2.0", "id": body["id"], "result": result})

    return httpx.AsyncClient(transport=httpx.MockTransport(handle)), calls


@pytest.mark.anyio
async def test_decodes_and_orders_swaps_across_bounded_pages():
    def get_logs(params: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return {
            hex(FIRST): [_swap_log(FIRST, 17), _swap_log(FIRST)],
            hex(PAGE_END + 1): [_swap_log(LAST)],
        }[params[0]["fromBlock"]]

    client, calls = _rpc({"eth_getLogs": get_logs})
    async with client:
        window = await load_swap_window(client, RPC_URL, FIRST, LAST)

    assert isinstance(window, SwapWindow)
    assert (window.first_block, window.last_block) == (FIRST, LAST)
    assert [(swap.block_number, swap.log_index) for swap in window.swaps] == [
        (FIRST, 16),
        (FIRST, 17),
        (LAST, 16),
    ]
    assert window.swaps[0] == Swap(
        block_number=FIRST,
        transaction_index=13,
        log_index=16,
        tick=-202_858,
        amount0=-62_970_457_773_263_263,
        amount1=97_580_991,
        sqrt_price_x96=3_119_685_308_444_187_840_700_316,
        liquidity=28_709_088_183_229_816,
        fee_pips=625,
    )
    assert [(call["method"], call["params"]) for call in calls] == [
        ("eth_chainId", []),
        ("eth_getBlockByNumber", ["finalized", False]),
        (
            "eth_getLogs",
            [
                {
                    "fromBlock": hex(FIRST),
                    "toBlock": hex(PAGE_END),
                    "address": POOL_MANAGER,
                    "topics": [SWAP_TOPIC, POOL_ID],
                }
            ],
        ),
        (
            "eth_getLogs",
            [
                {
                    "fromBlock": hex(PAGE_END + 1),
                    "toBlock": hex(LAST),
                    "address": POOL_MANAGER,
                    "topics": [SWAP_TOPIC, POOL_ID],
                }
            ],
        ),
    ]


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("rpc_changes", "message", "last_method"),
    [
        ({"eth_chainId": "0xa4b2"}, "Arbitrum One", "eth_chainId"),
        ({"eth_getBlockByNumber": {"number": hex(LAST - 1)}}, "finalized", "eth_getBlockByNumber"),
        ({"eth_getLogs": None}, "logs", "eth_getLogs"),
        ({"eth_getLogs": httpx.Response(429, text="private-key")}, "unavailable", "eth_getLogs"),
        (
            {
                "eth_getLogs": httpx.Response(
                    200, json={"jsonrpc": "2.0", "id": 1, "error": {"message": "private-key"}}
                )
            },
            "eth_getLogs",
            "eth_getLogs",
        ),
    ],
)
async def test_rejects_untrusted_rpc_results(rpc_changes, message, last_method):
    client, calls = _rpc(rpc_changes)
    async with client:
        with pytest.raises(AmmMarketDataError, match=message) as error:
            await load_swap_window(client, RPC_URL, FIRST, LAST)

    assert "private-key" not in str(error.value)
    assert calls[-1]["method"] == last_method


@pytest.mark.anyio
@pytest.mark.parametrize(
    "alter",
    [
        lambda log: [{**log, "removed": True}],
        lambda log: [{**log, "address": "0x" + "ab" * 20}],
        lambda log: [{**log, "topics": [SWAP_TOPIC, "0x" + "ab" * 32, log["topics"][2]]}],
        lambda log: [{**log, "blockNumber": hex(PAGE_END + 1)}],
        lambda log: [{**log, "data": log["data"][:-1]}],
        lambda log: [{**log, "data": "0x00" + log["data"][4:]}],
        lambda log: [log, log],
    ],
)
async def test_rejects_malformed_and_duplicate_logs(
    alter: Callable[[dict[str, Any]], list[dict[str, Any]]],
):
    client, _ = _rpc({"eth_getLogs": alter(_swap_log(FIRST))})
    async with client:
        with pytest.raises(AmmMarketDataError):
            await load_swap_window(client, RPC_URL, FIRST, LAST)


@pytest.mark.anyio
@pytest.mark.parametrize(("first", "last"), [(True, 1), (-1, 1), (2, 1), (1, 20_001)])
async def test_rejects_invalid_windows_before_rpc(first, last):
    client, calls = _rpc({})
    async with client:
        with pytest.raises(ValueError, match="block"):
            await load_swap_window(client, RPC_URL, first, last)
    assert calls == []


@pytest.mark.anyio
async def test_returns_an_empty_finalized_window():
    client, _ = _rpc({"eth_getLogs": []})
    async with client:
        assert await load_swap_window(client, RPC_URL, FIRST, FIRST) == SwapWindow(FIRST, FIRST, ())


@pytest.mark.anyio
async def test_rejects_windows_exceeding_the_log_limit_across_pages():
    def get_logs(params: list[dict[str, Any]]) -> list[dict[str, Any]]:
        block = int(params[0]["fromBlock"], 16)
        count = 2_501 if block == FIRST else 2_500
        return [_swap_log(block, index) for index in range(count)]

    client, _ = _rpc({"eth_getLogs": get_logs})
    async with client:
        with pytest.raises(AmmMarketDataError, match="log limit"):
            await load_swap_window(client, RPC_URL, FIRST, LAST)


@pytest.mark.anyio
async def test_rejects_oversized_rpc_response():
    client, _ = _rpc({"eth_getLogs": httpx.Response(200, content=b" " * (4 * 1024 * 1024 + 1))})
    async with client:
        with pytest.raises(AmmMarketDataError, match="size limit"):
            await load_swap_window(client, RPC_URL, FIRST, LAST)
