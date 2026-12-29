import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { DiscussionMetadata } from "./entity/schema";

export type DiscussionState = "unseen" | "seen" | "reopened" | "dismissed";

/**
 * What the Anchor has seen of a discussion. A source hands over a thread
 * again while the Anchor marks it, so what a source sees never undoes a
 * mark: only more comments open a seen thread again.
 */
export const discussionMachine: StateMachine<
  DiscussionState,
  "see" | "comment" | "uncomment" | "dismiss"
> = defineStateMachine({
  name: "discussion",
  initial: ["unseen"],
  states: ["unseen", "seen", "reopened", "dismissed"],
  steps: {
    see: { from: ["unseen", "seen", "reopened"], to: "seen" },
    /** More comments arrived than the Anchor saw. */
    comment: { from: ["seen"], to: "reopened" },
    /** Those comments were taken away again. */
    uncomment: { from: ["reopened"], to: "seen" },
    dismiss: {
      from: ["unseen", "seen", "reopened", "dismissed"],
      to: "dismissed",
    },
  },
});

/** Where a stored discussion is, from its fields. */
export function discussionState({
  dismissed,
  seenCommentCount,
  commentCount,
}: Pick<
  DiscussionMetadata,
  "dismissed" | "seenCommentCount" | "commentCount"
>): DiscussionState {
  if (dismissed) return "dismissed";
  if (seenCommentCount === undefined) return "unseen";
  return commentCount > seenCommentCount ? "reopened" : "seen";
}

/**
 * Open while the Anchor has not dismissed it and has not seen it, or more
 * comments arrived since they last marked it done.
 */
export function isOpen(metadata: DiscussionMetadata): boolean {
  const state = discussionState(metadata);
  return state === "unseen" || state === "reopened";
}
