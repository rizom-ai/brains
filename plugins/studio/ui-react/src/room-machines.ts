import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** A message of the person's, until the room itself shows it. */
export type OutgoingState = "sending" | "sent" | "failed";

export const outgoingMachine: StateMachine<
  OutgoingState,
  "deliver" | "fail" | "retry"
> = defineStateMachine({
  name: "outgoing message",
  initial: ["sending"],
  states: ["sending", "sent", "failed"],
  steps: {
    deliver: { from: ["sending"], to: "sent" },
    fail: { from: ["sending"], to: "failed" },
    retry: { from: ["failed"], to: "sending" },
  },
});

/** Reading back what was said before the messages shown. */
export type OlderReading = "resting" | "reading" | "scanning" | "incomplete";

export const olderReadingMachine: StateMachine<
  OlderReading,
  "read" | "scan" | "rest" | "fail"
> = defineStateMachine({
  name: "room history",
  initial: ["resting"],
  states: ["resting", "reading", "scanning", "incomplete"],
  steps: {
    read: { from: ["resting", "incomplete"], to: "reading" },
    /** Page after page, for something that was said. */
    scan: { from: ["resting", "incomplete"], to: "scanning" },
    /** Read as far as asked, or stopped. */
    rest: { from: ["reading", "scanning"], to: "resting" },
    /** Some of it could not be read; it can be asked for again. */
    fail: { from: ["reading", "scanning"], to: "incomplete" },
  },
});
