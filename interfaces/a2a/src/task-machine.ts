import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** The A2A task states this brain puts a task in. */
export type HeldTaskState =
  "submitted" | "working" | "completed" | "failed" | "canceled";

export type TaskStep = "start" | "complete" | "fail" | "cancel";

/**
 * A task from the message it answers to its end. Completed, failed and
 * canceled are ends: an answer that comes after one is dropped.
 */
export const taskMachine: StateMachine<HeldTaskState, TaskStep> =
  defineStateMachine({
    name: "A2A task",
    initial: ["submitted"],
    states: ["submitted", "working", "completed", "failed", "canceled"],
    steps: {
      start: { from: ["submitted"], to: "working" },
      complete: { from: ["working"], to: "completed" },
      fail: { from: ["submitted", "working"], to: "failed" },
      cancel: { from: ["submitted", "working"], to: "canceled" },
    },
  });

/** Whether a task has come to its end. */
export function hasEnded(state: HeldTaskState): boolean {
  return !taskMachine.can(state, "cancel");
}
