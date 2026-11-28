import { z } from "zod/v4";

export const PDB_ID = /^[1-9][A-Z0-9]{3}$/;

export function normalizePdbId(value: string) {
  return value.trim().toUpperCase();
}

export function pdbEntryUrl(id: string) {
  return `https://www.rcsb.org/structure/${encodeURIComponent(id)}`;
}

const entry = z.object({
  struct: z.object({ title: z.string().optional() }).optional(),
  exptl: z.array(z.object({ method: z.string().optional() })).optional(),
  rcsb_entry_info: z.object({ resolution_combined: z.array(z.number()).optional() }).optional(),
  rcsb_primary_citation: z.object({
    title: z.string().optional(), year: z.number().optional(),
    pdbx_database_id_DOI: z.string().nullish(),
    pdbx_database_id_PubMed: z.number().nullish(),
  }).optional(),
});

export function parsePdbReference(id: string, input: unknown) {
  const data = entry.parse(input);
  const citation = data.rcsb_primary_citation;
  const doi = citation?.pdbx_database_id_DOI;
  const pmid = citation?.pdbx_database_id_PubMed;
  const articleUrl = doi && /^10\.\d{4,9}\/\S+$/i.test(doi)
    ? `https://doi.org/${doi.split("/").map(encodeURIComponent).join("/")}`
    : pmid && Number.isInteger(pmid) && pmid > 0 ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null;
  return {
    id, title: data.struct?.title ?? null,
    methods: data.exptl?.flatMap(({ method }) => method ? [method] : []) ?? [],
    resolution: data.rcsb_entry_info?.resolution_combined?.[0] ?? null,
    citation: citation?.title ? { title: citation.title, year: citation.year ?? null, url: articleUrl } : null,
  };
}

export type PdbReference = ReturnType<typeof parsePdbReference>;
