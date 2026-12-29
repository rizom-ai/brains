import type { ChatContinuity } from "@brains/contracts/chat";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

type Draft = ChatContinuity["draft"];

/** What this tab knows of the draft kept for the conversation. */
export type DraftSync =
  | { kind: "unread" }
  /** base: as it was last read or written. */
  | { kind: "known"; base: Draft }
  /** A write may have arrived, though its answer did not. */
  | { kind: "uncertain"; base: Draft }
  /** Another device wrote it too; nothing is sent until one is chosen. */
  | { kind: "conflict"; remote: Draft };

export const draftSyncMachine: StateMachine<
  DraftSync["kind"],
  "learn" | "write" | "clash" | "choose"
> = defineStateMachine({
  name: "chat draft sync",
  initial: ["unread"],
  states: ["unread", "known", "uncertain", "conflict"],
  steps: {
    learn: { from: ["unread", "known", "uncertain"], to: "known" },
    write: { from: ["known", "uncertain"], to: "uncertain" },
    clash: { from: ["unread", "known", "uncertain"], to: "conflict" },
    choose: { from: ["conflict"], to: "known" },
  },
});

/** One request at a time; what changed meanwhile goes with the next. */
export type DraftRequest = "resting" | "running" | "running-again";

export const draftRequestMachine: StateMachine<
  DraftRequest,
  "start" | "queue" | "drop" | "end"
> = defineStateMachine({
  name: "chat draft request",
  initial: ["resting"],
  states: ["resting", "running", "running-again"],
  steps: {
    start: { from: ["resting"], to: "running" },
    queue: { from: ["running", "running-again"], to: "running-again" },
    /** The page was left and nothing here is newer: nothing goes after it. */
    drop: { from: ["running", "running-again"], to: "running" },
    end: { from: ["running", "running-again"], to: "resting" },
  },
});
