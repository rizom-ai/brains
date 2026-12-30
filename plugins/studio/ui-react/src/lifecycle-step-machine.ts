import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { StudioWorkspaceInfo } from "./api";

export type EntryStep = NonNullable<
  StudioWorkspaceInfo["lifecycle"]
>["steps"][number];

/** What a step will do, as its workspace prepared it, until it is confirmed. */
export interface StepConfirmation {
  step: EntryStep;
  summary: string;
  token: string;
}

export type StepProgress =
  | { kind: "resting" }
  | { kind: "taking"; step: EntryStep }
  /** Not taken, and there is no confirmation to come back to. */
  | { kind: "failed"; error: string }
  | ({ kind: "asking" } & StepConfirmation)
  | ({ kind: "confirming" } & StepConfirmation)
  /** A confirmation that failed: it cannot be given again. */
  | ({ kind: "spent"; error: string } & StepConfirmation)
  /** Reading the latest version after a confirmation failed. */
  | ({ kind: "reviewing"; error: string } & StepConfirmation);

/** One step of an entry at a time, from the press to its outcome. */
export const stepProgressMachine: StateMachine<
  StepProgress["kind"],
  "take" | "ask" | "confirm" | "fail" | "spend" | "review" | "rest"
> = defineStateMachine({
  name: "lifecycle step",
  initial: ["resting"],
  states: [
    "resting",
    "taking",
    "failed",
    "asking",
    "confirming",
    "spent",
    "reviewing",
  ],
  steps: {
    take: { from: ["resting", "failed"], to: "taking" },
    /** A confirmed step may need another confirmation. */
    ask: { from: ["taking", "confirming"], to: "asking" },
    confirm: { from: ["asking"], to: "confirming" },
    fail: { from: ["taking"], to: "failed" },
    /** Its confirmation failed, or the latest version could not be read. */
    spend: { from: ["confirming", "reviewing"], to: "spent" },
    review: { from: ["spent"], to: "reviewing" },
    /** Taken, put away, or reviewed. */
    rest: {
      from: ["taking", "asking", "confirming", "spent", "reviewing"],
      to: "resting",
    },
  },
});
