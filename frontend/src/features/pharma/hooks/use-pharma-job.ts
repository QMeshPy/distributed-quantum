"use client";
import { useQuery } from "@tanstack/react-query";
import { QUERY_KEYS, API } from "@/constants";
import type { PharmaJob } from "../types";

export function usePharmaJob(jobId: string) {
  return useQuery<PharmaJob>({
    queryKey: QUERY_KEYS.pharma.job(jobId),
    queryFn: async ({ signal }) => {
      const res = await fetch(API.PHARMA.JOB(jobId), { signal, cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 404 ? "Run not found." : `Could not refresh the run (HTTP ${res.status}).`);
      return res.json() as Promise<PharmaJob>;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "queued" || status === "running") return 3_000;
      return false;
    },
    enabled: !!jobId,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
