import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { EntityDetail } from "./api";
import type { StudioFeedback } from "./studio-status";

export type BriefAddition =
  | { kind: "resting" }
  | { kind: "preparing" }
  /** The brief could not be read, or changed since it was shown here. */
  | { kind: "unavailable"; reason: string }
  | { kind: "reviewing"; base: EntityDetail }
  | { kind: "saving"; base: EntityDetail }
  /** Saved, or perhaps saved: it is not sent a second time from here. */
  | { kind: "sent"; base: EntityDetail; outcome: StudioFeedback };

/** One addition to a project's brief, from the suggestion to the save. */
export const briefAdditionMachine: StateMachine<
  BriefAddition["kind"],
  "prepare" | "refuse" | "review" | "save" | "send" | "close"
> = defineStateMachine({
  name: "brief addition",
  initial: ["resting"],
  states: [
    "resting",
    "preparing",
    "unavailable",
    "reviewing",
    "saving",
    "sent",
  ],
  steps: {
    /** Only reads the brief, so it may be asked for again. */
    prepare: { from: ["resting", "unavailable"], to: "preparing" },
    refuse: { from: ["preparing"], to: "unavailable" },
    review: { from: ["preparing"], to: "reviewing" },
    save: { from: ["reviewing"], to: "saving" },
    send: { from: ["saving"], to: "sent" },
    close: { from: ["reviewing", "sent"], to: "resting" },
  },
});
