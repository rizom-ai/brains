import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type StartupContentState =
  "awaiting-import" | "settling" | "settled" | "failed" | "released";

export type StartupContentStep = "import" | "settle" | "fail" | "release";

/** The content a start waits for before it creates defaults and prepares chat. */
export const startupContentMachine: StateMachine<
  StartupContentState,
  StartupContentStep
> = defineStateMachine({
  name: "startup content",
  initial: ["awaiting-import"],
  states: ["awaiting-import", "settling", "settled", "failed", "released"],
  steps: {
    import: { from: ["awaiting-import"], to: "settling" },
    settle: { from: ["settling"], to: "settled" },
    fail: { from: ["awaiting-import", "settling"], to: "failed" },
    /** The shell closes, and nothing more starts on the content. */
    release: {
      from: ["awaiting-import", "settling", "settled", "failed"],
      to: "released",
    },
  },
});
