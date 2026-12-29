import type { ConnectionChange } from "@brains/contracts/owner-connection";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type ConnectionAction = Exclude<
  ConnectionChange["action"],
  "test" | "save"
>;

/** The account a test found, and what saving the form would keep. */
export interface ConnectionReview {
  identity: string;
  summary: string[];
}

export type ConnectionWork =
  | { kind: "editing"; error: string }
  | { kind: "testing" }
  | { kind: "reviewed"; review: ConnectionReview }
  | { kind: "confirming"; action: ConnectionAction; error: string }
  /** What was reviewed or confirmed stays on screen until it is done. */
  | {
      kind: "changing";
      review?: ConnectionReview | undefined;
      action?: ConnectionAction | undefined;
    }
  /** The stored settings may differ from these: only a reload tells. */
  | { kind: "blocked"; error: string; review?: ConnectionReview | undefined };

export const connectionMachine: StateMachine<
  ConnectionWork["kind"],
  | "edit"
  | "test"
  | "review"
  | "ask"
  | "cancel"
  | "change"
  | "refuse"
  | "block"
  | "finish"
> = defineStateMachine({
  name: "connection settings",
  initial: ["editing"],
  states: [
    "editing",
    "testing",
    "reviewed",
    "confirming",
    "changing",
    "blocked",
  ],
  steps: {
    /** A review holds for the settings it was made of, and no others. */
    edit: { from: ["editing", "reviewed"], to: "editing" },
    test: { from: ["editing", "reviewed"], to: "testing" },
    review: { from: ["testing"], to: "reviewed" },
    ask: { from: ["editing"], to: "confirming" },
    cancel: { from: ["confirming"], to: "editing" },
    change: { from: ["editing", "reviewed", "confirming"], to: "changing" },
    /** Nothing was stored, and the answer says what to correct. */
    refuse: { from: ["testing", "changing"], to: "editing" },
    block: { from: ["testing", "changing", "blocked"], to: "blocked" },
    finish: { from: ["changing"], to: "editing" },
  },
});
