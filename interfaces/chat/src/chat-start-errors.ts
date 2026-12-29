import { z } from "@brains/utils/zod";

/**
 * The longest wait between tries at starting chat. Most failures cannot be
 * told apart from a refused login that will never work (a wrong Matrix
 * password reads the same as a homeserver still setting up its bot), so the
 * tries go on, far enough apart not to hammer a platform that keeps saying no.
 */
export const CHAT_START_RETRY_MAX_MS: number = 5 * 60_000;

/** Chat cannot start as it is configured; trying again changes nothing. */
export class ChatConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatConfigurationError";
  }
}

/**
 * A delegated listener that did not start. It names no cause: what a
 * platform said about a saved credential stays out of the log. It does say
 * whether another try could work.
 */
export class ChatListenerStartError extends Error {
  readonly retryable: boolean;
  constructor(retryable: boolean) {
    super("Could not start chat listener");
    this.name = "ChatListenerStartError";
    this.retryable = retryable;
  }
}

/** Whether a delegated listener stays down until its settings change. */
export function isListenerRefused(error: unknown): boolean {
  return !(error instanceof ChatListenerStartError && error.retryable);
}

/**
 * Slack's answers that mean the token itself is refused: the list its own
 * Socket Mode client gives up on instead of reconnecting.
 */
const slackRefusedTokenSchema = z.object({
  code: z.literal("slack_webapi_platform_error"),
  data: z.object({
    error: z.enum([
      "not_authed",
      "invalid_auth",
      "account_inactive",
      "user_removed_from_team",
      "team_disabled",
    ]),
  }),
});

/**
 * Whether a failed start is one no retry can get past: credentials that are
 * missing, or that the platform refuses outright. Everything else, a network
 * failure among it, is worth another try.
 */
export function isChatConfigurationError(error: unknown): boolean {
  return (
    error instanceof ChatConfigurationError ||
    slackRefusedTokenSchema.safeParse(error).success
  );
}
