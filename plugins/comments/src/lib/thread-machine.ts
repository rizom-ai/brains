import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { CommentFields } from "../entity/schema";

export type ThreadState = "proposed" | "open" | "resolved" | "removed";

/**
 * A thread of comments: said by a person and open, or proposed by the brain
 * until someone takes it or dismisses it. Two people can do either at once,
 * so each step is written only over the thread it was decided on.
 */
export const threadMachine: StateMachine<
  ThreadState,
  "accept" | "dismiss" | "resolve" | "reopen" | "remove"
> = defineStateMachine({
  name: "comment thread",
  initial: ["proposed", "open"],
  states: ["proposed", "open", "resolved", "removed"],
  steps: {
    accept: { from: ["proposed"], to: "open" },
    dismiss: { from: ["proposed"], to: "removed" },
    resolve: { from: ["open"], to: "resolved" },
    reopen: { from: ["resolved"], to: "open" },
    remove: { from: ["open", "resolved"], to: "removed" },
  },
});

/** Where a stored thread is, from its fields. */
export function threadState(
  fields: Pick<CommentFields, "proposedFrom" | "resolved">,
): Exclude<ThreadState, "removed"> {
  if (fields.proposedFrom !== undefined) return "proposed";
  return fields.resolved ? "resolved" : "open";
}
