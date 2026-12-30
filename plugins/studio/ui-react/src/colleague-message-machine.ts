import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { Proposal } from "../../src/chat-request";

/** A message to a colleague, from its first word to its arrival. */
export type ColleagueMessage =
  | { kind: "writing" }
  /** As the brain will send it, waiting for a yes. */
  | { kind: "reviewing"; proposal: Proposal }
  | { kind: "sent"; proposal: Proposal }
  /** It may have arrived, though nothing says so. */
  | { kind: "unconfirmed"; proposal: Proposal };

/** What may have been delivered is never offered for sending again. */
export const colleagueMessageMachine: StateMachine<
  ColleagueMessage["kind"],
  "review" | "arrive" | "doubt" | "takeBack"
> = defineStateMachine({
  name: "colleague message",
  initial: ["writing"],
  states: ["writing", "reviewing", "sent", "unconfirmed"],
  steps: {
    review: { from: ["writing"], to: "reviewing" },
    arrive: { from: ["reviewing"], to: "sent" },
    doubt: { from: ["reviewing"], to: "unconfirmed" },
    /** Withdrawn, or refused before anything left. */
    takeBack: { from: ["reviewing"], to: "writing" },
  },
});
