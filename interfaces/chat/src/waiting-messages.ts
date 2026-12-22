import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { QueueEntry, StateAdapter } from "chat";
import { parseChatPlatform } from "./chat-platform";
import type { ChatPlatform } from "./types";

/** What a sender reads when their waiting message is left out. */
export const LEFT_OUT_NOTICE =
  "I didn't get to this one. Send it again if it still matters.";

export const waitingMessagesNamespace = "chat.waiting-messages";

const EXCERPT_LENGTH = 80;

/** A message waiting for a turn, as it is kept on disk until it gets one. */
export const waitingMessageSchema: z.ZodObject<{
  threadId: z.ZodString;
  messageId: z.ZodString;
  excerpt: z.ZodString;
}> = z.object({
  threadId: z.string(),
  messageId: z.string(),
  /** Its opening words, for the notice to quote where nothing can be replied to. */
  excerpt: z.string(),
});

export type WaitingMessage = z.output<typeof waitingMessageSchema>;

type QueuedMessage = QueueEntry["message"];

export interface WaitingMessageStore {
  set(key: string, value: WaitingMessage): Promise<void>;
  delete(key: string): Promise<boolean>;
  list(options: {
    keyPrefix: string;
  }): Promise<{ key: string; value: WaitingMessage }[]>;
}

export function createWaitingMessageStore(
  runtimeState: ClassRuntimeState,
): WaitingMessageStore {
  return runtimeState.scoped({
    namespace: waitingMessagesNamespace,
    schema: waitingMessageSchema,
  });
}

/** What the platforms do for a waiting message. Each may fail. */
export interface WaitingMessageActions {
  addReaction(message: WaitingMessage): Promise<void>;
  removeReaction(message: WaitingMessage): Promise<void>;
  /** Replies with LEFT_OUT_NOTICE. */
  reply(message: WaitingMessage): Promise<void>;
}

/** The queue operations of the Chat SDK's state, which this module answers. */
export type ChatQueue = Pick<
  StateAdapter,
  "enqueue" | "dequeue" | "queueDepth"
> & {
  /** The app stopped: nothing queued gets a turn any more. */
  close(): void;
};

export interface WaitingMessagesDeps {
  store: WaitingMessageStore;
  actions: WaitingMessageActions;
  /** The bot of each platform here; another bot's messages are left alone. */
  bots: Partial<Record<ChatPlatform, string>>;
  /** Whether the brain would answer this message, or only listens to it. */
  expectsTurn(message: QueuedMessage): Promise<boolean>;
  now(): number;
  warn(message: string, details: Record<string, unknown>): void;
}

interface Mark {
  /** The kept record, or undefined for a message that expects no turn. */
  record: Promise<WaitingMessage | undefined>;
  reacted: Promise<boolean>;
  over: boolean;
}

/**
 * The queue of messages behind a running turn. The Chat SDK leaves evicting
 * and handing out queued messages to its state adapter, and has no callback
 * for either, so the queue is kept here: what it drops and what it hands out
 * is decided once, and the sender sees it. A waiting message carries a
 * reaction until it is picked up; one that is left out gets a reply.
 */
export class WaitingMessages implements ChatQueue {
  private readonly deps: WaitingMessagesDeps;
  private readonly queues = new Map<string, QueueEntry[]>();
  private readonly marks = new Map<string, Mark>();
  /** Messages whose notice is on its way. */
  private readonly leaving = new Set<string>();
  private closed = false;

  constructor(deps: WaitingMessagesDeps) {
    this.deps = deps;
  }

  // The queue changes before the first await: the SDK may drain a queue
  // while it is adding to it.
  async enqueue(
    lockKey: string,
    entry: QueueEntry,
    maxSize: number,
  ): Promise<number> {
    const all = [...(this.queues.get(lockKey) ?? []), entry];
    const overflow = Math.max(0, all.length - maxSize);
    const kept = all.slice(overflow);
    this.queues.set(lockKey, kept);
    this.mark(entry.message);
    all.slice(0, overflow).forEach(({ message }) => this.leaveOut(message));
    return kept.length;
  }

  async dequeue(lockKey: string): Promise<QueueEntry | null> {
    const [entry, ...rest] = this.queues.get(lockKey) ?? [];
    if (!entry) return null;
    if (rest.length > 0) this.queues.set(lockKey, rest);
    else this.queues.delete(lockKey);
    // The SDK skips an entry past its time when it takes it, not before.
    if (this.deps.now() > entry.expiresAt) {
      this.leaveOut(entry.message);
      return entry;
    }
    this.pickUp(entry.message);
    // The SDK looks at the clock again: what was picked up here stays so.
    return { ...entry, expiresAt: Number.POSITIVE_INFINITY };
  }

  async queueDepth(lockKey: string): Promise<number> {
    return this.queues.get(lockKey)?.length ?? 0;
  }

  /** What was waiting stays on disk, for the next start to answer. */
  close(): void {
    this.closed = true;
    [...this.queues.values()].flat().forEach(({ message }) => {
      const key = this.keyOf(message);
      if (key) this.marks.delete(key);
    });
    this.queues.clear();
  }

