"use client";

import { useQuery } from "@tanstack/react-query";
import { API, QUERY_KEYS } from "@/constants";
import { normalizePdbId, PDB_ID, type PdbReference } from "../lib/pdb-reference";

export function usePdbReference(value: string) {
  const id = normalizePdbId(value);
  return useQuery({
    queryKey: QUERY_KEYS.pharma.structure(id),
    enabled: PDB_ID.test(id),
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async ({ signal }): Promise<PdbReference | null> => {
      const response = await fetch(API.PHARMA.STRUCTURE(id), { signal });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("RCSB metadata is temporarily unavailable.");
      return response.json() as Promise<PdbReference>;
    },
  });
}
