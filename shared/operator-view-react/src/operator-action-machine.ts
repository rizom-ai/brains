import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { PresentedActionResult } from "./operator-view-host";

/** How an action last ended, read beside it until it runs again. */
export interface ActionOutcome {
  readonly failed: boolean;
  readonly message: string;
  readonly result: PresentedActionResult | null;
}

export interface AskedAction {
  readonly summary: string;
  readonly invocation: RuntimeOperatorActionControl;
}

export type OperatorActionState =
  | { readonly kind: "resting"; readonly last: ActionOutcome | null }
  /** The question to ask is being made; an earlier result stays readable. */
  | { readonly kind: "preparing"; readonly last: ActionOutcome | null }
  | {
      readonly kind: "asking";
      readonly asked: AskedAction;
      readonly last: ActionOutcome | null;
    }
  /** asked: the question that was answered, on screen until it is done. */
  | { readonly kind: "running"; readonly asked: AskedAction | null };

/** One control's action: nothing that asks for a yes runs without one. */
export const operatorActionMachine: StateMachine<
  OperatorActionState["kind"],
  "prepare" | "ask" | "run" | "settle" | "clear"
> = defineStateMachine({
  name: "operator action",
  initial: ["resting"],
  states: ["resting", "preparing", "asking", "running"],
  steps: {
    prepare: { from: ["resting"], to: "preparing" },
    ask: { from: ["resting", "preparing"], to: "asking" },
    run: { from: ["resting", "asking"], to: "running" },
    settle: { from: ["preparing", "asking", "running"], to: "resting" },
    clear: { from: ["resting"], to: "resting" },
  },
});
