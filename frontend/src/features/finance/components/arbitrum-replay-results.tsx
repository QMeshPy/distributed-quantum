"use client";

import { ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UI } from "@/constants";
import type { ArbitrumReplay } from "../hooks/use-arbitrum-replay";
import styles from "./arbitrum-replay.module.css";

const copy = UI.ARBITRUM_REPLAY;
const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });
const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const windows = [["training", copy.TRAINING], ["holdout", copy.HOLDOUT]] as const;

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
  const evidence = [
    [copy.POOL_ID, market.pool_id],
    [copy.TRAINING_HASH, market.training.input_sha256],
    [copy.HOLDOUT_HASH, market.holdout.input_sha256],
    ...quantum.dispatch.peer_ids.map((peer, index) => [copy.WORKER(index + 1), peer]),
  ];

  return (
    <div className="@container space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-surface-soft px-4 py-4 sm:px-5">
        <dl className="flex flex-wrap gap-x-7 gap-y-3">
          {windows.map(([key, label]) => {
            const window = market[key];
            return (
              <div key={key} className="min-w-0 space-y-1">
                <dt className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span aria-hidden="true" className={`size-2 rounded-full ${key === "training" ? "bg-chart-3" : "bg-chart-2"}`} />
                  {label}
                </dt>
                <dd className="font-mono text-sm">{copy.SWAPS(count.format(window.swap_count))}</dd>
                <dd className="text-xs text-muted-foreground tabular-nums">
                  {count.format(window.first_block)}–{count.format(window.last_block)}
                </dd>
              </div>
            );
          })}
        </dl>
        <Button variant="outline" onClick={() => downloadReplay(result)}>
          <Download aria-hidden="true" />
          {copy.DOWNLOAD}
        </Button>
      </div>

      <section aria-labelledby="arbitrum-coverage-heading" className="overflow-hidden rounded-2xl border border-hairline bg-surface-soft">
        <div className="border-b border-hairline px-4 py-4 sm:px-5">
          <h3 id="arbitrum-coverage-heading" className="text-base font-medium tracking-tight">{copy.COVERAGE}</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.COVERAGE_HINT}</p>
        </div>
        <ul className="divide-y divide-hairline">
          {policies.map(([label, policy]) => (
            <li key={label} className="px-4 py-4 sm:px-5">
              <h4 className="mb-3 text-sm leading-tight font-medium">{label}</h4>
              <div className="grid gap-x-5 gap-y-2.5 @min-[23rem]:grid-cols-2">
                {windows.map(([key, windowLabel]) => (
                  <div key={key} className="min-w-0 space-y-1.5">
                    <div className="flex justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">{windowLabel}</span>
                      <span className="font-mono tabular-nums">{percent.format(policy[`${key}_coverage`])}</span>
                    </div>
                    <meter aria-hidden="true" className={`${styles.meter} ${styles[key]}`} max={1} value={policy[`${key}_coverage`]} />
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <details className="group border-t border-hairline">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm outline-ring hover:bg-muted/50 sm:px-5 [&::-webkit-details-marker]:hidden">
            {copy.RANGE_DETAILS}
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
          </summary>
          <div className="border-t border-hairline px-4 py-3 sm:px-5">
            <p className="mb-4 text-xs text-muted-foreground">{copy.RANGE_DETAILS_HINT}</p>
            <div className="grid gap-4 @min-[36rem]:grid-cols-3">
              {policies.map(([label, policy]) => (
                <div key={label} className="min-w-0 space-y-2">
                  <h4 className="text-sm leading-tight font-medium">{label}</h4>
                  <dl className="space-y-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{copy.SELECTED_TICKS}</dt>
                      {policy.selection.map((index) => (
                        <dd key={index} className="font-mono leading-relaxed">{result.ranges[index].join(" to ")}</dd>
                      ))}
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{copy.ESTIMATED_FEES}</dt>
                      <dd className="font-mono">{amount.format(policy.estimated_fee_usdc)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{copy.NET_VS_HOLD}</dt>
                      <dd className="font-mono">{amount.format(policy.net_vs_hold_usdc)}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </details>
      </section>

      <div className="grid gap-4 @min-[30rem]:grid-cols-2">
        <section aria-labelledby="arbitrum-shortfall-heading" className="min-w-0 rounded-2xl border border-hairline bg-surface-soft p-4 sm:p-5">
          <h3 id="arbitrum-shortfall-heading" className="text-sm font-medium">{copy.EXECUTION_SHORTFALL}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{copy.THRESHOLD(risk.shortfall_threshold_bps)}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <dt className="text-xs leading-snug text-muted-foreground">{copy.EXACT_SHORTFALL}</dt>
              <dd className="mt-1 font-mono text-xl">{percent.format(risk.exact_weighted_fraction)}</dd>
            </div>
            {risk.estimation_ran && (
              <div>
                <dt className="text-xs leading-snug text-muted-foreground">{copy.QUANTUM_ESTIMATE}</dt>
                <dd className="mt-1 font-mono text-xl text-chart-2">{percent.format(risk.estimated_fraction)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {risk.estimation_ran
              ? copy.CONFIDENCE(percent.format(risk.confidence_level), percent.format(low), percent.format(high))
              : copy.ESTIMATION_SKIPPED}
          </p>
        </section>

        <section aria-labelledby="arbitrum-execution-heading" className="min-w-0 rounded-2xl border border-hairline bg-surface-soft p-4 sm:p-5">
          <h3 id="arbitrum-execution-heading" className="text-sm font-medium">{copy.EXECUTION}</h3>
          <p className="mt-2 w-fit rounded-full border border-chart-2/20 bg-chart-2/10 px-2.5 py-1 text-xs font-medium text-chart-2">
            {copy.DISPATCH[quantum.dispatch.mode]}
          </p>
          <p className="mt-3 text-sm leading-relaxed">
            {copy.DISPATCH_DETAILS(quantum.qubits, quantum.parameter_evaluations, quantum.dispatch.peer_ids.length)}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{copy.EXECUTION_NOTE}</p>
        </section>
      </div>

      <details className="group rounded-2xl border border-hairline bg-surface-soft">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm outline-ring hover:bg-muted/50 sm:px-5 [&::-webkit-details-marker]:hidden">
          {copy.BENCHMARK_DETAILS}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
        </summary>
        <dl className="space-y-3 border-t border-hairline px-4 py-4 sm:px-5">
          {evidence.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 font-mono text-xs leading-relaxed break-all">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
