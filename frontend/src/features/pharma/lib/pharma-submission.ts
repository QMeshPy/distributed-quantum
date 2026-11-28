import { z } from "zod/v4";
import { normalizePdbId, PDB_ID } from "./pdb-reference";

const pharmaFormSchema = z.object({
  mode: z.enum(["optimization", "discovery"]),
  target_pdb_id: z.string().transform(normalizePdbId).pipe(z.string().regex(PDB_ID, "Enter a four-character PDB ID such as 1IEP.")),
  seed_source: z.enum(["generated", "provided"]),
  initial_ligand_smiles: z.string().trim(),
  max_iterations: z.number({ error: "Enter the maximum number of iterations." }).int().min(1).max(20),
  candidate_count: z.number({ error: "Enter a candidate pool size." }).int().min(10).max(500),
}).superRefine(({ mode, seed_source, initial_ligand_smiles }, ctx) => {
  if (mode !== "optimization" || seed_source !== "provided") return;
  const message = !initial_ligand_smiles ? "Enter a seed ligand or choose a generated pool."
    : initial_ligand_smiles.length > 500 ? "Enter at most 500 characters." : null;
  if (message) ctx.addIssue({ code: "custom", path: ["initial_ligand_smiles"], message });
});

export const pharmaSubmission = pharmaFormSchema.transform(({ seed_source, initial_ligand_smiles, ...fields }) => ({
  ...fields,
  initial_ligand_smiles: fields.mode === "optimization" && seed_source === "provided" ? initial_ligand_smiles : undefined,
}));
