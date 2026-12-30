import type { ConnectionChange } from "@brains/contracts/owner-connection";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type ConnectionAction = Exclude<ConnectionChange["action"], "save">;

export type ConnectionWork =
  | { kind: "editing"; error: string }
  | { kind: "confirming"; action: ConnectionAction; error: string }
  /** What was confirmed stays on screen until it is done. */
  | { kind: "changing"; action?: ConnectionAction | undefined }
  /** The stored settings may differ from these: only a reload tells. */
  | { kind: "blocked"; error: string };

export const connectionMachine: StateMachine<
  ConnectionWork["kind"],
  "edit" | "ask" | "cancel" | "change" | "refuse" | "block" | "finish"
> = defineStateMachine({
  name: "connection settings",
  initial: ["editing"],
  states: ["editing", "confirming", "changing", "blocked"],
  steps: {
    edit: { from: ["editing"], to: "editing" },
    ask: { from: ["editing"], to: "confirming" },
    cancel: { from: ["confirming"], to: "editing" },
    change: { from: ["editing", "confirming"], to: "changing" },
    /** Nothing was stored, and the answer says what to correct. */
    refuse: { from: ["changing"], to: "editing" },
    block: { from: ["changing", "blocked"], to: "blocked" },
    finish: { from: ["changing"], to: "editing" },
  },
});
