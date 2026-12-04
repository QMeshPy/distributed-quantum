"use client";

import { useMutation } from "@tanstack/react-query";
import { API, UI } from "@/constants";
import { readApiError } from "@/shared/lib/api-error";
import type { ArbitrumReplayRequest } from "../schemas/arbitrum-replay.schema";

type ReplayWindow = {
  first_block: number;
  last_block: number;
  swap_count: number;
  input_sha256: string;
};

type ReplayPolicy = {
  selection: number[];
  training_coverage: number;
  holdout_coverage: number;
  estimated_fee_usdc: number;
  net_vs_hold_usdc: number;
};

export type ArbitrumReplay = {
  market: { pool_id: string; training: ReplayWindow; holdout: ReplayWindow };
  ranges: [number, number][];
  fixed: ReplayPolicy;
  exact: ReplayPolicy;
  quantum: ReplayPolicy & {
    qubits: number;
    parameter_evaluations: number;
    dispatch: {
      mode: keyof typeof UI.ARBITRUM_REPLAY.DISPATCH;
      peer_ids: string[];
    };
  };
  execution_risk: {
    estimation_ran: boolean;
    estimated_fraction: number;
    exact_weighted_fraction: number;
    confidence_interval: [number, number];
    confidence_level: number;
    shortfall_threshold_bps: number;
  };
};

export function useArbitrumReplay() {
  return useMutation({
    mutationFn: async (input: ArbitrumReplayRequest): Promise<ArbitrumReplay> => {
      const response = await fetch(API.FINANCE.ARBITRUM_REPLAY, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        throw new Error(await readApiError(response, UI.ARBITRUM_REPLAY.FAILED));
      }
      return response.json();
    },
  });
}
