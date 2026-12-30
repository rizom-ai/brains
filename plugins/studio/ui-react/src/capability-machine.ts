import type { CapabilityView } from "@brains/contracts/owner-capability";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** Where one capability's switch stands. */
export type CapabilityStage =
  | { kind: "loading" }
  | { kind: "ready"; view: CapabilityView }
  /** Asked for, and waiting for a yes. */
  | { kind: "confirming"; view: CapabilityView }
  | { kind: "changing"; view: CapabilityView }
  /** The stored policy may differ from the one last read: only a reload tells. */
  | { kind: "unknown"; view?: CapabilityView | undefined; error: string };

export const capabilityMachine: StateMachine<
  CapabilityStage["kind"],
  "load" | "ask" | "cancel" | "change" | "finish" | "fail"
> = defineStateMachine({
  name: "capability",
  initial: ["loading"],
  states: ["loading", "ready", "confirming", "changing", "unknown"],
  steps: {
    load: { from: ["loading"], to: "ready" },
    ask: { from: ["ready"], to: "confirming" },
    cancel: { from: ["confirming"], to: "ready" },
    change: { from: ["confirming"], to: "changing" },
    finish: { from: ["changing"], to: "ready" },
    fail: { from: ["loading", "changing"], to: "unknown" },
  },
});
