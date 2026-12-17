import type { SentMessage } from "chat";
import type { ChatThread } from "./types";

const DEFAULT_TTL_MS = 60 * 60 * 1000;
/** Hard cap on messages kept for in-place edits across all threads. */
const DEFAULT_MAX_SENT_MESSAGES = 1_000;

interface ThreadEntry {
  owner: string | undefined;
  expiresAt: number;
  thread: ChatThread;
}

/**
 * Small TTL registry for routing job progress updates back to Chat SDK
 * threads, and the messages sent there that may still be edited in place.
 */
export class ThreadRegistry {
  private readonly threads = new Map<string, ThreadEntry>();
  private readonly sentMessages = new Map<
    string,
    { channelId: string; message: SentMessage }
  >();
  private readonly activeTurns = new Map<string, number>();
  private readonly ttlMs: number;
  private readonly maxSentMessages: number;

  constructor(
    ttlMs: number = DEFAULT_TTL_MS,
    maxSentMessages: number = DEFAULT_MAX_SENT_MESSAGES,
  ) {
    this.ttlMs = ttlMs;
    this.maxSentMessages = maxSentMessages;
  }

  ownerOf(id: string): string | undefined {
    return this.threads.get(id)?.owner;
  }

  clearOwner(owner: string): void {
    for (const [id, entry] of this.threads)
      if (entry.owner === owner) this.deleteThread(id);
  }

  set(thread: ChatThread, owner?: string): void {
    this.cleanup();
    this.threads.set(thread.id, {
      thread,
      owner,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  get(threadId: string | null): ChatThread | undefined {
    if (!threadId) return undefined;
    const entry = this.threads.get(threadId);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.deleteThread(threadId);
      return undefined;
    }
    entry.expiresAt = Date.now() + this.ttlMs;
    return entry.thread;
  }

  /** Protect progress in a running turn from traffic in other threads. */
  beginTurn(channelId: string): () => void {
    this.activeTurns.set(channelId, (this.activeTurns.get(channelId) ?? 0) + 1);
    return (): void => {
      const remaining = (this.activeTurns.get(channelId) ?? 0) - 1;
      if (remaining > 0) this.activeTurns.set(channelId, remaining);
      else this.activeTurns.delete(channelId);
    };
  }

  trackMessage(channelId: string, message: SentMessage): void {
    const key = this.messageKey(channelId, message.id);
    // Re-inserting moves the message to the recent end: one edited in place
    // is in use, whenever it was first sent.
    this.sentMessages.delete(key);
    this.sentMessages.set(key, { channelId, message });
    if (this.sentMessages.size <= this.maxSentMessages) return;
    for (const [id, entry] of this.sentMessages) {
      if (this.activeTurns.has(entry.channelId)) continue;
      this.sentMessages.delete(id);
      return;
    }
    // Even a single very busy thread cannot grow the registry indefinitely.
    const oldest = this.sentMessages.keys().next();
    if (!oldest.done) this.sentMessages.delete(oldest.value);
  }

  getMessage(
    channelId: string | null,
    messageId: string,
  ): SentMessage | undefined {
    if (!channelId) return undefined;
    return this.sentMessages.get(this.messageKey(channelId, messageId))
      ?.message;
  }

  clearPlatform(platform: "discord" | "slack" | "matrix"): void {
    for (const key of this.threads.keys())
      if (key.startsWith(`${platform}:`)) this.threads.delete(key);
    for (const [key, entry] of this.sentMessages)
      if (entry.channelId.startsWith(`${platform}:`))
        this.sentMessages.delete(key);
  }

  clear(): void {
    this.threads.clear();
    this.sentMessages.clear();
    this.activeTurns.clear();
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [threadId, entry] of this.threads) {
      if (entry.expiresAt <= now) this.deleteThread(threadId);
    }
  }

  /** Forgets a thread and, with it, the messages sent there. */
  private deleteThread(threadId: string): void {
    this.threads.delete(threadId);
    for (const [key, entry] of this.sentMessages)
      if (entry.channelId === threadId) this.sentMessages.delete(key);
  }

  private messageKey(channelId: string, messageId: string): string {
    return JSON.stringify([channelId, messageId]);
  }
}
