import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the brain takes for its own in a thread, without a mention or with. */
export type FollowedThreadState =
  "not-followed" | "everything" | "mention-needed" | "mention-told";

export type FollowedThreadStep =
  "follow" | "be-alone" | "need-mention" | "tell" | "untell" | "unfollow";

/**
 * Whether a thread is followed. Following it takes everything said there as
 * meant for the brain, until more people write in it; from then on it needs a
 * mention, and says so once.
 */
export const followedThreadMachine: StateMachine<
  FollowedThreadState,
  FollowedThreadStep
> = defineStateMachine({
  name: "followed thread",
  initial: ["not-followed"],
  states: ["not-followed", "everything", "mention-needed", "mention-told"],
  steps: {
    /** Only from here: following it once more changes nothing about it. */
    follow: { from: ["not-followed"], to: "everything" },
    /** One person is left in it, as in a private chat. */
    "be-alone": { from: ["mention-needed", "mention-told"], to: "everything" },
    /** More people write in it, and nothing was said to need telling. */
    "need-mention": { from: ["everything"], to: "mention-needed" },
    /** Taken before the notice is posted: it is posted at most once. */
    tell: { from: ["everything", "mention-needed"], to: "mention-told" },
    /** The platform refused the notice, so nobody was told. */
    untell: { from: ["mention-told"], to: "mention-needed" },
    unfollow: {
      from: ["everything", "mention-needed", "mention-told"],
      to: "not-followed",
    },
  },
});

/** A followed thread as it is stored. One that is not followed is not. */
interface StoredThread {
  subscribedAt: string;
  routingMode?: "auto" | "mention-required" | undefined;
  mentionRequiredNoticeSent?: boolean | undefined;
}

/**
 * Where a thread stands, by what is stored of it. Where people were told that
 * a mention is needed it is, whatever else is stored.
 */
export function followedThreadState(
  stored: StoredThread | null,
): FollowedThreadState {
  if (!stored) return "not-followed";
  if (stored.mentionRequiredNoticeSent) return "mention-told";
  return stored.routingMode === "mention-required"
    ? "mention-needed"
    : "everything";
}

const STORED_AS = {
  everything: {},
  "mention-needed": { routingMode: "mention-required" },
  "mention-told": {
    routingMode: "mention-required",
    mentionRequiredNoticeSent: true,
  },
} as const;

/** What to store after a step, or undefined where it does not apply. */
export function steppedThread(
  stored: StoredThread,
  step: Exclude<FollowedThreadStep, "follow" | "unfollow">,
):
  | ({ subscribedAt: string } & (typeof STORED_AS)[keyof typeof STORED_AS])
  | undefined {
  const next = followedThreadMachine.next(followedThreadState(stored), step);
  return next === undefined || next === "not-followed"
    ? undefined
    : { subscribedAt: stored.subscribedAt, ...STORED_AS[next] };
}
