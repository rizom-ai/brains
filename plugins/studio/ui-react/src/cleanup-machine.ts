import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { CleanupCopy, CleanupPage } from "../../src/cleanup-contract";

export interface CleanupChoice {
  ticket: string;
  label: string;
}

/** What a person can be asked to confirm. */
export type CleanupReview =
  | { kind: "copies" | "attempt"; items: CleanupChoice[] }
  | { kind: "replace"; draft: string; copy: CleanupCopy }
  | { kind: "retry"; ticket: string; summary: string; preview: string };

export type CleanupConfirmation =
  | { kind: "closed" }
  /** What a retry would do is looked up before it is asked about. */
  | { kind: "checking"; ticket: string }
  | { kind: "asking"; review: CleanupReview }
  | { kind: "doing"; review: CleanupReview };

/** Nothing is removed, replaced or retried without its question answered. */
export const cleanupConfirmationMachine: StateMachine<
  CleanupConfirmation["kind"],
  "check" | "ask" | "confirm" | "close"
> = defineStateMachine({
  name: "cleanup confirmation",
  initial: ["closed"],
  states: ["closed", "checking", "asking", "doing"],
  steps: {
    check: { from: ["closed"], to: "checking" },
    ask: { from: ["closed", "checking"], to: "asking" },
    confirm: { from: ["asking"], to: "doing" },
    close: { from: ["checking", "asking", "doing"], to: "closed" },
  },
});

export type CleanupListing =
  | { kind: "loading" }
  | { kind: "read"; page: CleanupPage }
  | { kind: "failed" };

export const cleanupListingMachine: StateMachine<
  CleanupListing["kind"],
  "load" | "read" | "extend" | "fail"
> = defineStateMachine({
  name: "cleanup listing",
  initial: ["loading"],
  states: ["loading", "read", "failed"],
  steps: {
    load: { from: ["loading", "read", "failed"], to: "loading" },
    read: { from: ["loading"], to: "read" },
    /** More uses of a listed file, read later. */
    extend: { from: ["read"], to: "read" },
    fail: { from: ["loading"], to: "failed" },
  },
});
