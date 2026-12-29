import type { ClassRuntimeStateStore } from "@brains/sdk/internal/service-runtime";
import type { ChannelBookmark } from "./bookmark";
import { updateBookmark } from "./pickup";

export interface ForgetReadDeps {
  bookmarks: ClassRuntimeStateStore<ChannelBookmark>;
  /**
   * Asks the chat interface, which alone writes conversations, to take
   * what these messages said out of the store. False when nothing answered.
   */
  forget: (messageIds: string[]) => Promise<boolean>;
}

/**
 * Has what a room about an entry said forgotten, once the pickup read it for
 * comments. What could not be forgotten stays listed for the next time.
 */
export async function forgetRead(
  deps: ForgetReadDeps,
  conversationId: string,
): Promise<number> {
  const pending = (await deps.bookmarks.get(conversationId))?.forget ?? [];
  if (pending.length === 0 || !(await deps.forget(pending))) return 0;
  await updateBookmark(deps.bookmarks, conversationId, (latest) => {
    if (!latest) return undefined;
    const { forget, ...rest } = latest;
    const left = (forget ?? []).filter((id) => !pending.includes(id));
    return left.length > 0 ? { ...rest, forget: left } : rest;
  });
  return pending.length;
}
