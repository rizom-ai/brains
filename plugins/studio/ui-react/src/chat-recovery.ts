import { ChatApiError } from "@brains/contracts/chat";
import { ApiError } from "./api-errors";

export function transientChatFailure(cause: unknown): boolean {
  if (cause instanceof ChatApiError && cause.kind === "invalid-response")
    return false;
  if (cause instanceof ChatApiError || cause instanceof ApiError)
    return [408, 500, 502, 503, 504].includes(cause.status);
  return (
    cause instanceof TypeError ||
    (cause instanceof Error && cause.name === "TimeoutError")
  );
}

export function retryChatRead(failures: number, cause: unknown): boolean {
  return failures < 2 && transientChatFailure(cause);
}

/** Never put server messages, identifiers or user text into a status notice. */
export function chatRecoveryMessage(
  cause: unknown,
  subject: "Conversations" | "Draft sync" | "Canvas",
): string {
  const status =
    cause instanceof ChatApiError || cause instanceof ApiError
      ? cause.status
      : undefined;
  if (cause instanceof ChatApiError && cause.kind === "invalid-response")
    return `${subject}: Unexpected response. Reload Chat.`;
  if (cause instanceof TypeError)
    return `${subject}: Check your connection and retry.`;
  if (transientChatFailure(cause))
    return `${subject}: Server temporarily unavailable. Retry shortly.`;
  switch (status) {
    case 401:
      return `${subject}: Sign in again, then retry.`;
    case 403:
      return `${subject}: Check your signed-in account and access, then retry.`;
    case 404:
      return `${subject}: This conversation or entry may no longer be available.`;
    case 409:
      return subject === "Draft sync"
        ? "Draft sync: Check for changes on another device or clear unused drafts, then retry."
        : `${subject}: Another device may have changed this. Retry to check.`;
    case 429:
      return `${subject}: Too many requests. Wait before retrying.`;
    case 413:
      return `${subject}: Too much text to sync. Shorten the draft.`;
    default:
      return `${subject}: Could not load data. Retry or reload Chat.`;
  }
}

/** Retry the writer's latest state, never a captured request or a Chat action. */
export class ChatRecovery {
  private attempts = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.attempts = 0;
  }
  schedule(cause: unknown, refresh: () => void): boolean {
    clearTimeout(this.timer);
    if (!retryChatRead(this.attempts, cause)) return false;
    const delay = this.attempts++ === 0 ? 1000 : 3000;
    this.timer = setTimeout(refresh, delay);
    return true;
  }
}
