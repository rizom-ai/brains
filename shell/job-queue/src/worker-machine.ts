import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type WorkerState =
  | "stopped"
  | "starting"
  | "running"
  | "unhealthy"
  | "draining"
  | "interrupting";

export type WorkerStep =
  "start" | "abandonStart" | "run" | "sicken" | "drain" | "interrupt" | "stop";

/** The worker process loop. Only a running worker claims jobs. */
export const workerMachine: StateMachine<WorkerState, WorkerStep> =
  defineStateMachine({
    name: "job queue worker",
    initial: ["stopped"],
    states: [
      "stopped",
      "starting",
      "running",
      "unhealthy",
      "draining",
      "interrupting",
    ],
    steps: {
      start: { from: ["stopped"], to: "starting" },
      /** Its session could not be registered. */
      abandonStart: { from: ["starting"], to: "stopped" },
      run: { from: ["starting"], to: "running" },
      /** It lost its session or a job ignored its deadline: no new claims. */
      sicken: { from: ["running"], to: "unhealthy" },
      /** A stop that failed halfway is taken up again. */
      drain: {
        from: ["running", "unhealthy", "draining", "interrupting"],
        to: "draining",
      },
      /** The jobs still running at the drain deadline are cancelled. */
      interrupt: { from: ["draining"], to: "interrupting" },
      stop: { from: ["draining", "interrupting"], to: "stopped" },
    },
  });
