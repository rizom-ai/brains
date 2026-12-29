import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type OwnerConnectionState =
  | "empty"
  /** Stored, and read at each use: it has no listener to run. */
  | "saved"
  | "started"
  /** Its listener is not running, though it should be. */
  | "stopped"
  | "paused"
  /** Outside the deployment's policy now. */
  | "blocked";

/** A shared account an Admin manages, and what may be done with it when. */
export const ownerConnectionMachine: StateMachine<
  OwnerConnectionState,
  | "save"
  | "revise"
  | "pause"
  | "resume"
  | "disconnect"
  | "start"
  | "stop"
  | "block"
> = defineStateMachine({
  name: "connection",
  initial: ["empty"],
  states: ["empty", "saved", "started", "stopped", "paused", "blocked"],
  steps: {
    save: { from: ["empty", "saved", "started", "stopped"], to: "saved" },
    /** New settings for a paused connection leave it paused. */
    revise: { from: ["paused"], to: "paused" },
    pause: { from: ["saved", "started", "stopped", "paused"], to: "paused" },
    /** Also how a stopped listener is started by hand. */
    resume: { from: ["saved", "started", "stopped", "paused"], to: "saved" },
    /** An account outside the policy may only be forgotten. */
    disconnect: {
      from: ["saved", "started", "stopped", "paused", "blocked"],
      to: "empty",
    },
    start: { from: ["saved", "stopped"], to: "started" },
    stop: { from: ["saved", "started"], to: "stopped" },
    block: { from: ["saved", "started", "stopped", "paused"], to: "blocked" },
  },
});
