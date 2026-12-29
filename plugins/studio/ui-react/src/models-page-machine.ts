import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the models page is doing with the settings it shows. */
export type ModelsWork =
  | { kind: "ready"; notice: string }
  | { kind: "busy"; notice: string }
  /** Asked for, and followed until the Brain runs what was saved. */
  | { kind: "restarting" }
  /** Only a reload tells what is saved, or whether the Brain came back. */
  | { kind: "failed"; error: string };

export const modelsPageMachine: StateMachine<
  ModelsWork["kind"],
  "tell" | "start" | "finish" | "restart" | "apply" | "fail"
> = defineStateMachine({
  name: "models page",
  initial: ["ready"],
  states: ["ready", "busy", "restarting", "failed"],
  steps: {
    tell: { from: ["ready"], to: "ready" },
    start: { from: ["ready"], to: "busy" },
    finish: { from: ["busy"], to: "ready" },
    restart: { from: ["busy"], to: "restarting" },
    /** It is back, and nothing saved waits any more. */
    apply: { from: ["restarting"], to: "ready" },
    fail: { from: ["ready", "busy", "restarting"], to: "failed" },
  },
});
