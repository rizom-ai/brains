import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What an environment's build is doing now; how builds ended is kept apart. */
export type SiteBuildState = "idle" | "debouncing" | "queued" | "building";

export const siteBuildMachine: StateMachine<
  SiteBuildState,
  "request" | "withdraw" | "queue" | "start" | "requeue" | "end"
> = defineStateMachine({
  name: "site build",
  initial: ["idle"],
  states: ["idle", "debouncing", "queued", "building"],
  steps: {
    /** Asked for, and waiting for more changes before it has a job. */
    request: { from: ["idle", "debouncing"], to: "debouncing" },
    withdraw: { from: ["debouncing"], to: "idle" },
    /** Its job exists. One that started before this was recorded goes on. */
    queue: { from: ["idle", "debouncing", "queued"], to: "queued" },
    start: {
      from: ["idle", "debouncing", "queued", "building"],
      to: "building",
    },
    /** The job queue holds its job again, to be retried. */
    requeue: { from: ["queued", "building"], to: "queued" },
    /** Its job ended, or the job queue no longer knows it. */
    end: { from: ["queued", "building"], to: "idle" },
  },
});
