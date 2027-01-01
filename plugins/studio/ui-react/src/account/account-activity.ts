import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export interface AccountConfirmation {
  title: string;
  message: string;
  confirmLabel: string;
  action: () => void;
}

/** What the page's one status line says. */
interface StatusLine {
  message: string;
  failed: boolean;
}

export type AccountActivity =
  /** status: how the last change ended; empty before the first. */
  | { kind: "resting"; status: StatusLine }
  | {
      kind: "confirming";
      status: StatusLine;
      confirmation: AccountConfirmation;
    }
  | { kind: "changing"; status: StatusLine };

/** The Account page makes one change at a time. */
export const accountActivityMachine: StateMachine<
  AccountActivity["kind"],
  "ask" | "cancel" | "start" | "end" | "report"
> = defineStateMachine({
  name: "account activity",
  initial: ["resting"],
  states: ["resting", "confirming", "changing"],
  steps: {
    ask: { from: ["resting"], to: "confirming" },
    cancel: { from: ["confirming"], to: "resting" },
    start: { from: ["resting", "confirming"], to: "changing" },
    end: { from: ["changing"], to: "resting" },
    /** The account itself could not be read, or is read once more. */
    report: { from: ["resting"], to: "resting" },
  },
});
