"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import type { z } from "zod/v4";
import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { Input } from "@/components/arc/input/input";
import { Select } from "@/components/arc/select/select";
import { benchmarkMeasurements, benchmarkReference } from "../lib/pharma-benchmark";

const NUMBER_FORMAT = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 });
const ENDPOINTS = ["IC50", "Ki", "Kd"].map((value) => ({ value, label: value }));
const UNITS = ["nM", "µM"].map((value) => ({ value, label: value }));

export function PharmaBenchmark({ pdbId, rank }: { pdbId: string; rank: number }) {
  const reference = benchmarkReference(pdbId);
  const [comparison, setComparison] = useState<z.output<typeof benchmarkMeasurements> | null>(null);
  const [error, setError] = useState("");

  const compare = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const checked = benchmarkMeasurements.safeParse({
      endpoint: data.get("endpoint"),
      unit: data.get("unit"),
      assay: data.get("assay"),
      candidateValue: Number(data.get("candidateValue")),
      referenceValue: Number(data.get("referenceValue")),
      matched: data.has("matched"),
    });
    setError(checked.success ? "" : checked.error.issues[0].message);
    setComparison(checked.success ? checked.data : null);
  };

  return (
    <section aria-label="Reference benchmark" className="space-y-3 rounded-xl border border-border bg-surface-muted p-4 sm:p-5">
      <h2 className="text-base font-semibold text-foreground">Reference benchmark</h2>
      {!reference ? (
        <p className="text-sm text-subtle">A curated reference is needed for this target. The run provides simulated screening scores.</p>
      ) : (
        <>
          <p className="text-sm text-foreground">Candidate {rank} against <strong className="text-foreground">{reference.name}</strong> for {reference.target}.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <a href={reference.ligandUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">RCSB reference ligand <ExternalLink className="size-3" aria-hidden /></a>
            <a href={reference.publicationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">Structural study <ExternalLink className="size-3" aria-hidden /></a>
            <a href="https://www.ncbi.nlm.nih.gov/books/NBK91995/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">Assay Guidance Manual <ExternalLink className="size-3" aria-hidden /></a>
          </div>
          {!comparison && <p className="text-sm font-medium text-warning">Awaiting matched experimental evidence</p>}
          <p className="text-sm text-subtle">Use values measured for the same target construct and under the same assay conditions. The pipeline’s scores come from a simulation.</p>
          <details className="rounded-lg border border-border">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-info">Compare matched assay measurements</summary>
            <form className="space-y-3 px-3 pb-3 pt-1" onSubmit={compare} onChange={() => { setComparison(null); setError(""); }}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select label="Endpoint" name="endpoint" defaultValue="IC50" options={ENDPOINTS} />
                <Select label="Shared unit" name="unit" defaultValue="nM" options={UNITS} />
                <Input label="Candidate value" name="candidateValue" type="number" step="any" min="0" required />
                <Input label={`${reference.name} value`} name="referenceValue" type="number" step="any" min="0" required />
              </div>
              <Input label="Assay report ID or DOI" name="assay" autoComplete="off" maxLength={300} required />
              <Checkbox name="matched" label="Both values come from matched assay conditions." required />
              {error && <p className="text-sm text-danger" role="alert">{error}</p>}
              <Button size="sm" variant="secondary" type="submit">Compare values</Button>
            </form>
          </details>
          {comparison && (
            <div role="status" className="space-y-1 rounded-lg border border-info/20 bg-info/[0.06] p-3 text-sm text-foreground">
              <p className="font-semibold text-foreground">{comparison.direction === "equal" ? `Same measured ${comparison.endpoint}` : `Candidate has a ${comparison.direction} measured ${comparison.endpoint}`}</p>
              <p>Candidate {NUMBER_FORMAT.format(comparison.candidateValue)} {comparison.unit} · {reference.name} {NUMBER_FORMAT.format(comparison.referenceValue)} {comparison.unit}</p>
              {Number.isFinite(comparison.referenceToCandidateRatio) && comparison.referenceToCandidateRatio > 0 && <p>Reference-to-candidate ratio {NUMBER_FORMAT.format(comparison.referenceToCandidateRatio)}×</p>}
              <p className="break-words text-xs text-subtle">Assay report {comparison.assay}. This compares the supplied point estimates for one endpoint. Clinical superiority requires clinical evidence.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