  /** Reply to the messages that were still waiting when the brain stopped. */
  async answerLeftWaiting(): Promise<void> {
    this.closed = false;
    await Promise.all(
      Object.values(this.deps.bots).map(async (bot) => {
        const left = await this.attempt("read the waiting messages", {}, () =>
          this.deps.store.list({ keyPrefix: `${bot}/` }),
        );
        await Promise.all(
          (left ?? [])
            .filter(({ key }) => !this.marks.has(key) && !this.leaving.has(key))
            .map(({ key, value }) => this.sayLeftOut(key, value, true)),
        );
      }),
    );
  }

  private mark(message: QueuedMessage): void {
    const key = this.keyOf(message);
    if (!key) return;
    const mark: Mark = {
      record: Promise.resolve(undefined),
      reacted: Promise.resolve(false),
      over: false,
    };
    mark.record = this.record(key, message);
    mark.reacted = mark.record.then(async (record) => {
      if (!record || mark.over) return false;
      return this.done("mark a waiting message", record, () =>
        this.deps.actions.addReaction(record),
      );
    });
    this.marks.set(key, mark);
  }

  private async record(
    key: string,
    message: QueuedMessage,
  ): Promise<WaitingMessage | undefined> {
    const waiting: WaitingMessage = {
      threadId: message.threadId,
      messageId: message.id,
      excerpt: excerptOf(message.text),
    };
    const expected = await this.attempt(
      "tell whether a waiting message expects an answer",
      waiting,
      () => this.deps.expectsTurn(message),
    );
    if (!expected) return undefined;
    await this.done("keep a waiting message", waiting, () =>
      this.deps.store.set(key, waiting),
    );
    return waiting;
  }

  private pickUp(message: QueuedMessage): void {
    this.settle(message, async (key, record, reacted) => {
      await this.forget(key, record);
      if (await reacted) await this.clearReaction(record);
    });
  }

  private leaveOut(message: QueuedMessage): void {
    this.settle(message, async (key, record, reacted) =>
      this.sayLeftOut(key, record, await reacted),
    );
  }

  /** Ends a message's wait, in the background: a turn never waits for it. */
  private settle(
    message: QueuedMessage,
    finish: (
      key: string,
      record: WaitingMessage,
      reacted: Promise<boolean>,
    ) => Promise<void>,
  ): void {
    const key = this.keyOf(message);
    const mark = key ? this.marks.get(key) : undefined;
    if (!key || !mark) return;
    mark.over = true;
    void mark.record
      .then((record) =>
        record ? finish(key, record, mark.reacted) : undefined,
      )
      .finally(() => this.marks.delete(key));
  }

  private async sayLeftOut(
    key: string,
    record: WaitingMessage,
    reacted: boolean,
  ): Promise<void> {
    this.leaving.add(key);
    const replied = await this.done(
      "reply to a message that was left out",
      record,
      () => this.deps.actions.reply(record),
    );
    if (reacted) await this.clearReaction(record);
    // A reply the stop cut off is the next start's to send.
    if (replied || !this.closed) await this.forget(key, record);
    this.leaving.delete(key);
  }

  private async clearReaction(record: WaitingMessage): Promise<void> {
    await this.done("unmark a waiting message", record, () =>
      this.deps.actions.removeReaction(record),
    );
  }

  private async forget(key: string, record: WaitingMessage): Promise<void> {
    await this.done("forget a waiting message", record, () =>
      this.deps.store.delete(key),
    );
  }

  private async done(
    what: string,
    record: WaitingMessage,
    run: () => Promise<unknown>,
  ): Promise<boolean> {
    const result = await this.attempt(what, record, async () => {
      await run();
      return true;
    });
    return result ?? false;
  }

  /** Nothing here may break a turn: a failure is logged, and that is all. */
  private async attempt<T>(
    what: string,
    about: Partial<WaitingMessage>,
    run: () => Promise<T>,
  ): Promise<T | undefined> {
    try {
      return await run();
    } catch (error) {
      this.deps.warn(`Could not ${what}`, {
        error,
        threadId: about.threadId,
        messageId: about.messageId,
      });
      return undefined;
    }
  }

  private keyOf(message: QueuedMessage): string | undefined {
    const platform = parseChatPlatform(message.threadId);
    const bot = platform ? this.deps.bots[platform] : undefined;
    return bot ? `${bot}/${message.threadId}/${message.id}` : undefined;
  }
}

/**
 * The opening words of a message on one line, safe to post again: without
 * the characters that format, link or mention.
 */
function excerptOf(text: string): string {
  const line = text
    .replace(/[<>[\]()`*_~|\\#]/g, " ")
    .replace(/@/g, "@\u200b")
    .replace(/\s+/g, " ")
    .trim();
  const characters = [...line];
  return characters.length > EXCERPT_LENGTH
    ? `${characters.slice(0, EXCERPT_LENGTH).join("").trimEnd()}…`
    : line;
}
