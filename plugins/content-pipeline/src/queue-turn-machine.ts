import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * Where a queued entry is with its turn. It keeps its place in the queue
 * through all of them and leaves only when its entity stops being queued,
 * so an entry stored as queued always has one.
 */
export type QueueTurn =
  | { readonly state: "waiting" }
  /** `id` tells this turn from the turn of an entry queued anew. */
  | { readonly state: "publishing"; readonly id: symbol }
  /** It failed, but its entity could not be marked so: it is not sent again. */
  | { readonly state: "failed"; readonly error: string };

export const queueTurnMachine: StateMachine<
  QueueTurn["state"],
  "take" | "giveBack" | "fail"
> = defineStateMachine({
  name: "queue turn",
  initial: ["waiting"],
  states: ["waiting", "publishing", "failed"],
  steps: {
    take: { from: ["waiting"], to: "publishing" },
    /** Another publish of the entry is under way: it waits for its outcome. */
    giveBack: { from: ["publishing"], to: "waiting" },
    fail: { from: ["waiting", "publishing", "failed"], to: "failed" },
  },
});
