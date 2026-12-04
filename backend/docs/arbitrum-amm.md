# Arbitrum AMM analysis

The authenticated API analyzes finalized native ETH/USDC swaps from one Uniswap v4 pool on Arbitrum One. It compares liquidity policies, estimates historical execution shortfall, and calculates an unsigned competitive fee from caller-supplied output amounts.

Docker Compose uses the public Arbitrum One RPC at `https://arb1.arbitrum.io/rpc` by default. To use another provider, set `QB2_ARBITRUM_ONE_RPC_URL` in the root `.env`. When running the backend outside Docker Compose, set the variable in the backend process environment. The provider must support finalized blocks and historical `eth_getLogs`.

Recreate the backend container to apply the Compose configuration:

```sh
docker compose up -d --no-deps --force-recreate backend
```

The application validates the chain ID and reads the official Uniswap PoolManager. Workers and the coordinator need the same code version to dispatch AMM QAOA batches over the existing compute protocol.

## Compare liquidity policies

In QMeshPy, sign in and open **Finance → Arbitrum liquidity replay** to run the
preset benchmark or enter custom block windows. The page displays the comparison,
shortfall, and worker execution and can download the complete analysis as JSON.

```sh
curl -X POST http://localhost:8081/api/v1/amm/arbitrum/analyze \
  -H "Authorization: Bearer ${QMesh_BEARER_TOKEN}" \
  -H 'Content-Type: application/json' \
  -d '{"first_block":530170049,"training_end_block":530190048,"last_block":530198048,"capital_usdc":1000,"gas_usdc":2,"shortfall_bps":8}'
```

Windows are inclusive, contiguous, and capped at 20,000 blocks and 5,000 swaps each. Requests can provide four to six distinct tick-aligned pairs in `ranges`. The optimizer chooses two. By default, it derives four ranges from the last training tick. The two middle candidates form the fixed baseline. The optimizer only scores training events. The next window evaluates each chosen policy. The report includes the block ranges, swap counts and digests of the decoded inputs.

- **Classical baseline.** Exact enumeration maximizes the fraction of training USDC volume whose post-swap tick falls within either selected range. Overlap counts once. All methods share this scoring pass. The report separates scoring time from exact selection time and quantum-search time.
- **Distributed QAOA.** Four batches evaluate 32 parameter candidates for a two-layer, four-to-six-qubit statevector circuit. An XY mixer preserves the two-range budget. Healthy peers evaluate independent batches through libp2p, and unreadable or unavailable peer results fall back to the coordinator. The coordinator checks the energy of each reported winning candidate. The report includes actual peer IDs, attempts, elapsed times, feasible-state probability, and the selected OpenQASM circuit.
- **Iterative quantum amplitude estimation.** The coordinator model encodes empirical shortfall bins weighted by observed swap counts. A Boolean oracle marks bins meeting the requested threshold. The response shows the simulated estimate, its algorithmic confidence interval and query costs, and the exact classical frequency. This interval describes estimator uncertainty on the fixed empirical distribution. Historical swaps and their price impact are evidence for the benchmark, without attributing causes to MEV or forecasting future fills.
- **Liquidity economics.** The report allocates equal capital to each chosen range, marks terminal inventory at the last observed price, and compares against holding the starting tokens. Estimated fee share covers observations whose endpoints stay in range with the same observed pool liquidity. The estimate uses gross swap fees, accounts for overlapping selected positions jointly, and omits uncertain tick crossings, protocol fees, and the simulated positions' effect on market behavior. Gas is a caller-supplied budget in USDC.

Distributed execution spreads independent simulator jobs and can absorb unavailable workers. The small exact workload remains a useful reference. A speedup measurement requires comparing the same workload on one coordinator and independent peers, including RPC and verification costs. Hardware studies also need state-preparation, noise and device queue costs.

## Calculate a competitive fee

```sh
curl -X POST http://localhost:8081/api/v1/amm/arbitrum/competitive-fee \
  -H "Authorization: Bearer ${QMesh_BEARER_TOKEN}" \
  -H 'Content-Type: application/json' \
  -d '{"gross_output":"1000000","rival_output":"995000","edge_pips":100,"max_fee_pips":10000}'
```

Pass gross output and observed rival output in the same token base units. Amounts are decimal strings and fees are integer parts per million. The response can decline if gross output falls short of the minimum needed to beat the rival. This is the fee policy calculation from Neat Swap's FeeLast quote flow. It does not query venues, choose an execution path, sign a quote, or send a transaction.

The fixed, offline [prototype replay](arbitrum-liquidity-replay.md) remains available to reproduce the original application benchmark. The API above uses live finalized history, the worker dispatcher and a separate defensive risk model.
