import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Listening for one spoken message. */
export type DictationState =
  | { kind: "resting" }
  | { kind: "listening" }
  | { kind: "failed"; notice: string };

export const dictationMachine: StateMachine<
  DictationState["kind"],
  "start" | "end" | "fail" | "close"
> = defineStateMachine({
  name: "dictation",
  initial: ["resting"],
  states: ["resting", "listening", "failed"],
  steps: {
    start: { from: ["resting", "failed"], to: "listening" },
    /** They finished speaking, or canceled it. */
    end: { from: ["listening"], to: "resting" },
    fail: { from: ["listening"], to: "failed" },
    close: { from: ["resting", "listening", "failed"], to: "resting" },
  },
});
