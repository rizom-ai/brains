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
  /** This browser cannot keep a copy of the draft: taking the latest loses it. */
  | { kind: "confirming-loss"; latest: EntityDetail }
  | { kind: "confirming-mine"; latest: EntityDetail }
  /** asked: the question that was answered, on screen until it is done. */
  | { kind: "resolving"; asked: ConfirmingRecovery };

export type ConfirmingRecovery = Extract<
  ConflictRecovery,
  { kind: `confirming-${string}` }
>;

/** Settling a refused save: a question is asked only over a version just read.
 * Keeping the draft is the editor's own save from there on. */
export const conflictRecoveryMachine: StateMachine<
  ConflictRecovery["kind"],
  "load" | "askLatest" | "askMine" | "resolve" | "askLoss" | "rest"
> = defineStateMachine({
  name: "conflict recovery",
  initial: ["resting"],
  states: [
    "resting",
    "loading",
    "confirming-latest",
    "confirming-loss",
    "confirming-mine",
    "resolving",
  ],
  steps: {
    load: { from: ["resting", "loading"], to: "loading" },
    askLatest: { from: ["resting", "loading"], to: "confirming-latest" },
    askMine: { from: ["resting", "loading"], to: "confirming-mine" },
    /** The latest is taken, and the brain drops the saves it refused. */
    resolve: {
      from: ["confirming-latest", "confirming-loss"],
      to: "resolving",
    },
    askLoss: { from: ["resolving"], to: "confirming-loss" },
    /** Read, refused, answered or put away: nothing is asked any more. */
    rest: {
      from: [
        "resting",
        "loading",
        "confirming-latest",
        "confirming-loss",
        "confirming-mine",
        "resolving",
      ],
      to: "resting",
    },
  },
});
