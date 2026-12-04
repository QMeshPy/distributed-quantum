import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ArbitrumReplayResults } from "../src/features/finance/components/arbitrum-replay-results";

const policy = {
  selection: [0, 1],
  training_coverage: 0.82,
  holdout_coverage: 0.718758,
  estimated_fee_usdc: 0.02,
  net_vs_hold_usdc: -1.93,
};

const replay = {
  market: {
    pool_id: "0xreplay-pool",
    training: { first_block: 530170049, last_block: 530190048, swap_count: 966, input_sha256: "training-digest" },
    holdout: { first_block: 530190049, last_block: 530198048, swap_count: 428, input_sha256: "holdout-digest" },
  },
  ranges: [[195300, 196000], [195700, 196300]],
  fixed: policy,
  exact: { ...policy, holdout_coverage: 0.957397 },
  quantum: {
    ...policy,
    holdout_coverage: 0.759902,
    qubits: 4,
    parameter_evaluations: 32,
    dispatch: { mode: "local_fallback", peer_ids: [] },
  },
  execution_risk: {
    estimation_ran: true,
    estimated_fraction: 0.070404,
    exact_weighted_fraction: 0.070093,
    confidence_interval: [0.068982, 0.071825],
    confidence_level: 0.95,
    shortfall_threshold_bps: 8,
  },
};

test("replay results distinguish volume coverage, shortfall, and actual execution mode", () => {
  const html = renderToStaticMarkup(<ArbitrumReplayResults result={replay} />);
  for (const text of [
    "428 swaps",
    "USDC volume coverage",
    "71.88%",
    "95.74%",
    "75.99%",
    "Exact historical frequency",
    "7.01%",
    "7.04%",
    "Local fallback",
    "0 remote peers",
  ]) {
    expect(html).toContain(text);
  }
});

test("degenerate shortfall reports the exact frequency alone", () => {
  const html = renderToStaticMarkup(<ArbitrumReplayResults result={{
    ...replay,
    execution_risk: { ...replay.execution_risk, estimation_ran: false, exact_weighted_fraction: 1 },
  }} />);
  expect(html).toContain("100%");
  expect(html).not.toContain("Iterative quantum amplitude estimation");
});

test("comparison plots the returned training and holdout values on the same scale", () => {
  const html = renderToStaticMarkup(<ArbitrumReplayResults result={replay} />);
  expect(html.match(/<meter\b/g)).toHaveLength(6);
  expect(html).toContain('max="1" value="0.718758"');
  expect(html).toContain('max="1" value="0.759902"');
  expect(html).toContain("Benchmark details");
  expect(html).toContain("holdout-digest");
});
