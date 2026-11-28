import { ExternalLink } from "lucide-react";
import { usePdbReference } from "../hooks/use-pdb-reference";
import { normalizePdbId, pdbEntryUrl, PDB_ID } from "../lib/pdb-reference";

export function PharmaReferences({ target }: { target: string }) {
  const id = normalizePdbId(target);
  const { data, isFetching, isError } = usePdbReference(id);
  if (!PDB_ID.test(id)) return null;

  return (
    <section aria-label="Target references" className="space-y-2 rounded-xl border border-white/10 bg-white/[0.025] p-4">
      <h2 className="font-medium text-white">Target references</h2>
      <a className="inline-flex items-center gap-1 text-sm text-sky-300 hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">
        RCSB Protein Data Bank · {id} <ExternalLink className="size-3" aria-hidden />
      </a>
      {data?.title && <p className="text-sm text-white/75">{data.title}</p>}
      {data && (data.methods.length > 0 || data.resolution != null) && <p className="text-xs text-white/60">{[data.methods.join(", "), data.resolution != null ? `${data.resolution.toFixed(2)} Å` : ""].filter(Boolean).join(" · ")}</p>}
      {data?.citation && <p className="text-xs leading-relaxed text-white/65">Primary publication · {data.citation.url ? <a href={data.citation.url} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">{data.citation.title}</a> : data.citation.title}{data.citation.year ? ` (${data.citation.year})` : ""}</p>}
      <p className="text-xs leading-relaxed text-white/55">The deposited coordinates are shown for reference. The simulation uses a generic placement grid.</p>
      {isFetching && !data && <p className="text-xs text-white/55">Looking up the deposited structure…</p>}
      {(isError || data === null) && <p className="text-xs text-white/55">The entry link is available while the metadata lookup is unavailable.</p>}
    </section>
  );
}
