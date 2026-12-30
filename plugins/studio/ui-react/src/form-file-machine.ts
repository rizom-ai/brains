import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { FormChange, NotPlaced } from "./form-sheets";

/** A file brought in for a table of the form, until it is applied or put away. */
export type FormFile =
  | { kind: "none" }
  /** The brain reads the owner's own file. */
  | { kind: "reading"; file: string }
  | { kind: "failed"; file: string; error: string }
  | { kind: "refused"; file: string; refusals: string[] }
  | {
      kind: "changes";
      file: string;
      /** Read by the brain from the owner's own file, not a sheet. */
      read: boolean;
      changes: FormChange[];
      notPlaced: NotPlaced[];
      /** The changes left out, by their place. */
      dropped: ReadonlySet<number>;
    };

const resting = ["none", "failed", "refused", "changes"] as const;

/** One file at a time: while the brain reads one, no other is brought in. */
export const formFileMachine: StateMachine<
  FormFile["kind"],
  "read" | "propose" | "answer" | "choose" | "refuse" | "fail" | "close"
> = defineStateMachine({
  name: "form file",
  initial: ["none"],
  states: ["none", "reading", "failed", "refused", "changes"],
  steps: {
    read: { from: resting, to: "reading" },
    /** From a filled-in sheet, which needs no reading by the brain. */
    propose: { from: resting, to: "changes" },
    answer: { from: ["reading"], to: "changes" },
    /** One change is left out, or taken in again. */
    choose: { from: ["changes"], to: "changes" },
    refuse: { from: resting, to: "refused" },
    fail: { from: [...resting, "reading"], to: "failed" },
    close: { from: ["failed", "refused", "changes"], to: "none" },
  },
});
