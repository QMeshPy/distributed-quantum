"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UI } from "@/constants";
import type { ArbitrumReplay } from "../hooks/use-arbitrum-replay";

const copy = UI.ARBITRUM_REPLAY;
const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });
const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function downloadReplay(result: ArbitrumReplay) {
  const file = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "arbitrum-liquidity-replay.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ArbitrumReplayResults({ result }: { result: ArbitrumReplay }) {
  const { market, fixed, exact, quantum, execution_risk: risk } = result;
  const [low, high] = risk.confidence_interval;
  const policies = [[copy.FIXED, fixed], [copy.EXACT, exact], [copy.QUANTUM, quantum]] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-hairline bg-surface-soft px-4 py-3">
        <dl className="space-y-1 text-sm tabular-nums">
          {([["training", copy.TRAINING], ["holdout", copy.HOLDOUT]] as const).map(([key, label]) => {
            const window = market[key];
            return (
              <div key={key} className="flex flex-wrap items-baseline gap-x-2">
                <dt className="font-medium">{label}</dt>
                <dd className="text-muted-foreground">
                  {count.format(window.first_block)}–{count.format(window.last_block)} · {copy.SWAPS(count.format(window.swap_count))}
                </dd>
              </div>
            );
          })}
        </dl>
        <Button variant="outline" onClick={() => downloadReplay(result)}>{copy.DOWNLOAD}</Button>
      </div>

      <Card className="border-hairline bg-surface-soft">
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-medium">{copy.COVERAGE}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{copy.COVERAGE_HINT}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {policies.map(([label, policy]) => (
              <article key={label} className="flex flex-col rounded-lg border border-hairline bg-background p-3">
                <h4 className="mb-2 min-h-10 text-sm font-medium">{label}</h4>
                <dl className="space-y-2 text-sm tabular-nums">
                  <div>
                    <dt className="text-xs text-muted-foreground">{copy.HOLDOUT}</dt>
                    <dd className="text-2xl">{percent.format(policy.holdout_coverage)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{copy.TRAINING}</dt>
                    <dd>{percent.format(policy.training_coverage)}</dd>
                  </div>
                  <div className="border-t border-hairline pt-2">
                    <dt className="text-xs text-muted-foreground">{copy.SELECTED_TICKS}</dt>
                    <dd>{policy.selection.map((index) => result.ranges[index].join(" to ")).join(" / ")}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{copy.ESTIMATED_FEES}</dt>
                    <dd>{amount.format(policy.estimated_fee_usdc)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{copy.NET_VS_HOLD}</dt>
                    <dd>{amount.format(policy.net_vs_hold_usdc)}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="border-hairline bg-surface-soft">
          <CardContent className="space-y-2 text-sm">
            <h3 className="font-medium">{copy.EXECUTION_SHORTFALL}</h3>
            <p className="text-muted-foreground">{copy.THRESHOLD(risk.shortfall_threshold_bps)}</p>
            <p>{copy.EXACT_SHORTFALL} · {percent.format(risk.exact_weighted_fraction)}</p>
            {risk.estimation_ran ? (
              <div>
                <p>{copy.QUANTUM_ESTIMATE} · {percent.format(risk.estimated_fraction)}</p>
                <p className="mt-1 text-muted-foreground">
                  {copy.CONFIDENCE(percent.format(risk.confidence_level), percent.format(low), percent.format(high))}
                </p>
              </div>
            ) : <p className="text-muted-foreground">{copy.ESTIMATION_SKIPPED}</p>}
          </CardContent>
        </Card>

        <Card className="border-hairline bg-surface-soft">
          <CardContent className="space-y-2 text-sm">
            <h3 className="font-medium">{copy.EXECUTION}</h3>
            <p>{copy.DISPATCH[quantum.dispatch.mode]}</p>
            <p className="text-muted-foreground">
              {copy.DISPATCH_DETAILS(quantum.qubits, quantum.parameter_evaluations, quantum.dispatch.peer_ids.length)}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
