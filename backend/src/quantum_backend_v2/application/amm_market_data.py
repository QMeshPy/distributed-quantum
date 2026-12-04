"""Read finalized swaps for the fixed native ETH/USDC Uniswap v4 pool on Arbitrum One."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

import httpx

ARBITRUM_ONE_CHAIN_ID = 42161
POOL_MANAGER = "0x360e68faccca8ca495c1b759fd9eee466db9fb32"
POOL_ID = "0x864abca0a6202dba5b8868772308da953ff125b0f95015adbf89aaf579e903a8"
SWAP_TOPIC = "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f"
TICK_SPACING = 10
MAX_BLOCK_SPAN = 20_000
_PAGE_BLOCK_SPAN = 2_000
_MAX_LOGS = 5_000
_MAX_RPC_BYTES = 4 * 1024 * 1024
_MIN_SQRT_PRICE = 4_295_128_739
_MAX_SQRT_PRICE = 1_461_446_703_485_210_103_287_273_052_203_988_822_378_723_970_342
_MAX_TICK = 887_272
_QUANTITY = re.compile(r"0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,63})")
_HEX = re.compile(r"0x[0-9a-fA-F]+")


@dataclass(frozen=True)
class _ArbitrumOneEndpoint:
    rpc_env_var: str = "QB2_ARBITRUM_ONE_RPC_URL"
    public_rpc_url: str | None = None


ARBITRUM_ONE_MARKET_DATA = _ArbitrumOneEndpoint()


class AmmMarketDataError(OSError):
    """The provider did not supply a usable finalized window."""


@dataclass(frozen=True)
class Swap:
    block_number: int
    transaction_index: int
    log_index: int
    tick: int
    amount0: int
    amount1: int
    sqrt_price_x96: int
    liquidity: int
    fee_pips: int


@dataclass(frozen=True)
class SwapWindow:
    first_block: int
    last_block: int
    swaps: tuple[Swap, ...]


async def _rpc(
    client: httpx.AsyncClient, rpc_url: str, method: str, params: list[object]
) -> object:
    try:
        async with client.stream(
            "POST",
            rpc_url,
            json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params},
            headers={"Accept-Encoding": "identity"},
            timeout=10.0,
            follow_redirects=False,
        ) as response:
            response.raise_for_status()
            content = bytearray()
            async for chunk in response.aiter_bytes(chunk_size=64 * 1024):
                if len(content) + len(chunk) > _MAX_RPC_BYTES:
                    raise AmmMarketDataError("Arbitrum RPC response exceeds the size limit")
                content.extend(chunk)
            body = json.loads(content)
    except (httpx.HTTPError, httpx.InvalidURL, ValueError, RecursionError):
        raise AmmMarketDataError("Arbitrum RPC unavailable") from None

    if (
        not isinstance(body, dict)
        or body.get("jsonrpc") != "2.0"
        or type(body.get("id")) is not int
        or body["id"] != 1
        or "result" not in body
        or "error" in body
    ):
        raise AmmMarketDataError(f"Arbitrum RPC rejected {method}")
    return body["result"]


def _quantity(value: object) -> int:
    if not isinstance(value, str) or not _QUANTITY.fullmatch(value):
        raise AmmMarketDataError("Invalid Arbitrum RPC quantity")
    return int(value, 16)


def _hex_data(value: object, size: int) -> str:
    if not isinstance(value, str) or len(value) != 2 * size + 2 or not _HEX.fullmatch(value):
        raise AmmMarketDataError("Invalid Arbitrum swap log data")
    return value.lower()


def _decode_swap(raw: object, first_block: int, last_block: int) -> Swap:
    if not isinstance(raw, dict) or raw.get("removed") is not False:
        raise AmmMarketDataError("Invalid or removed Arbitrum swap log")
    topics = raw.get("topics")
    if (
        _hex_data(raw.get("address"), 20) != POOL_MANAGER
        or not isinstance(topics, list)
        or len(topics) != 3
        or _hex_data(topics[0], 32) != SWAP_TOPIC
        or _hex_data(topics[1], 32) != POOL_ID
        or not _hex_data(topics[2], 32).startswith("0x" + "0" * 24)
    ):
        raise AmmMarketDataError("Arbitrum swap log does not match the configured pool")

    block = _quantity(raw.get("blockNumber"))
    transaction_index = _quantity(raw.get("transactionIndex"))
    log_index = _quantity(raw.get("logIndex"))
    if not first_block <= block <= last_block:
        raise AmmMarketDataError("Arbitrum swap log is outside the requested page")

    data = bytes.fromhex(_hex_data(raw.get("data"), 6 * 32)[2:])
    amount0 = int.from_bytes(data[:32], "big", signed=True)
    amount1 = int.from_bytes(data[32:64], "big", signed=True)
    sqrt_price = int.from_bytes(data[64:96], "big")
    liquidity = int.from_bytes(data[96:128], "big")
    tick = int.from_bytes(data[128:160], "big", signed=True)
    fee = int.from_bytes(data[160:], "big")
    if (
        not -(1 << 127) <= amount0 < 1 << 127
        or not -(1 << 127) <= amount1 < 1 << 127
        or not _MIN_SQRT_PRICE <= sqrt_price < _MAX_SQRT_PRICE
        or liquidity >= 1 << 128
        or not -_MAX_TICK <= tick <= _MAX_TICK
        or fee > 1_000_000
    ):
        raise AmmMarketDataError("Arbitrum swap log fields are out of bounds")

    return Swap(
        block, transaction_index, log_index, tick, amount0, amount1, sqrt_price, liquidity, fee
    )


async def load_swap_window(
    client: httpx.AsyncClient, rpc_url: str, first_block: int, last_block: int
) -> SwapWindow:
    """Read an inclusive block window from a server-configured Arbitrum One RPC endpoint."""
    if (
        type(first_block) is not int
        or type(last_block) is not int
        or first_block < 0
        or not 1 <= last_block - first_block + 1 <= MAX_BLOCK_SPAN
    ):
        raise ValueError(f"Expected an inclusive block window of 1–{MAX_BLOCK_SPAN} blocks")

    chain_id = _quantity(await _rpc(client, rpc_url, "eth_chainId", []))
    if chain_id != ARBITRUM_ONE_CHAIN_ID:
        raise AmmMarketDataError("RPC endpoint is not Arbitrum One")
    finalized = await _rpc(client, rpc_url, "eth_getBlockByNumber", ["finalized", False])
    if not isinstance(finalized, dict) or last_block > _quantity(finalized.get("number")):
        raise AmmMarketDataError("Requested window reaches beyond the finalized Arbitrum block")

    swaps: dict[tuple[int, int], Swap] = {}
    for start in range(first_block, last_block + 1, _PAGE_BLOCK_SPAN):
        end = min(start + _PAGE_BLOCK_SPAN - 1, last_block)
        logs = await _rpc(
            client,
            rpc_url,
            "eth_getLogs",
            [
                {
                    "address": POOL_MANAGER,
                    "topics": [SWAP_TOPIC, POOL_ID],
                    "fromBlock": hex(start),
                    "toBlock": hex(end),
                }
            ],
        )
        if not isinstance(logs, list):
            raise AmmMarketDataError("Arbitrum RPC returned invalid swap logs")
        if len(swaps) + len(logs) > _MAX_LOGS:
            raise AmmMarketDataError("Arbitrum swap window exceeds the log limit")

        for raw in logs:
            swap = _decode_swap(raw, start, end)
            key = (swap.block_number, swap.log_index)
            if key in swaps:
                raise AmmMarketDataError("Arbitrum RPC returned a duplicate swap log")
            swaps[key] = swap

    return SwapWindow(first_block, last_block, tuple(swaps[key] for key in sorted(swaps)))
