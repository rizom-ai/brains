import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type ShellState =
  "constructed" | "booting" | "running" | "closing" | "closed" | "failed";

export type ShellStep = "boot" | "run" | "fail" | "close" | "finishClosing";

/** A shell's one life: it boots once, and closes from wherever it got to. */
export const shellMachine: StateMachine<ShellState, ShellStep> =
  defineStateMachine({
    name: "shell",
    initial: ["constructed"],
    states: [
      "constructed",
      "booting",
      "running",
      "closing",
      "closed",
      "failed",
    ],
    steps: {
      boot: { from: ["constructed"], to: "booting" },
      run: { from: ["booting"], to: "running" },
      /** Announcing that it runs is still part of its boot. */
      fail: { from: ["booting", "running"], to: "failed" },
      close: {
        from: ["constructed", "booting", "running", "failed"],
        to: "closing",
      },
      finishClosing: { from: ["closing"], to: "closed" },
    },
  });
