import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { GuestBoxState } from "./guest-box-types";

/** The states a box rests in: no question of this tab is on its way. */
const RESTING = [
  "ready",
  "complete",
  "incomplete",
  "uncertain",
  "limit",
  "conversation-limit",
  "paused",
  "reopened",
  "closed",
  "unavailable",
  "expired",
  "ended",
] as const;

/** Resting in a session that has not run out. */
const ASKABLE = RESTING.filter((state) => state !== "expired");

/**
 * Where the box can go from where it stands, each step named after the state
 * it leads to. While it is connecting the box has no standing of its own, and
 * takes the one its conversation is found in.
 */
export const guestBoxMachine: StateMachine<
  GuestBoxState,
  Exclude<GuestBoxState, "connecting">
> = defineStateMachine({
  name: "guest box",
  initial: ["connecting"],
  states: ["connecting", "sending", "working", ...RESTING],
  steps: {
    /** Open for a question, also a new one started beside the last. */
    ready: { from: ["connecting", ...RESTING], to: "ready" },
    sending: { from: ["connecting", ...ASKABLE], to: "sending" },
    /** The brain has the question. */
    working: { from: ["connecting", "sending"], to: "working" },
    complete: {
      from: [
        "connecting",
        "working",
        "ready",
        "incomplete",
        "limit",
        "unavailable",
      ],
      to: "complete",
    },
    incomplete: {
      from: [
        "connecting",
        "sending",
        "working",
        "ready",
        "limit",
        "unavailable",
      ],
      to: "incomplete",
    },
    /** No sign that the brain has the question, and none that it has not. */
    uncertain: {
      from: ["connecting", "sending", "unavailable"],
      to: "uncertain",
    },
    limit: { from: ["connecting", "sending"], to: "limit" },
    "conversation-limit": {
      from: ["connecting", "sending"],
      to: "conversation-limit",
    },
    paused: { from: ["connecting", "sending"], to: "paused" },
    reopened: { from: ["connecting", "paused"], to: "reopened" },
    closed: { from: ["connecting", "sending"], to: "closed" },
    unavailable: {
      from: ["connecting", "sending", "ready", "complete"],
      to: "unavailable",
    },
    expired: { from: ["connecting", ...ASKABLE], to: "expired" },
    /** The question ran and ended without an answer. */
    ended: { from: ["connecting", "incomplete", "limit"], to: "ended" },
  },
});
