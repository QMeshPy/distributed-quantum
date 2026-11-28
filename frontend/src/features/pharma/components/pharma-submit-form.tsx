"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ExternalLink, FlaskConical, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants";
import { usePdbReference } from "../hooks/use-pdb-reference";
import { useSubmitPharma } from "../hooks/use-submit-pharma";
import { pharmaSubmission } from "../lib/pharma-submission";
import { normalizePdbId, pdbEntryUrl, PDB_ID } from "../lib/pdb-reference";
import { PHARMA_TEMPLATES, type PharmaTemplate } from "../lib/pharma-templates";

const EMPTY_FORM = {
  mode: "discovery" as const,
  target_pdb_id: "",
  seed_source: "generated" as const,
  initial_ligand_smiles: "",
  max_iterations: 5,
  candidate_count: 100,
};
const INPUT = "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white/90 placeholder:text-white/30 focus:border-emerald-400/70 focus:outline-none aria-invalid:border-rose-400/60";
const LABEL = "mb-1.5 block text-sm font-medium text-white/85";
const HELP = "mt-1.5 text-xs leading-relaxed text-white/55";
const ERROR = "mt-1.5 text-xs text-rose-300";

export function PharmaSubmitForm() {
  const router = useRouter();
  const { mutate: submit, isPending } = useSubmitPharma();
  const [preset, setPreset] = useState<PharmaTemplate | null>(null);
  const form = useForm<z.input<typeof pharmaSubmission>, unknown, z.output<typeof pharmaSubmission>>({
    resolver: zodResolver(pharmaSubmission),
    defaultValues: EMPTY_FORM,
  });
  const [mode, target, seedSource] = useWatch({ control: form.control, name: ["mode", "target_pdb_id", "seed_source"] });
  const id = normalizePdbId(target ?? "");
  const reference = usePdbReference(id);
  const validId = PDB_ID.test(id);
  const { errors, isDirty, isSubmitting } = form.formState;

  const choosePreset = (item: PharmaTemplate | null) => {
    setPreset(item);
    form.reset(item ? {
      ...EMPTY_FORM,
      mode: item.mode,
      target_pdb_id: item.target_pdb_id,
      max_iterations: item.max_iterations,
      candidate_count: item.candidate_count,
    } : EMPTY_FORM);
  };

  const choosePresetSeed = () => {
    if (!preset?.initial_ligand_smiles) return;
    form.setValue("seed_source", "provided", { shouldDirty: true });
    form.setValue("initial_ligand_smiles", preset.initial_ligand_smiles, { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit = form.handleSubmit(async (payload) => {
    if (reference.data === null) {
      form.setError("target_pdb_id", { message: "No RCSB entry was found for this ID." }, { shouldFocus: true });
      return;
    }
    if (payload.initial_ligand_smiles) {
      try {
        const { Molecule } = await import("openchemlib");
        if (!Molecule.fromSmiles(payload.initial_ligand_smiles).getAllAtoms()) throw new Error("Empty structure");
      } catch {
        form.setError("initial_ligand_smiles", { message: "Enter a valid SMILES structure." }, { shouldFocus: true });
        return;
      }
    }
    submit(payload, {
      onSuccess: ({ job_id }) => {
        toast.success("Run queued");
        router.push(ROUTES.pharmaJob(job_id));
      },
      onError: (error) => form.setError("root.server", { message: error.message }),
    });
  });

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 sm:px-7">
      <header className="flex items-start gap-3">
        <FlaskConical className="mt-1 size-6 text-emerald-300" aria-hidden />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Submit a drug-discovery run</h1>
          <p className={HELP}>Enter your own target and settings, or use a preset to start.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <form noValidate onSubmit={onSubmit} className="space-y-5 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">Run configuration</h2>
            <span className="text-xs text-white/55">{preset && !isDirty ? preset.title : "Custom configuration"}</span>
          </div>

          <fieldset disabled={isPending || isSubmitting} className="space-y-5">
            <fieldset>
              <legend className={LABEL}>Pipeline mode</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["discovery", "optimization"] as const).map((value) => (
                  <label key={value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${mode === value ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10"}`}>
                    <input type="radio" value={value} {...form.register("mode")} className="mt-1 accent-emerald-400" />
                    <span>
                      <span className="block font-medium capitalize text-white/90">{value}</span>
                      <span className="block text-xs text-white/55">{value === "discovery" ? "Start with a generated pool" : "Choose a starting point"}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="pharma-target" className={LABEL}>Target PDB ID</label>
              <input id="pharma-target" {...form.register("target_pdb_id")} placeholder="1IEP" autoCapitalize="characters" spellCheck={false} aria-invalid={Boolean(errors.target_pdb_id)} aria-describedby="pharma-target-help" className={`${INPUT} font-mono`} />
              <div id="pharma-target-help" className={HELP} aria-live="polite">
                {errors.target_pdb_id?.message && <p className={ERROR}>{errors.target_pdb_id.message}</p>}
                {reference.data ? (
                  <a className="inline-flex items-baseline gap-1.5 text-sky-300 hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">
                    {reference.data.title ?? `RCSB entry ${id}`} <ExternalLink className="size-3 shrink-0" aria-hidden />
                  </a>
                ) : reference.data === null ? (
                  <p className={ERROR}>No matching entry was found in the RCSB PDB.</p>
                ) : validId && reference.isFetching ? "Checking the RCSB Protein Data Bank…" : validId && reference.isError ? (
                  <a className="text-sky-300 hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">Metadata is temporarily unavailable. View the RCSB entry.</a>
                ) : "Enter the four-character ID of the structure you want to study."}
              </div>
            </div>

            {mode === "optimization" && (
              <fieldset className="space-y-3">
                <legend className={LABEL}>Starting point</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-sm text-white/85">
                    <input type="radio" value="generated" {...form.register("seed_source")} className="accent-emerald-400" />
                    Generated pool
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-sm text-white/85">
                    <input type="radio" value="provided" {...form.register("seed_source")} className="accent-emerald-400" />
                    Use a seed ligand
                  </label>
                </div>
                {preset?.initial_ligand_smiles && (
                  <button type="button" onClick={choosePresetSeed} className="text-sm text-sky-300 hover:underline">
                    Load the {preset.title} example seed
                  </button>
                )}
                {seedSource === "provided" && (
                  <div>
                    <label htmlFor="pharma-seed" className={LABEL}>Seed ligand SMILES</label>
                    <textarea id="pharma-seed" rows={3} {...form.register("initial_ligand_smiles")} required aria-invalid={Boolean(errors.initial_ligand_smiles)} aria-describedby="pharma-seed-help" spellCheck={false} className={`${INPUT} font-mono`} />
                    <p id="pharma-seed-help" className={errors.initial_ligand_smiles ? ERROR : HELP}>{errors.initial_ligand_smiles?.message ?? "Enter or paste the SMILES for your chosen starting structure."}</p>
                  </div>
                )}
              </fieldset>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pharma-iterations" className={LABEL}>Maximum iterations</label>
                <input id="pharma-iterations" type="number" min={1} max={20} step={1} {...form.register("max_iterations", { valueAsNumber: true })} aria-invalid={Boolean(errors.max_iterations)} aria-describedby="pharma-iterations-help" className={INPUT} />
                <p id="pharma-iterations-help" className={errors.max_iterations ? ERROR : HELP}>{errors.max_iterations?.message ?? "1–20 passes. The run may finish earlier."}</p>
              </div>
              <div>
                <label htmlFor="pharma-candidates" className={LABEL}>Candidate pool size</label>
                <input id="pharma-candidates" type="number" min={10} max={500} step={1} {...form.register("candidate_count", { valueAsNumber: true })} aria-invalid={Boolean(errors.candidate_count)} aria-describedby="pharma-candidates-help" className={INPUT} />
                <p id="pharma-candidates-help" className={errors.candidate_count ? ERROR : HELP}>{errors.candidate_count?.message ?? "10–500 proposals when the pipeline generates a pool."}</p>
              </div>
            </div>
          </fieldset>

          {errors.root?.server && <p role="alert" className={ERROR}>{errors.root.server.message}</p>}
          <Button type="submit" disabled={isPending || isSubmitting || (validId && reference.isFetching)} className="w-full bg-emerald-600 text-white hover:bg-emerald-500 sm:w-auto">
            {isPending || isSubmitting ? <><Loader2 className="size-4 animate-spin" /> Submitting…</> : <>Start run <ArrowRight className="size-4" /></>}
          </Button>
        </form>

        <aside className="space-y-2 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-white">Optional presets</h2>
          <button type="button" disabled={isPending || isSubmitting} onClick={() => choosePreset(null)} className="mb-2 text-sm text-sky-300 hover:underline disabled:opacity-50">Clear form and start from scratch</button>
          {PHARMA_TEMPLATES.map((item) => (
            <button key={item.id} type="button" disabled={isPending || isSubmitting} onClick={() => choosePreset(item)} aria-pressed={preset?.id === item.id && !isDirty} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2.5 text-left text-sm text-white/80 hover:bg-white/[0.06] aria-pressed:border-emerald-400/50 aria-pressed:bg-emerald-400/10">
              <span>{item.title}</span>
              <span className="font-mono text-xs text-white/50">{item.target_pdb_id}</span>
            </button>
          ))}
        </aside>
      </div>
    </div>
  );
}
