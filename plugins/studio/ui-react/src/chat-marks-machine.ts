import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Sending what a person marked in Chat, one mark at a time. */
export type MarksSending =
  | "resting"
  | "sending"
  /** It failed, and is tried again in a moment. */
  | "waiting"
  /** Chat was left; what is not sent yet stays in the browser. */
  | "stopped";

export const marksSendingMachine: StateMachine<
  MarksSending,
  "send" | "rest" | "wait" | "stop"
> = defineStateMachine({
  name: "chat marks",
  initial: ["resting"],
  states: ["resting", "sending", "waiting", "stopped"],
  steps: {
    send: { from: ["resting", "waiting"], to: "sending" },
    /** Everything was sent, or it is not tried again by itself. */
    rest: { from: ["sending"], to: "resting" },
    wait: { from: ["sending"], to: "waiting" },
    stop: { from: ["resting", "sending", "waiting"], to: "stopped" },
  },
});
