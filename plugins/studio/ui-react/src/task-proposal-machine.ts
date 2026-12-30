import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** A proposed task: read, looked over, then added at most once. */
export type TaskProposalState =
  | { kind: "closed" }
  | { kind: "open" }
  | { kind: "added" }
  /** The board may already have it, so it is not offered again. */
  | { kind: "unconfirmed" };

export const taskProposalMachine: StateMachine<
  TaskProposalState["kind"],
  "open" | "close" | "add" | "doubt"
> = defineStateMachine({
  name: "task proposal",
  initial: ["closed"],
  states: ["closed", "open", "added", "unconfirmed"],
  steps: {
    open: { from: ["closed"], to: "open" },
    close: { from: ["open"], to: "closed" },
    add: { from: ["open"], to: "added" },
    doubt: { from: ["open"], to: "unconfirmed" },
  },
});
