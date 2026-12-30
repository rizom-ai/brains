import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Where a visitor's job is, as the page that asked for it has heard. */
export type JobWait =
  "asked" | "waiting" | "running" | "done" | "failed" | "stalled";

/**
 * A drawing, a redraw, an outline or a tidied deck on its way, as the page
 * follows it. Only the server's own word that the job failed, or that it
 * knows no such job, ends it as failed. An answer that says neither, such as
 * a busy server's or none at all, is no step: the page asks again. What ends
 * that is time, and then the page only says that it stopped asking.
 */
export const jobWaitMachine: StateMachine<
  JobWait,
  "queue" | "run" | "finish" | "fail" | "giveUp"
> = defineStateMachine({
  name: "job as its page follows it",
  initial: ["asked"],
  states: ["asked", "waiting", "running", "done", "failed", "stalled"],
  steps: {
    /** A job that runs may be put back in the queue. */
    queue: { from: ["asked", "waiting", "running"], to: "waiting" },
    run: { from: ["asked", "waiting", "running"], to: "running" },
    finish: { from: ["asked", "waiting", "running"], to: "done" },
    fail: { from: ["asked", "waiting", "running"], to: "failed" },
    giveUp: { from: ["asked", "waiting", "running"], to: "stalled" },
  },
});
