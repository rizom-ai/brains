import {
  spendReserveContract,
  spendSettleContract,
  type SpendFeature,
  type SpendRefusal,
} from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/**
 * What each paid call is quoted at in the brain's budget, in millionths of
 * a dollar, rounded up.
 * Measured 2026-12-10 from real calls with the brain's own prompts and
 * settings, priced at the provider's published rates:
 *
 * - piece: gpt-image-2, 1024x1024, medium quality: 1,756 image output tokens
 *   at $30 per 1M ($0.053, as OpenAI's per-image table lists) plus ~170
 *   prompt tokens.
 * - strip: gpt-image-2, 1536x1024, medium: 1,372 image output tokens
 *   ($0.041) plus ~210 prompt tokens.
 * - redraw: gpt-image-2 image edit, 1024x1024, medium, with the piece as
 *   its picture: 1,024 image input tokens at $8 per 1M, ~205 text tokens
 *   and 1,756 image output tokens: $0.062, measured on 10 calls
 *   2026-12-11.
 *   (https://developers.openai.com/api/docs/guides/image-generation, read
 *   2026-12-10.)
 * - outline: gpt-6-luna, ~1,800 input and ~3,400 output tokens (2,100 of
 *   them reasoning) at $0.10 / $0.125 cache write / $0.50 per 1M: $0.002 a
 *   call, written at most twice; counted with room for a full set list.
 * - tidy: gpt-6-luna, an outline of up to 60,000 characters (~15,000
 *   tokens) read and written back once, at most twice: $0.0015 input and
 *   $0.0075 output a try; counted with room for the second.
 * - answer: gpt-6-luna, ~1,060 input and ~200 output tokens: $0.0002, plus
 *   the search.
 *   (https://developers.openai.com/api/docs/models/gpt-6-luna, as priced in
 *   the AI service's own table.)
 */
export const PAID_CALL_COST_MICRO_USD = {
  piece: 55_000,
  strip: 45_000,
  redraw: 63_000,
  outline: 5_000,
  tidy: 20_000,
  answer: 1_000,
} as const;
export type PaidCall = keyof typeof PAID_CALL_COST_MICRO_USD;

/** What each call is counted under in Studio's Spending. */
/**
 * How long a draw's reservation is held for its queued job to settle: a
 * draw waits behind others in the queue. A lease left unsettled is charged
 * its whole quote once this passes.
 */
export const DRAW_LEASE_MS: number = 30 * 60_000;

export const PAID_CALL_FEATURES: Readonly<Record<PaidCall, SpendFeature>> = {
  piece: { id: "paperstage-draw", label: "Paperstage drawing" },
  strip: { id: "paperstage-draw", label: "Paperstage drawing" },
  redraw: { id: "paperstage-draw", label: "Paperstage drawing" },
  outline: { id: "paperstage-write", label: "Paperstage writing" },
  tidy: { id: "paperstage-write", label: "Paperstage writing" },
  answer: { id: "paperstage-answer", label: "Paperstage answers" },
};

export type PaidReservation =
  | { kind: "reserved"; leaseId: string }
  | { kind: "refused"; reason: SpendRefusal };

/**
 * Paid calls against the brain's one budget for calls made for other
 * people: reserve a call's quote before making it, settle after. The
 * budget belongs to the public-spend plugin; a brain without it has no
 * budget, so every call is refused.
 */
export interface PaidCalls {
  reserve(call: PaidCall): Promise<PaidReservation>;
  /** Charge the measured cost, the whole quote when `unknown`, or 0 for a call never made. */
  settle(leaseId: string, cost: number | "unknown"): Promise<void>;
}

/** Paid calls through the spend contracts on the bus. */
export function busPaidCalls(
  messaging: Pick<ServiceRuntime["messaging"], "request">,
): PaidCalls {
  return {
    reserve: async (call): Promise<PaidReservation> => {
      const reserved = await messaging.request(spendReserveContract, {
        feature: PAID_CALL_FEATURES[call],
        quoteMicroUsd: PAID_CALL_COST_MICRO_USD[call],
        ...((call === "piece" || call === "strip" || call === "redraw") && {
          leaseMs: DRAW_LEASE_MS,
        }),
      });
      if (reserved.status === "answered") return reserved.data;
      return {
        kind: "refused",
        reason: reserved.status === "unavailable" ? "no-budget" : "busy",
      };
    },
    settle: async (leaseId, cost): Promise<void> => {
      // A settle that does not arrive leaves the lease to be charged its
      // quote at its deadline: never more than was reserved.
      await messaging.request(spendSettleContract, { leaseId, cost });
    },
  };
}
