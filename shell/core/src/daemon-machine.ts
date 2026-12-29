import type { DaemonInfo } from "@brains/plugins";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type DaemonState =
  | Exclude<DaemonInfo["status"], "error">
  | "start-failed"
  /** It may still be running: only another stop ends it for certain. */
  | "stop-failed";

export type DaemonStep =
  "start" | "started" | "startFailed" | "stop" | "stopped" | "stopFailed";

/** A registered daemon. The registry runs its steps one at a time. */
export const daemonMachine: StateMachine<DaemonState, DaemonStep> =
  defineStateMachine({
    name: "daemon",
    initial: ["stopped"],
    states: [
      "stopped",
      "starting",
      "running",
      "stopping",
      "start-failed",
      "stop-failed",
    ],
    steps: {
      start: {
        from: ["stopped", "start-failed", "stop-failed"],
        to: "starting",
      },
      started: { from: ["starting"], to: "running" },
      startFailed: { from: ["starting"], to: "start-failed" },
      stop: {
        from: ["running", "start-failed", "stop-failed"],
        to: "stopping",
      },
      stopped: { from: ["stopping"], to: "stopped" },
      stopFailed: { from: ["stopping"], to: "stop-failed" },
    },
  });

/** The daemon's state: its status, with which of the two failures an error is. */
export function daemonState(info: DaemonInfo): DaemonState {
  if (info.status !== "error") return info.status;
  return info.failedTo === "stop" ? "stop-failed" : "start-failed";
}

/** Take a step, and keep what it leads to as the status the brain reports. */
export function stepDaemon(info: DaemonInfo, step: DaemonStep): void {
  const state = daemonMachine.take(daemonState(info), step);
  if (state === "start-failed" || state === "stop-failed") {
    info.status = "error";
    info.failedTo = state === "stop-failed" ? "stop" : "start";
    return;
  }
  info.status = state;
  delete info.failedTo;
}
