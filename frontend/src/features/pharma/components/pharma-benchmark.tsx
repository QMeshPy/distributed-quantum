"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import type { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { benchmarkMeasurements, benchmarkReference } from "../lib/pharma-benchmark";

const INPUT = "block w-full rounded-lg border border-white/15 bg-[#11151d] px-3 py-2 text-sm text-white";
const LABEL = "block space-y-1.5 text-xs font-medium text-white/75";
const NUMBER_FORMAT = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 });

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
    <section aria-label="Reference benchmark" className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
      <h2 className="text-base font-semibold text-white">Reference benchmark</h2>
      {!reference ? (
        <p className="text-sm text-white/65">A curated reference is needed for this target. The run provides simulated screening scores.</p>
      ) : (
        <>
          <p className="text-sm text-white/75">Candidate {rank} against <strong className="text-white">{reference.name}</strong> for {reference.target}.</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <a href={reference.ligandUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:underline">RCSB reference ligand <ExternalLink className="size-3" aria-hidden /></a>
            <a href={reference.publicationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:underline">Structural study <ExternalLink className="size-3" aria-hidden /></a>
            <a href="https://www.ncbi.nlm.nih.gov/books/NBK91995/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:underline">Assay Guidance Manual <ExternalLink className="size-3" aria-hidden /></a>
          </div>
          {!comparison && <p className="text-sm font-medium text-amber-200">Awaiting matched experimental evidence</p>}
          <p className="text-sm text-white/65">Use values measured for the same target construct and under the same assay conditions. The pipeline’s scores come from a simulation.</p>
          <details className="rounded-lg border border-white/10">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-sky-200">Compare matched assay measurements</summary>
            <form className="space-y-3 px-3 pb-3 pt-1" onSubmit={compare} onChange={() => { setComparison(null); setError(""); }}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className={LABEL}>Endpoint
                  <select name="endpoint" className={INPUT}><option>IC50</option><option>Ki</option><option>Kd</option></select>
                </label>
                <label className={LABEL}>Shared unit
                  <select name="unit" className={INPUT}><option>nM</option><option>µM</option></select>
                </label>
                <label className={LABEL}>Candidate value
                  <input name="candidateValue" type="number" step="any" min="0" required className={INPUT} />
                </label>
                <label className={LABEL}>{reference.name} value
                  <input name="referenceValue" type="number" step="any" min="0" required className={INPUT} />
                </label>
              </div>
              <label className={LABEL}>Assay report ID or DOI
                <input name="assay" autoComplete="off" maxLength={300} required className={INPUT} />
              </label>
              <label className="flex items-start gap-2 text-xs text-white/75">
                <input name="matched" type="checkbox" required className="mt-0.5 accent-emerald-400" />
                Both values come from matched assay conditions.
              </label>
              {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
              <Button size="sm" variant="outline" type="submit">Compare values</Button>
            </form>
          </details>
          {comparison && (
            <div role="status" className="space-y-1 rounded-lg border border-sky-400/20 bg-sky-400/[0.06] p-3 text-sm text-white/80">
              <p className="font-semibold text-white">{comparison.direction === "equal" ? `Same measured ${comparison.endpoint}` : `Candidate has a ${comparison.direction} measured ${comparison.endpoint}`}</p>
              <p>Candidate {NUMBER_FORMAT.format(comparison.candidateValue)} {comparison.unit} · {reference.name} {NUMBER_FORMAT.format(comparison.referenceValue)} {comparison.unit}</p>
              {Number.isFinite(comparison.referenceToCandidateRatio) && comparison.referenceToCandidateRatio > 0 && <p>Reference-to-candidate ratio {NUMBER_FORMAT.format(comparison.referenceToCandidateRatio)}×</p>}
              <p className="break-words text-xs text-white/65">Assay report {comparison.assay}. This compares the supplied point estimates for one endpoint. Clinical superiority requires clinical evidence.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
