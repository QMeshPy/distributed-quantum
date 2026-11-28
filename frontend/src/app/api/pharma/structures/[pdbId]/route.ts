import { normalizePdbId, parsePdbReference, PDB_ID } from "@/features/pharma/lib/pdb-reference";

export async function GET(_: Request, { params }: { params: Promise<{ pdbId: string }> }) {
  const id = normalizePdbId((await params).pdbId);
  if (!PDB_ID.test(id)) return Response.json({ detail: "Enter a four-character PDB ID." }, { status: 400 });

  try {
    const response = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${id}`, {
      next: { revalidate: 3600 }, signal: AbortSignal.timeout(7000),
    });
    if (response.status === 404) return Response.json({ detail: "Entry not found in the RCSB PDB." }, { status: 404 });
    if (!response.ok) throw new Error(`RCSB HTTP ${response.status}`);
    return Response.json(parsePdbReference(id, await response.json()));
  } catch {
    return Response.json({ detail: "RCSB metadata is temporarily unavailable." }, { status: 502 });
  }
}
