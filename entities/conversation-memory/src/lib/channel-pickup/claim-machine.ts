import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { MemorySource } from "../../schemas/conversation-memory";

/**
 * How a decision or insight the pickup wrote stands. One edited since, or
 * that the pickup has no record of writing, is a person's: the pickup then
 * leaves it as it is.
 */
export type ClaimState = MemorySource["status"] | "removed" | "personal";

export const claimMachine: StateMachine<
  ClaimState,
  "supersede" | "restore" | "takeBack" | "edit"
> = defineStateMachine({
  name: "picked up claim",
  initial: ["active"],
  states: ["active", "superseded", "removed", "personal"],
  steps: {
    supersede: { from: ["active"], to: "superseded" },
    /** What superseded it was taken back. */
    restore: { from: ["superseded"], to: "active" },
    takeBack: { from: ["active", "superseded"], to: "removed" },
    edit: { from: ["active", "superseded"], to: "personal" },
  },
});

/** The state of a claim as stored; `written` is the hash the pickup recorded. */
export function claimState(
  claim: { contentHash: string; metadata: Pick<MemorySource, "status"> } | null,
  written: string | undefined,
): ClaimState {
  if (!claim) return "removed";
  return claim.contentHash === written ? claim.metadata.status : "personal";
}
