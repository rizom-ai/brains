import type { GuestTurnSettlement } from "@brains/contracts/chat";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { GuestAdmissionReceipt } from "./guest-admission-state";

type GuestUsageState =
  "pending" | "unresolved" | "completed" | "refused" | "failed";

/**
 * What the admission ledger holds for one question. A question that settles
 * is final: the first outcome stands, whatever arrives after it.
 */
export const guestReceiptMachine: StateMachine<
  GuestAdmissionReceipt["state"],
  "complete" | "fail" | "interrupt"
> = defineStateMachine({
  name: "guest question",
  initial: ["active"],
  states: ["active", "completed", "failed", "interrupted"],
  steps: {
    complete: { from: ["active"], to: "completed" },
    fail: { from: ["active"], to: "failed" },
    /** The visitor left, or the process running it did. */
    interrupt: { from: ["active"], to: "interrupted" },
  },
});

/**
 * The same question in the owner's usage record. A place is taken before the
 * admission ledger is asked, and a question without a known outcome stays
 * unresolved.
 */
export const guestUsageMachine: StateMachine<
  GuestUsageState,
  "admit" | "complete" | "refuse" | "fail"
> = defineStateMachine({
  name: "guest usage record",
  initial: ["pending"],
  states: ["pending", "unresolved", "completed", "refused", "failed"],
  steps: {
    admit: { from: ["pending"], to: "unresolved" },
    complete: { from: ["unresolved"], to: "completed" },
    /** Screened out, and answered with the refusal instead. */
    refuse: { from: ["unresolved"], to: "refused" },
    fail: { from: ["unresolved"], to: "failed" },
  },
});

/** The settlement of a question that stopped before its model call. */
export const NOTHING_RAN: GuestTurnSettlement = {
  usage: {
    modelCalls: 0,
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningTokens: 0,
    embeddingTokens: 0,
  },
  cost: { state: "known", microUsd: 0, pricing: "none" },
};
