"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
  const { register, handleSubmit, formState: { errors } } = useForm<ArbitrumReplayRequest>({
    resolver: zodResolver(arbitrumReplaySchema),
    defaultValues: arbitrumReplayDefaults,
  });

  return (
    <div className="mx-auto max-w-screen-xl space-y-6 px-4 py-6 sm:p-6">
      <header className="space-y-2">
        <Link href={ROUTES.FINANCE} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          {UI.NAV.FINANCE}
        </Link>
        <h1 className="text-3xl font-normal tracking-tight">{copy.TITLE}</h1>
        <p className="text-sm font-medium">{copy.MARKET}</p>
        <p className="max-w-xl text-sm text-muted-foreground">{copy.DESCRIPTION}</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <Card className="border-hairline bg-surface-soft">
          <CardHeader>
            <h2 className="text-lg font-medium">{copy.SETTINGS}</h2>
          </CardHeader>
          <CardContent>
            <form noValidate className="space-y-5" onSubmit={handleSubmit((input) => replay.mutate(input))}>
              {groups.map(({ title, description, fields }) => (
                <fieldset key={title} className="space-y-3" disabled={replay.isPending}>
                  <legend className="text-sm font-medium">{title}</legend>
                  {description && <p className="text-xs text-muted-foreground">{description}</p>}
                  {fields.map(({ name, label, step }) => {
                    const error = errors[name]?.message;
                    const id = `arbitrum-${name}`;
                    return (
                      <div key={name} className="space-y-1.5">
                        <Label htmlFor={id}>{label}</Label>
                        <Input
                          id={id}
                          type="number"
                          step={step}
                          required
                          className="h-10 tabular-nums"
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${id}-error` : undefined}
                          {...register(name, { valueAsNumber: true })}
                        />
                        {error && <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>}
                      </div>
                    );
                  })}
                </fieldset>
              ))}
              <Button type="submit" className="h-10 w-full" disabled={replay.isPending}>
                {copy.RUN}
              </Button>
              {replay.error && <p role="alert" className="text-sm text-destructive">{replay.error.message}</p>}
            </form>
          </CardContent>
        </Card>

        <section aria-labelledby="arbitrum-results-heading" className="min-w-0 space-y-4">
          <h2 id="arbitrum-results-heading" className="text-lg font-medium">{copy.RESULTS}</h2>
          <div role="status" className={replay.data ? "sr-only" : "rounded-xl border border-hairline bg-surface-soft px-5 py-6 text-sm text-muted-foreground"}>
            {replay.isPending ? copy.RUNNING : replay.data ? copy.COMPLETE : replay.error ? copy.FAILED : copy.EMPTY}
          </div>
          {replay.data && <ArbitrumReplayResults result={replay.data} />}
        </section>
      </div>
    </div>
  );
}
