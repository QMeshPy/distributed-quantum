# Arbitrum liquidity replay

QMeshPy compares a fixed concentrated-liquidity policy, exact enumeration, and a Qiskit QAOA circuit on the same four candidate ranges and two-range budget. This read-only demo uses a checked-in sample and runs offline after installing the backend dependencies.

```sh
cd backend
uv sync
uv run python scripts/arbitrum_liquidity_demo.py
uv run pytest tests/unit/test_arbitrum_liquidity_demo.py -q
```

The JSON report includes the pool, block windows, selected ranges, coverage scores, QAOA selection probability, and the parameterized search's final bound circuit in OpenQASM 2.

## Dataset and metric

The fixture aggregates 1,394 Uniswap v4 ETH/USDC swaps on Arbitrum One into 10-tick buckets. To regenerate the inputs, read `Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)` logs from the [official PoolManager](https://developers.uniswap.org/docs/protocols/v4/deployments) and filter the indexed pool ID `0x864abca0a6202dba5b8868772308da953ff125b0f95015adbf89aaf579e903a8`. Sort by block and log index. Group the absolute `amount1` in raw USDC units by the post-swap tick rounded down to the pool's tick spacing. Train on blocks 530170049–530190048 and evaluate on blocks 530190049–530198048. The ranges are set from the last observed training tick.

Coverage is the fraction of observed USDC volume whose post-swap tick lies in at least one selected range. Overlaps count once. A post-swap observation does not reveal which ticks a swap crossed or what a hypothetical position would earn. Fee revenue, inventory P&L, and transaction costs require a full liquidity replay.

The exact solver enumerates six pairs. QAOA uses the same coverage objective with an XY mixer that preserves the two-range budget. Its recommendation is the most likely feasible pair in the statevector. In the checked fixture, the fixed policy covers 71.88% of held-out volume, QAOA covers 75.99%, and the exact solver covers 95.74%. These are sample results for the coverage metric.

## Neat Swap integration

The existing [Neat Swap FeeLast hook](https://github.com/Arnab-Afk/ethglobalmumbai/tree/main/packages/fee-last) is the candidate execution layer for a separate Sepolia integration. A contract dry run and the historical replay exercise different inputs. This benchmark uses the live Arbitrum One v4 pool as a public data source and needs no wallet or deployment.
