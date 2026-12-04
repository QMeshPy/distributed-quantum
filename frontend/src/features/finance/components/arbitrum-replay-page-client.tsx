"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Activity, ArrowDown, ArrowLeft, Radio, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROUTES, UI } from "@/constants";
import { useArbitrumReplay } from "../hooks/use-arbitrum-replay";
import {
  arbitrumReplayDefaults,
  arbitrumReplaySchema,
  type ArbitrumReplayRequest,
} from "../schemas/arbitrum-replay.schema";
import { ArbitrumReplayResults } from "./arbitrum-replay-results";
import styles from "./arbitrum-replay.module.css";

const copy = UI.ARBITRUM_REPLAY;
const groups = [
  {
    title: copy.WINDOWS,
    description: copy.WINDOW_HELP,
    fields: [
      { name: "first_block", label: copy.FIRST_BLOCK, step: 1 },
      { name: "training_end_block", label: copy.TRAINING_END, step: 1 },
      { name: "last_block", label: copy.LAST_BLOCK, step: 1 },
    ],
  },
  {
    title: copy.ASSUMPTIONS,
    description: null,
    fields: [
      { name: "capital_usdc", label: copy.CAPITAL, step: "any" },
      { name: "gas_usdc", label: copy.GAS, step: "any" },
      { name: "shortfall_bps", label: copy.SHORTFALL, step: "any" },
    ],
  },
] as const;

export function ArbitrumReplayPageClient() {
  const replay = useArbitrumReplay();
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<ArbitrumReplayRequest>({
    resolver: zodResolver(arbitrumReplaySchema),
    defaultValues: arbitrumReplayDefaults,
  });
  const StateIcon = replay.isPending ? RotateCcw : Activity;

  return (
    <div className="@container mx-auto w-full max-w-[90rem] px-4 py-5 sm:px-7 sm:py-7">
      <header className={styles.hero}>
        <div className="relative grid gap-7 @min-[47rem]:grid-cols-[minmax(0,1fr)_auto] @min-[47rem]:items-end">
          <div className="min-w-0">
            <Link href={ROUTES.FINANCE} className="inline-flex items-center gap-2 text-sm text-muted-foreground outline-ring underline-offset-4 hover:text-foreground hover:underline">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {UI.NAV.FINANCE}
            </Link>
            <h1 className="mt-4 max-w-3xl text-[clamp(2rem,5cqw,3.625rem)] leading-[1.05] font-medium tracking-[-0.045em]">
              {copy.TITLE}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">{copy.DESCRIPTION}</p>
          </div>
          <div className="w-fit min-w-0 rounded-xl border border-chart-2/20 bg-surface-dark/75 px-4 py-3.5">
            <div className="flex items-center gap-2.5 text-lg leading-none font-medium tracking-tight">
              <Activity aria-hidden="true" className="size-4 text-chart-2" />
              {copy.PAIR}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{copy.MARKET}</p>
          </div>
        </div>
      </header>

      <div className="mt-6 grid items-start gap-6 @min-[52rem]:grid-cols-[minmax(19rem,0.36fr)_minmax(0,0.64fr)]">
        <section aria-labelledby="arbitrum-config-heading" className="min-w-0 overflow-hidden rounded-2xl border border-hairline bg-surface-soft">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-4 sm:px-5">
            <h2 id="arbitrum-config-heading" className="text-lg leading-tight font-medium tracking-tight">{copy.SETTINGS}</h2>
            <Button type="button" variant="ghost" size="sm" disabled={!isDirty || replay.isPending} onClick={() => reset(arbitrumReplayDefaults)}>
              <RotateCcw aria-hidden="true" />
              <span>{copy.PRESET}</span>
            </Button>
          </div>
          <form noValidate className="space-y-5 px-4 py-5 sm:px-5" onSubmit={handleSubmit((input) => replay.mutate(input))}>
            {groups.map(({ title, description, fields }) => (
              <fieldset key={title} className="min-w-0 space-y-2.5" disabled={replay.isPending}>
                <legend className="mb-2 text-sm font-medium">{title}</legend>
                {description && <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>}
                <div className="grid gap-3 @min-[38rem]:@max-[52rem]:grid-cols-3">
                  {fields.map(({ name, label, step }) => {
                    const error = errors[name]?.message;
                    const id = `arbitrum-${name}`;
                    return (
                      <div key={name} className="min-w-0 space-y-1.5">
                        <Label htmlFor={id} className="min-h-4 text-xs text-muted-foreground">{label}</Label>
                        <Input
                          id={id}
                          type="number"
                          inputMode={step === 1 ? "numeric" : "decimal"}
                          step={step}
                          required
                          className="h-10 bg-background px-3 font-mono text-sm tabular-nums"
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${id}-error` : undefined}
                          {...register(name, { valueAsNumber: true })}
                        />
                        {error && <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <div className="space-y-3 border-t border-hairline pt-4">
              <Button type="submit" className="h-11 w-full gap-2" disabled={replay.isPending}>
                <StateIcon aria-hidden="true" className={replay.isPending ? "motion-safe:animate-spin" : undefined} />
                {replay.isPending ? copy.PROCESSING : replay.error ? copy.RUN_AGAIN : copy.RUN}
              </Button>
              {replay.error && <p role="alert" className="text-xs leading-relaxed text-destructive">{replay.error.message}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Radio aria-hidden="true" className="size-3.5 text-chart-2" />
                  {copy.READ_ONLY}
                </span>
                {replay.data && (
                  <a href="#arbitrum-results-heading" className="inline-flex items-center gap-1.5 underline underline-offset-4 @min-[52rem]:hidden">
                    {copy.VIEW_RESULTS}
                    <ArrowDown aria-hidden="true" className="size-3" />
                  </a>
                )}
              </div>
            </div>
          </form>
        </section>

        <section aria-labelledby="arbitrum-results-heading" className="min-w-0 space-y-4">
          <h2 id="arbitrum-results-heading" className="scroll-mt-4 text-xl font-medium tracking-tight">{copy.RESULTS}</h2>
          <div role="status" className={replay.data ? "sr-only" : styles.empty}>
            {!replay.data && <StateIcon aria-hidden="true" className={`size-6 text-chart-2 ${replay.isPending ? "motion-safe:animate-spin" : ""}`} />}
            {!replay.data && <p className="mt-3 text-base font-medium text-foreground">{replay.isPending ? copy.PROCESSING : replay.error ? copy.FAILED : copy.NO_RESULTS}</p>}
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-muted-foreground">
              {replay.isPending ? copy.RUNNING : replay.data ? copy.COMPLETE : replay.error ? null : copy.EMPTY}
            </p>
          </div>
          {replay.data && <ArbitrumReplayResults result={replay.data} />}
        </section>
      </div>
    </div>
  );
}
