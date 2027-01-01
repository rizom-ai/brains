import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { EntityDetail } from "./api";

/** What the latest version is read for: to compare, or to be asked about. */
export type RecoveryWay = "compare" | "latest" | "mine";

export type ConflictRecovery =
  /** latest: as last read; null when it was not, or could not be. */
  | {
      kind: "resting";
      latest: EntityDetail | null;
      error: string | null;
      /** What was asked about changed before the answer: look again. */
      changed?: true;
    }
  | { kind: "loading"; way: RecoveryWay }
  | { kind: "confirming-latest"; latest: EntityDetail }
  | { kind: "confirming-mine"; latest: EntityDetail }
  /** What saving the kept version does to a public entry, asked before it. */
  | { kind: "confirming-kept-here"; latest: EntityDetail; message: string }
  /** asked: the question that was answered, on screen until it is done. */
  | { kind: "resolving"; asked: ConfirmingRecovery };

export type ConfirmingRecovery = Extract<
  ConflictRecovery,
  { kind: `confirming-${string}` }
>;

/** Settling a refused save: a question is asked only over a version just read. */
export const conflictRecoveryMachine: StateMachine<
  ConflictRecovery["kind"],
  "load" | "askLatest" | "askMine" | "resolve" | "askKeptHere" | "rest"
> = defineStateMachine({
  name: "conflict recovery",
  initial: ["resting"],
  states: [
    "resting",
    "loading",
    "confirming-latest",
    "confirming-mine",
    "confirming-kept-here",
    "resolving",
  ],
  steps: {
    load: { from: ["resting", "loading"], to: "loading" },
    askLatest: { from: ["resting", "loading"], to: "confirming-latest" },
    askMine: { from: ["resting", "loading"], to: "confirming-mine" },
    resolve: {
      from: ["confirming-latest", "confirming-mine", "confirming-kept-here"],
      to: "resolving",
    },
    /** Keeping the draft would take a public entry off the site. */
    askKeptHere: { from: ["resolving"], to: "confirming-kept-here" },
    /** Read, refused, answered or put away: nothing is asked any more. */
    rest: {
      from: [
        "resting",
        "loading",
        "confirming-latest",
        "confirming-mine",
        "confirming-kept-here",
        "resolving",
      ],
      to: "resting",
    },
  },
});
