import { CONFIG, UI } from "@/constants";
import { z } from "zod";

const block = z.number().int().nonnegative();

export const arbitrumReplayDefaults = CONFIG.ARBITRUM_REPLAY.DEFAULTS;

export const arbitrumReplaySchema = z
  .object({
    first_block: block,
    training_end_block: block,
    last_block: block,
    capital_usdc: z.number().min(1).max(1_000_000),
    gas_usdc: z.number().nonnegative().max(1_000_000),
    shortfall_bps: z.number().min(1).max(10_000),
  })
  .refine(({ first_block, training_end_block }) => first_block <= training_end_block, {
    path: ["training_end_block"],
    message: UI.ARBITRUM_REPLAY.INVALID_TRAINING_ORDER,
  })
  .refine(({ training_end_block, last_block }) => training_end_block < last_block, {
    path: ["last_block"],
    message: UI.ARBITRUM_REPLAY.INVALID_HOLDOUT_ORDER,
  })
  .refine(({ first_block, training_end_block }) =>
    training_end_block - first_block + 1 <= CONFIG.ARBITRUM_REPLAY.MAX_BLOCK_SPAN, {
    path: ["training_end_block"],
    message: UI.ARBITRUM_REPLAY.INVALID_WINDOW_SIZE,
  })
  .refine(({ training_end_block, last_block }) =>
    last_block - training_end_block <= CONFIG.ARBITRUM_REPLAY.MAX_BLOCK_SPAN, {
    path: ["last_block"],
    message: UI.ARBITRUM_REPLAY.INVALID_WINDOW_SIZE,
  })
  .refine(({ gas_usdc, capital_usdc }) => gas_usdc <= capital_usdc, {
    path: ["gas_usdc"],
    message: UI.ARBITRUM_REPLAY.INVALID_GAS,
  });

export type ArbitrumReplayRequest = z.infer<typeof arbitrumReplaySchema>;
