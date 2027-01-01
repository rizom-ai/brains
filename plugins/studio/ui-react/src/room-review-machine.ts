import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";

import type { StudioFeedback } from "./studio-status";

/** What the review does now, and the last thing it said about it. */
export interface ReviewWork {
  readonly kind:
    | "resting"
    /** Reading the discussion because the person asked. */
    | "checking"
    /** Live: it reads again by itself once something new was said. */
    | "listening"
    /** Live, and reading. */
    | "updating";
  readonly said?: StudioFeedback | undefined;
}

export const reviewWorkMachine: StateMachine<
  ReviewWork["kind"],
  "check" | "listen" | "update" | "updated" | "rest"
> = defineStateMachine({
  name: "discussion review",
  initial: ["resting"],
  states: ["resting", "checking", "listening", "updating"],
  steps: {
    check: { from: ["resting"], to: "checking" },
    listen: { from: ["resting"], to: "listening" },
    update: { from: ["listening"], to: "updating" },
    updated: { from: ["updating"], to: "listening" },
    /** Checked, stopped or failed: a failure also ends live updates. */
    rest: { from: ["checking", "listening", "updating"], to: "resting" },
  },
});

/** It starts to read; what was said before no longer counts. */
export const reading = (work: ReviewWork): ReviewWork =>
  work.kind === "listening"
    ? stepped(reviewWorkMachine, work, "update", { kind: "updating" })
    : stepped(reviewWorkMachine, work, "check", { kind: "checking" });

/** Live updates begin. */
export const listening = (work: ReviewWork): ReviewWork =>
  stepped(reviewWorkMachine, work, "listen", { ...work, kind: "listening" });

/** It has read: live updates go on, a single check is over. */
export const read = (work: ReviewWork): ReviewWork =>
  work.kind === "updating"
    ? stepped(reviewWorkMachine, work, "updated", {
        ...work,
        kind: "listening",
      })
    : resting(work);

/** It stops, live or not, with something to say about it or as it was. */
export const resting = (
  work: ReviewWork,
  said: StudioFeedback | undefined = work.said,
): ReviewWork =>
  stepped(reviewWorkMachine, work, "rest", { kind: "resting", said });
