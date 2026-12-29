import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** The panel's conversation. Nothing can be asked in it until it is open. */
export type AskOpening = "opening" | "open" | "failed";

export const askOpeningMachine: StateMachine<
  AskOpening,
  "start" | "land" | "fail"
> = defineStateMachine({
  name: "ask conversation",
  initial: ["opening"],
  states: ["opening", "open", "failed"],
  steps: {
    /** For another entry or page, or tried again. */
    start: { from: ["opening", "open", "failed"], to: "opening" },
    land: { from: ["opening"], to: "open" },
    fail: { from: ["opening"], to: "failed" },
  },
});

/** The selected text on its way to being attached to the question. */
export type SelectionUpload =
  | { kind: "resting" }
  | { kind: "uploading"; text: string }
  /** Only the reader tries it again. */
  | { kind: "failed"; text: string };

export const selectionUploadMachine: StateMachine<
  SelectionUpload["kind"],
  "upload" | "end" | "fail" | "forget"
> = defineStateMachine({
  name: "selection upload",
  initial: ["resting"],
  states: ["resting", "uploading", "failed"],
  steps: {
    /** A newer selection takes the place of one still under way. */
    upload: { from: ["resting", "uploading", "failed"], to: "uploading" },
    end: { from: ["uploading"], to: "resting" },
    fail: { from: ["uploading"], to: "failed" },
    /** Another selection, none, or the reader tries this one again. */
    forget: { from: ["failed"], to: "resting" },
  },
});
