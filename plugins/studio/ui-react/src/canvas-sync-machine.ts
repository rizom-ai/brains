import type { ChatCanvasState } from "@brains/contracts/chat";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type CanvasSync =
  /** Kept in this tab only, or not compared with the synced copy yet. */
  | { status: "local" }
  | { status: "pending" }
  | { status: "synced" }
  /** More text than is synced; it stays here until it is shortened. */
  | { status: "too-large" }
  | { status: "failed"; notice: string }
  /** Both copies wait for a choice; edits are still kept here meanwhile.
   * notice: why the other one, when chosen, could not be opened. */
  | { status: "conflict"; conflict: ChatCanvasState; notice?: string };

const settling = ["local", "pending", "synced", "failed", "too-large"] as const;

export const canvasSyncMachine: StateMachine<
  CanvasSync["status"],
  | "keep"
  | "edit"
  | "outgrow"
  | "settle"
  | "clash"
  | "fail"
  | "deny"
  | "keepMine"
  | "keepMineLarge"
  | "takeTheirs"
  | "closeLocal"
> = defineStateMachine({
  name: "chat canvas",
  initial: ["local"],
  states: ["local", "pending", "synced", "conflict", "failed", "too-large"],
  steps: {
    /** An edit where there is no conversation to sync with. */
    keep: { from: ["local"], to: "local" },
    edit: { from: settling, to: "pending" },
    outgrow: { from: settling, to: "too-large" },
    settle: { from: settling, to: "synced" },
    clash: { from: settling, to: "conflict" },
    /** Not for text that is too large: trying again would not help it. */
    fail: { from: ["local", "pending", "synced", "failed"], to: "failed" },
    /** Access was lost: nothing is kept here either. */
    deny: { from: [...settling, "conflict"], to: "failed" },
    keepMine: { from: ["conflict"], to: "pending" },
    keepMineLarge: { from: ["conflict"], to: "too-large" },
    takeTheirs: { from: ["conflict"], to: "synced" },
    /** It never reached the synced copy, so there is nothing to clear there. */
    closeLocal: { from: settling, to: "local" },
  },
});
