"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, ExternalLink, FlaskConical } from "lucide-react";
import { toast } from "@/shared/lib/toast";
import type { z } from "zod/v4";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Textarea } from "@/components/arc/textarea/textarea";
import { ROUTES } from "@/constants";
import { PageHeader } from "@/shared/components/layout/page-header";
import { Panel } from "@/shared/components/panel/panel";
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
const MODES = [
  { value: "discovery", label: "Discovery", description: "Start with a generated pool" },
  { value: "optimization", label: "Optimization", description: "Choose a starting point" },
];
const STARTING_POINTS = [
  { value: "generated", label: "Generated pool" },
  { value: "provided", label: "Use a seed ligand" },
];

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
    <div>
      <PageHeader icon={FlaskConical} title="Submit a drug-discovery run" description="Enter your own target and settings, or use a preset to start." />

      <div className="mx-auto grid w-full max-w-[1240px] items-start gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel>
        <form noValidate onSubmit={onSubmit} className="space-y-5 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Run configuration</h2>
            <span className="text-xs text-subtle">{preset && !isDirty ? preset.title : "Custom configuration"}</span>
          </div>

          <fieldset disabled={isPending || isSubmitting} className="space-y-5">
            <RadioGroup label="Pipeline mode" name="mode" value={mode} options={MODES}
              onValueChange={(value) => form.setValue("mode", value === "optimization" ? "optimization" : "discovery", { shouldDirty: true })} />

            <div>
              <Input label="Target PDB ID" id="pharma-target" {...form.register("target_pdb_id")} placeholder="1IEP"
                autoCapitalize="characters" spellCheck={false} error={errors.target_pdb_id?.message}
                aria-describedby="pharma-target-help" className="font-mono" />
              <div id="pharma-target-help" className="mt-1.5 text-xs leading-relaxed text-subtle" aria-live="polite">
                {reference.data ? (
                  <a className="inline-flex items-baseline gap-1.5 text-info hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">
                    {reference.data.title ?? `RCSB entry ${id}`} <ExternalLink className="size-3 shrink-0" aria-hidden />
                  </a>
                ) : reference.data === null ? (
                  <p className="text-danger">No matching entry was found in the RCSB PDB.</p>
                ) : validId && reference.isFetching ? "Checking the RCSB Protein Data Bank…" : validId && reference.isError ? (
                  <a className="text-info hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">Metadata is temporarily unavailable. View the RCSB entry.</a>
                ) : "Enter the four-character ID of the structure you want to study."}
              </div>
            </div>

            {mode === "optimization" && (
              <div className="space-y-3">
                <RadioGroup label="Starting point" name="seed_source" value={seedSource} options={STARTING_POINTS}
                  onValueChange={(value) => form.setValue("seed_source", value === "provided" ? "provided" : "generated", { shouldDirty: true })} />
                {preset?.initial_ligand_smiles && (
                  <Button type="button" variant="ghost" size="sm" onClick={choosePresetSeed}>
                    Load the {preset.title} example seed
                  </Button>
                )}
                {seedSource === "provided" && (
                  <Textarea label="Seed ligand SMILES" id="pharma-seed" rows={3} {...form.register("initial_ligand_smiles")}
                    required spellCheck={false} error={errors.initial_ligand_smiles?.message} className="font-mono"
                    description="Enter or paste the SMILES for your chosen starting structure." />
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Maximum iterations" type="number" min={1} max={20} step={1} {...form.register("max_iterations", { valueAsNumber: true })}
                error={errors.max_iterations?.message} description="1–20 passes. The run may finish earlier." />
              <Input label="Candidate pool size" type="number" min={10} max={500} step={1} {...form.register("candidate_count", { valueAsNumber: true })}
                error={errors.candidate_count?.message} description="10–500 proposals when the pipeline generates a pool." />
            </div>
          </fieldset>

          {errors.root?.server && <p role="alert" className="text-sm text-danger">{errors.root.server.message}</p>}
          <Button type="submit" loading={isPending || isSubmitting} disabled={validId && reference.isFetching} className="w-full sm:w-auto">
            {isPending || isSubmitting ? "Submitting…" : <>Start run <ArrowRight className="size-4" aria-hidden /></>}
          </Button>
        </form>
        </Panel>

        <Panel className="space-y-2 p-4 sm:p-5" role="complementary" aria-label="Optional presets">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Optional presets</h2>
            <Button type="button" variant="ghost" size="sm" disabled={isPending || isSubmitting} onClick={() => choosePreset(null)}>Clear form</Button>
          </div>
          {PHARMA_TEMPLATES.map((item) => (
            <Button key={item.id} type="button" variant="secondary" disabled={isPending || isSubmitting} onClick={() => choosePreset(item)}
              aria-pressed={preset?.id === item.id && !isDirty} className="w-full justify-start aria-pressed:ring-2 aria-pressed:ring-accent">
              {item.title} <span className="font-mono text-xs text-subtle">{item.target_pdb_id}</span>
            </Button>
          ))}
        </Panel>
      </div>
    </div>
  );
}
