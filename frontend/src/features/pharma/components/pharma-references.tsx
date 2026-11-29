import { ExternalLink } from "lucide-react";
import { usePdbReference } from "../hooks/use-pdb-reference";
import { normalizePdbId, pdbEntryUrl, PDB_ID } from "../lib/pdb-reference";

export function PharmaReferences({ target }: { target: string }) {
  const id = normalizePdbId(target);
  const { data, isFetching, isError } = usePdbReference(id);
  if (!PDB_ID.test(id)) return null;

  return (
    <section aria-label="Target references" className="space-y-2 rounded-xl border border-border bg-surface-muted p-4">
      <h2 className="font-medium text-foreground">Target references</h2>
      <a className="inline-flex items-center gap-1 text-sm text-info hover:underline" href={pdbEntryUrl(id)} target="_blank" rel="noreferrer">
        RCSB Protein Data Bank · {id} <ExternalLink className="size-3" aria-hidden />
      </a>
      {data?.title && <p className="text-sm text-foreground">{data.title}</p>}
      {data && (data.methods.length > 0 || data.resolution != null) && <p className="text-xs text-subtle">{[data.methods.join(", "), data.resolution != null ? `${data.resolution.toFixed(2)} Å` : ""].filter(Boolean).join(" · ")}</p>}
      {data?.citation && <p className="text-xs leading-relaxed text-subtle">Primary publication · {data.citation.url ? <a href={data.citation.url} target="_blank" rel="noreferrer" className="text-info hover:underline">{data.citation.title}</a> : data.citation.title}{data.citation.year ? ` (${data.citation.year})` : ""}</p>}
      <p className="text-xs leading-relaxed text-subtle">The deposited coordinates are shown for reference. The simulation uses a generic placement grid.</p>
      {isFetching && !data && <p className="text-xs text-subtle">Looking up the deposited structure…</p>}
      {(isError || data === null) && <p className="text-xs text-subtle">The entry link is available while the metadata lookup is unavailable.</p>}
    </section>
  );
}
