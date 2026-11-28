import { z } from "zod/v4";
import { normalizePdbId, PDB_ID } from "./pdb-reference";

export const pharmaFormSchema = z.object({
  mode: z.enum(["optimization", "discovery"]),
  target_pdb_id: z.string().transform(normalizePdbId).pipe(z.string().regex(PDB_ID, "Enter a four-character PDB ID such as 1IEP.")),
  initial_ligand_smiles: z.string().trim(),
  max_iterations: z.number({ error: "Enter the maximum number of iterations." }).int().min(1).max(20),
  candidate_count: z.number({ error: "Enter a candidate pool size." }).int().min(10).max(500),
}).refine(({ mode, initial_ligand_smiles }) => mode !== "optimization" || initial_ligand_smiles.length <= 500, {
  path: ["initial_ligand_smiles"],
  message: "Enter at most 500 characters.",
});

export const pharmaSubmission = pharmaFormSchema.transform(({ initial_ligand_smiles, ...fields }) => ({
  ...fields,
  initial_ligand_smiles: fields.mode === "optimization" && initial_ligand_smiles ? initial_ligand_smiles : undefined,
}));
