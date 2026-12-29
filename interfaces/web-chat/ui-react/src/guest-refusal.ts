import type { GuestChatRefusal } from "@brains/contracts/chat";
import type { GuestBoxState } from "./guest-box-types";

/** Where a turned-away question leaves the visitor. */
export interface GuestRefusalOutcome {
  state: Extract<
    GuestBoxState,
    "conversation-limit" | "closed" | "paused" | "limit"
  >;
  /** The status line, which the full page shows. */
  status: string;
  /** Seconds until asking is possible again, where the brain said. */
  waitSeconds?: number;
}

/** A wait in words a visitor can plan around; never a countdown. */
export function aboutWait(seconds: number): string {
  if (seconds <= 60) return "less than a minute";
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `about ${minutes} minutes`;
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? "about 1 hour" : `about ${hours} hours`;
}

const notRetried = "Nothing will be retried automatically.";

/**
 * What a 429 means for the visitor, by the reason the brain gave.
 *
 * - A conversation at its length: only a new conversation goes on.
 * - A running answer or a full rolling window, with the time it ends: asking
 *   is possible again then.
 * - A used-up allowance: closed, and nothing here reopens it.
 * - No reason, or no time: a limit of some kind, as it was always reported.
 */
export function guestRefusalOutcome(
  refusal: GuestChatRefusal | undefined,
): GuestRefusalOutcome {
  if (refusal?.error === "conversation-limit")
    return {
      state: "conversation-limit",
      status: `This conversation has reached its question limit. Start a new conversation to ask more. ${notRetried}`,
    };
  if (refusal?.error === "budget-exhausted")
    return {
      state: "closed",
      status: `Asking is closed for now: this site’s allowance for questions is used up. ${notRetried}`,
    };
  const waitSeconds = refusal?.retryAfterSeconds;
  if (refusal && waitSeconds !== undefined) {
    const running =
      refusal.error === "visitor-busy" || refusal.error === "deployment-busy";
    return {
      state: "paused",
      waitSeconds,
      status: `${
        running
          ? "Another question is still running."
          : "Too many questions were asked in a short time."
      } You can ask again in ${aboutWait(waitSeconds)}. ${notRetried}`,
    };
  }
  return {
    state: "limit",
    status: `A guest limit has been reached, or another request is still running. ${notRetried}`,
  };
}
