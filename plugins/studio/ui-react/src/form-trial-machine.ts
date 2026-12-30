import type { FormTrialResponse } from "@brains/contracts";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the brain made of the answers chosen so far. */
export type FormTrial =
  | { kind: "idle" }
  | { kind: "scoring" }
  | { kind: "done"; trial: FormTrialResponse }
  | { kind: "failed"; message: string };

export const formTrialMachine: StateMachine<
  FormTrial["kind"],
  "score" | "finish" | "fail" | "clear"
> = defineStateMachine({
  name: "form trial",
  initial: ["idle"],
  states: ["idle", "scoring", "done", "failed"],
  steps: {
    /** Not from done: the last result stays until the next one comes. */
    score: { from: ["idle", "failed"], to: "scoring" },
    finish: { from: ["scoring", "done"], to: "done" },
    fail: { from: ["scoring", "done"], to: "failed" },
    /** No answers are chosen. */
    clear: { from: ["scoring", "done", "failed"], to: "idle" },
  },
});
