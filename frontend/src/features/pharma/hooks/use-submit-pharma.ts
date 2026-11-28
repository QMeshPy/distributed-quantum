"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS, API } from "@/constants";
import type { PharmaSubmitPayload, PharmaSubmitResponse } from "../types";

export function useSubmitPharma() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: PharmaSubmitPayload): Promise<PharmaSubmitResponse> => {
      const res = await fetch(API.PHARMA.SUBMIT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const detail: unknown = body?.detail;
        if (typeof detail === "string") throw new Error(detail);
        if (Array.isArray(detail)) {
          const messages = detail.flatMap((item) => typeof item?.msg === "string" ? [item.msg] : []);
          if (messages.length) throw new Error(messages.join(". "));
        }
        throw new Error(`Could not submit the run (HTTP ${res.status}).`);
      }
      return res.json() as Promise<PharmaSubmitResponse>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.pharma.list() });
    },
  });
}
