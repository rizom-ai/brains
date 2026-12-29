import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { SpaceNoticeContent } from "@brains/contracts";
import type { ChannelNotice } from "./bookmark";

/**
 * Where a batch's notice is: `lost` when the drain that was posting it never
 * said how it went, `failed` when its last post did not go through, and
 * `dropped` when nothing it announces is left and it leaves the bookmark.
 */
export type NoticeState =
  "pending" | "posting" | "lost" | "failed" | "posted" | "dropped";

export const noticeMachine: StateMachine<
  NoticeState,
  "claim" | "lapse" | "post" | "fail" | "drop"
> = defineStateMachine({
  name: "channel notice",
  initial: ["pending"],
  states: ["pending", "posting", "lost", "failed", "posted", "dropped"],
  steps: {
    claim: { from: ["pending", "failed", "lost"], to: "posting" },
    lapse: { from: ["posting"], to: "lost" },
    /** A slow drain may still say how it went, until another takes over. */
    post: { from: ["posting", "lost"], to: "posted" },
    fail: { from: ["posting", "lost"], to: "failed" },
    drop: { from: ["posting", "lost"], to: "dropped" },
  },
});

const POSTING_TIMEOUT_MS = 2 * 60 * 1000;

export function noticeState(notice: ChannelNotice, now: Date): NoticeState {
  if (notice.postedMessageId) return "posted";
  if (notice.postingAt) {
    return now.getTime() - Date.parse(notice.postingAt) < POSTING_TIMEOUT_MS
      ? "posting"
      : "lost";
  }
  return notice.failedAt ? "failed" : "pending";
}

/** The notice taken for posting; undefined while another drain posts it. */
export function claimNotice(
  notice: ChannelNotice,
  now: Date,
): ChannelNotice | undefined {
  return noticeMachine.can(noticeState(notice, now), "claim")
    ? { ...notice, postingAt: now.toISOString() }
    : undefined;
}

/**
 * The notice about to go out with this text. From here on it may be in the
 * channel, whatever its drain lives to record.
 */
export function noteTry(
  notice: ChannelNotice,
  postingAt: string,
  { title, lines }: Pick<SpaceNoticeContent, "title" | "lines">,
): ChannelNotice | undefined {
  if (!isPosting(notice, postingAt)) return undefined;
  const { at, posts } = notice.tried ?? { at: postingAt, posts: [] };
  const isNew = !posts.some(
    (post) =>
      post.title === title && post.lines.join("\n") === lines.join("\n"),
  );
  return {
    ...notice,
    tried: { at, posts: isNew ? [...posts, { title, lines }] : posts },
  };
}

/** Whether a notice is still the one a drain took at `postingAt`. */
export function isPosting(notice: ChannelNotice, postingAt: string): boolean {
  return !notice.postedMessageId && notice.postingAt === postingAt;
}

/** How the post a drain took at `postingAt` went, recorded on the notice. */
export function settleNotice(
  notice: ChannelNotice,
  postingAt: string,
  outcome:
    | { step: "post"; messageId: string; cards: ChannelNotice["cards"] }
    | { step: "fail" },
): ChannelNotice | undefined {
  if (!isPosting(notice, postingAt)) return undefined;
  const { postingAt: _postingAt, failedAt: _failedAt, ...rest } = notice;
  if (outcome.step === "fail") return { ...rest, failedAt: postingAt };
  const { tried: _tried, ...posted } = rest;
  return {
    ...posted,
    cards: outcome.cards,
    postedMessageId: outcome.messageId,
  };
}
