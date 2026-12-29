import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type BatchManagerState = "idle" | "running" | "stopping" | "stopped";

/** The batch manager: whether it admits batches and sweeps old ones. */
export const batchManagerMachine: StateMachine<
  BatchManagerState,
  "start" | "close" | "stop"
> = defineStateMachine({
  name: "batch manager",
  /** Before its first start it admits batches without sweeping. */
  initial: ["idle"],
  states: ["idle", "running", "stopping", "stopped"],
  steps: {
    start: { from: ["idle", "stopped"], to: "running" },
    /** A stop closes admission at once, before what runs has drained. */
    close: {
      from: ["idle", "running", "stopping", "stopped"],
      to: "stopping",
    },
    stop: { from: ["stopping"], to: "stopped" },
  },
});
