import { z } from "zod/v4";
import { normalizePdbId } from "./pdb-reference";

const REFERENCES: Record<string, { name: string; target: string; ligandUrl: string; publicationUrl: string }> = {
  "1IEP": {
    name: "Imatinib",
    target: "Human c-Abl kinase",
    ligandUrl: "https://www.rcsb.org/ligand/STI",
    publicationUrl: "https://pubmed.ncbi.nlm.nih.gov/12154025/",
  },
};

export function benchmarkReference(pdbId: string) {
  return REFERENCES[normalizePdbId(pdbId)];
}

export const benchmarkMeasurements = z.object({
  endpoint: z.enum(["IC50", "Ki", "Kd"]),
  unit: z.enum(["nM", "µM"]),
  assay: z.string().trim().min(1, "Enter the assay report ID or DOI.").max(300),
  candidateValue: z.number().positive("Enter a positive candidate value."),
  referenceValue: z.number().positive("Enter a positive reference value."),
  matched: z.literal(true, { error: "Confirm that the measurements came from matched conditions." }),
}).transform(({ assay, endpoint, unit, candidateValue, referenceValue }) => ({
  assay, endpoint, unit, candidateValue, referenceValue,
  direction: candidateValue === referenceValue ? "equal" : candidateValue < referenceValue ? "lower" : "higher",
  referenceToCandidateRatio: referenceValue / candidateValue,
} as const));
