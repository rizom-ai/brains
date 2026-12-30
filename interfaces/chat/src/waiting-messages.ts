import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import {
  INSTANCE_BEAT_MS,
  otherLiveInstances,
} from "@brains/utils/live-instances";
import { z } from "@brains/utils/zod";
import type { QueueEntry, StateAdapter } from "chat";
import { parseChatPlatform } from "./chat-platform";
import type { ChatPlatform } from "./types";
import {
  queueInstanceMachine,
  queuedMessageMachine,
  waitingRecordMachine,
  waitingRecordState,
  type QueueInstanceState,
  type QueuedMessageState,
} from "./waiting-message-machine";

/** What a sender reads when their waiting message is left out. */
export const LEFT_OUT_NOTICE =
  "I didn't get to this one. Send it again if it still matters.";

/**
 * Docker kills a container ten seconds after asking it to stop, which Kamal
 * leaves as it is: this long for the running turn, then this long for the
 * notices, leaves room for the rest of the shutdown.
 */
export const LEAVE_TURN_MS = 3_000;
export const LEAVE_NOTICES_MS = 3_000;

/**
 * How long an older instance leaves a new message to a newer one before it
 * takes it after all. Shorter than a stop waits, which includes it.
 */
export const YIELD_MS = 2_000;

const EXCERPT_LENGTH = 80;

/** A message waiting for a turn, as it is kept on disk until it gets one. */
export const waitingMessageSchema: z.ZodObject<{
  owner: z.ZodString;
  threadId: z.ZodString;
  messageId: z.ZodString;
  excerpt: z.ZodString;
  reactionId: z.ZodOptional<z.ZodString>;
  answering: z.ZodOptional<z.ZodLiteral<true>>;
}> = z.object({
  /** The instance that has it in its queue. */
  owner: z.string(),
  threadId: z.string(),
  messageId: z.string(),
  /** Its opening words, for the notice to quote where nothing can be replied to. */
  excerpt: z.string(),
  /** The waiting mark, where the platform removes one by its own id. */
  reactionId: z.string().optional(),
  /** Its owner is sending the notice. */
  answering: z.literal(true).optional(),
});

export type WaitingMessage = z.output<typeof waitingMessageSchema>;

const instanceSchema: z.ZodObject<{
  beatAt: z.ZodNumber;
  startedAt: z.ZodNumber;
}> = z.object({
  beatAt: z.number(),
  /** Which of two instances is the newer; see startedAfter. */
  startedAt: z.number(),
});
const receivedSchema: z.ZodObject<{ expiresAt: z.ZodNumber }> = z.object({
  expiresAt: z.number(),
});

interface Started {
  instance: string;
  startedAt: number;
}

/**
 * One order for every instance that reads the same records, so two never
 * leave a message to each other: both started at once, the ids decide.
 */
function startedAfter(one: Started, other: Started): boolean {
  return one.startedAt === other.startedAt
    ? one.instance > other.instance
    : one.startedAt > other.startedAt;
}

type QueuedMessage = QueueEntry["message"];

interface Store<T> {
  set(key: string, value: T): Promise<void>;
  setIfNotExists(key: string, value: T): Promise<boolean>;
  compareAndSet(key: string, expected: T, value: T): Promise<boolean>;
  delete(key: string): Promise<boolean>;
  list(options: { keyPrefix: string }): Promise<{ key: string; value: T }[]>;
}

/** Shared by every instance of the brain: two run side by side in a deploy. */
export interface WaitingMessageStores {
  waiting: Store<WaitingMessage>;
  /** The running instances, by bot. */
  instances: Store<z.output<typeof instanceSchema>>;
  /** The messages some instance took on. */
  received: Store<z.output<typeof receivedSchema>>;
}

export function createWaitingMessageStores(
  runtimeState: ClassRuntimeState,
): WaitingMessageStores {
  return {
    waiting: runtimeState.scoped({
      namespace: "chat.waiting-messages",
      schema: waitingMessageSchema,
    }),
    instances: runtimeState.scoped({
      namespace: "chat.instances",
      schema: instanceSchema,
    }),
    received: runtimeState.scoped({
      namespace: "chat.received-messages",
      schema: receivedSchema,
    }),
  };
}

/** What the platforms do for a waiting message. Each may fail. */
export interface WaitingMessageActions {
  /** Answers with the mark's id where removing it takes one. */
  addReaction(message: WaitingMessage): Promise<string | undefined>;
  removeReaction(message: WaitingMessage): Promise<void>;
  /** Replies with LEFT_OUT_NOTICE. */
  reply(message: WaitingMessage): Promise<void>;
}

/** The parts of the Chat SDK's state that this module answers. */
export type ChatQueue = Pick<
  StateAdapter,
  "enqueue" | "dequeue" | "queueDepth"
> & {
  /**
   * Whether this instance takes on a message it received. Discord and Matrix
   * send every message to every connected instance; one answers it.
   */
  claim(
    platform: ChatPlatform,
    messageId: string,
    ttlMs: number,
  ): Promise<boolean>;
  start(): Promise<void>;
  leave(): Promise<void>;
};

export interface WaitingMessagesDeps {
  stores: WaitingMessageStores;
  actions: WaitingMessageActions;
  /** This instance, as no other is called. */
  instance: string;
  /** The bot of each platform here; another bot's messages are left alone. */
  bots: Partial<Record<ChatPlatform, string>>;
  /** Whether the brain would answer this message, or only listens to it. */
  expectsTurn(message: QueuedMessage): Promise<boolean>;
  now(): number;
  wait(ms: number): Promise<void>;
  /** Runs something again and again until the returned function is called. */
  every(ms: number, run: () => void): () => void;
  warn(message: string, details: Record<string, unknown>): void;
}

interface Mark {
  /** Whether the brain will answer it, once that has been told. */
  expected?: boolean;
  /** The kept record, or undefined for a message that expects no turn. */
  record: Promise<WaitingMessage | undefined>;
  /** The record with its reaction, or undefined when it carries none. */
  reacted: Promise<WaitingMessage | undefined>;
  /** Whether the record is on disk, where another instance can see it. */
  kept: boolean;
  state: QueuedMessageState;
}

/**
 * The queue of messages behind a running turn. The Chat SDK leaves evicting
 * and handing out queued messages to its state adapter, and has no callback
 * for either, so the queue is kept here: what it drops and what it hands out
 * is decided once, and the sender sees it. A waiting message carries a
 * reaction until it is picked up; one that is left out gets a reply.
 *
 * A turn runs with the rights of one person, so each turn is handed the
 * messages of one: up to the next message that someone else wants answered.
 * That one keeps waiting for a turn of its own.
 *
 * Each message belongs to the instance that queued it. That instance tells
 * the senders itself when it stops; another does so only once the owner has
 * stopped saying it is alive.
 */
export class WaitingMessages implements ChatQueue {
  private readonly deps: WaitingMessagesDeps;
  private readonly queues = new Map<string, QueueEntry[]>();
  private readonly marks = new Map<string, Mark>();
  /** Whom the turn being handed over answers, by queue. */
  private readonly askers = new Map<string, string>();
  /** What is under way for the senders. */
  private readonly work = new Set<Promise<unknown>>();
  private stopBeating: (() => void) | undefined;
  private leaving: Promise<void> | undefined;
  private state: QueueInstanceState = "idle";
  private startedAt = 0;
  private emptied: (() => void) | undefined;

  constructor(deps: WaitingMessagesDeps) {
    this.deps = deps;
  }

  private get stopped(): boolean {
    return this.state === "leaving" || this.state === "left";
  }

  private take(step: "start" | "connect" | "leave" | "finish"): boolean {
    const next = queueInstanceMachine.next(this.state, step);
    if (next) this.state = next;
    return next !== undefined;
  }

  async claim(
    platform: ChatPlatform,
    messageId: string,
    ttlMs: number,
  ): Promise<boolean> {
    const bot = this.deps.bots[platform];
    if (!bot) return true;
    const claim = this.claimFor(bot, platform, messageId, ttlMs);
    // A stop waits for it: a message left to no one would be lost.
    this.track(claim);
    return claim;
  }

  private async claimFor(
    bot: string,
    platform: ChatPlatform,
    messageId: string,
    ttlMs: number,
  ): Promise<boolean> {
    // Slack sends a message to one connection only: nobody else has it.
    if (platform !== "slack") {
      const yields = await this.attempt("look for other instances", {}, () =>
        this.yieldsToAnother(bot),
      );
      // The other one may not be receiving yet. Whoever claims first takes
      // the message, so the time it gets here can lose none.
      if (yields) await this.deps.wait(YIELD_MS);
    }
    const claimed = await this.attempt("claim a message", { messageId }, () =>
      this.deps.stores.received.setIfNotExists(`${bot}/${messageId}`, {
        expiresAt: this.deps.now() + ttlMs,
      }),
    );
    // Better answered twice than not at all.
    return claimed ?? true;
  }

  /**
   * New messages belong to the newest instance, which a deploy keeps: the
   * older one is about to be stopped, perhaps in the middle of an answer.
   */
  private async yieldsToAnother(bot: string): Promise<boolean> {
    const own = { instance: this.deps.instance, startedAt: this.startedAt };
    return (await this.otherInstances(bot)).some(
      (other) => this.stopped || startedAfter(other, own),
    );
  }

  // The queue changes before the first await: the SDK may drain a queue
  // while it is adding to it.
  async enqueue(
    lockKey: string,
    entry: QueueEntry,
    maxSize: number,
  ): Promise<number> {
    this.mark(entry.message);
    if (this.stopped) {
      this.leaveOut(entry.message);
      return 0;
    }
    const all = [...(this.queues.get(lockKey) ?? []), entry];
    const overflow = Math.max(0, all.length - maxSize);
    const kept = all.slice(overflow);
    this.queues.set(lockKey, kept);
    all.slice(0, overflow).forEach(({ message }) => this.leaveOut(message));
    return kept.length;
  }

  /**
   * The next message of the coming turn, or null when it has all of them. The
   * SDK runs a turn with what it got before a null, and then asks again.
   */
  async dequeue(lockKey: string): Promise<QueueEntry | null> {
    const queue = this.queues.get(lockKey) ?? [];
    if (this.stopped) {
      // The running turn has ended, and there is no next one.
      this.queues.delete(lockKey);
      queue.forEach(({ message }) => this.leaveOut(message));
      this.askers.delete(lockKey);
      if (this.queues.size === 0) this.emptied?.();
      return null;
    }
    const [entry, ...rest] = queue;
    const asker = this.askers.get(lockKey);
    const author = entry && this.askerOf(entry.message);
    if (!entry || (asker && author && author !== asker)) {
      this.askers.delete(lockKey);
      return null;
    }
    if (rest.length > 0) this.queues.set(lockKey, rest);
    else this.queues.delete(lockKey);
    // The SDK skips an entry past its time when it takes it, not before.
    if (this.deps.now() > entry.expiresAt) {
      this.leaveOut(entry.message);
      return entry;
    }
    if (author) this.askers.set(lockKey, author);
    this.pickUp(entry.message);
    // The SDK looks at the clock again: what was picked up here stays so.
    return { ...entry, expiresAt: Number.POSITIVE_INFINITY };
  }

  /**
   * Who wants an answer to this message, if anyone. One that nobody could
   * tell about yet counts: a turn neither waits for that nor risks answering
   * one person as another.
   */
  private askerOf(message: QueuedMessage): string | undefined {
    const key = this.keyOf(message);
    const expected = key ? this.marks.get(key)?.expected : undefined;
    return expected === false ? undefined : message.author.userId;
  }

  async queueDepth(lockKey: string): Promise<number> {
    return this.queues.get(lockKey)?.length ?? 0;
  }

  /** Says this instance is alive, before it takes on any message. */
  async start(): Promise<void> {
    if (!this.take("start")) return;
    this.startedAt = this.deps.now();
    this.leaving = undefined;
    this.stopBeating = this.deps.every(INSTANCE_BEAT_MS, () => {
      void this.beat();
      if (this.state === "connected") void this.takeOver();
    });
    await this.beat();
  }

  /**
   * No waiting message gets a turn from here on. Lets the running turn end,
   * for a short while, and then tells the senders of the waiting messages.
   */
  leave(): Promise<void> {
    this.take("leave");
    this.leaving ??= this.settleQueues().then(() => {
      this.take("finish");
    });
    return this.leaving;
  }

  /**
   * Once the platforms can be reached: answers the messages of instances
   * that crashed, now and for as long as this instance runs.
   */
  async answerLeftWaiting(): Promise<void> {
    if (this.take("connect")) await this.takeOver();
  }

  private async takeOver(): Promise<void> {
    await this.attempt("answer for a crashed instance", {}, async () => {
      await Promise.all(
        Object.values(this.deps.bots).map(async (bot) => {
          const { waiting, received } = this.deps.stores;
          // Read before the instances: an owner says it is alive before it
          // keeps its first message.
          const messages = await waiting.list({ keyPrefix: `${bot}/` });
          const alive = new Set([
            this.deps.instance,
            ...(await this.otherInstances(bot)).map(({ instance }) => instance),
          ]);
          messages
            .filter(({ value }) => !alive.has(value.owner))
            .forEach(({ key, value }) =>
              this.track(this.answerFor(key, value)),
            );
          const old = await received.list({ keyPrefix: `${bot}/` });
          await Promise.all(
            old
              .filter(({ value }) => value.expiresAt <= this.deps.now())
              .map(({ key }) => received.delete(key)),
          );
        }),
      );
    });
  }

  private async beat(): Promise<void> {
    await this.attempt("say this instance is alive", {}, () =>
      Promise.all(
        Object.values(this.deps.bots).map((bot) =>
          this.deps.stores.instances.set(`${bot}/${this.deps.instance}`, {
            beatAt: this.deps.now(),
            startedAt: this.startedAt,
          }),
        ),
      ),
    );
  }

  /** The other running instances of a bot; the crashed are forgotten. */
  private async otherInstances(bot: string): Promise<Started[]> {
    const others = await otherLiveInstances(this.deps.stores.instances, {
      ownKey: `${bot}/${this.deps.instance}`,
      keyPrefix: `${bot}/`,
      now: this.deps.now(),
    });
    return others.map(({ key, value }) => ({
      instance: key.slice(bot.length + 1),
      startedAt: value.startedAt,
    }));
  }

  private async settleQueues(): Promise<void> {
    if (this.queues.size > 0) {
      await Promise.race([
        new Promise<void>((resolve) => {
          this.emptied = resolve;
        }),
        this.deps.wait(LEAVE_TURN_MS),
      ]);
    }
    [...this.queues.values()]
      .flat()
      .forEach(({ message }) => this.leaveOut(message));
    this.queues.clear();
    const settled = await Promise.race([
      this.settled().then(() => true),
      this.deps.wait(LEAVE_NOTICES_MS).then(() => false),
    ]);
    this.stopBeating?.();
    this.stopBeating = undefined;
    // With a notice still on its way, the next instance waits until this one
    // counts as crashed, by when the notice has been sent or has failed.
    if (!settled) return;
    await this.attempt("say this instance stopped", {}, () =>
      Promise.all(
        Object.values(this.deps.bots).map((bot) =>
          this.deps.stores.instances.delete(`${bot}/${this.deps.instance}`),
        ),
      ),
    );
  }

  private async settled(): Promise<void> {
    if (this.work.size === 0) return;
    await Promise.allSettled([...this.work]);
    await this.settled();
  }

  private track(work: Promise<unknown>): void {
    const tracked: Promise<unknown> = work.finally(() =>
      this.work.delete(tracked),
    );
    this.work.add(tracked);
  }

  private mark(message: QueuedMessage): void {
    const key = this.keyOf(message);
    if (!key) return;
    const mark: Mark = {
      record: Promise.resolve(undefined),
      reacted: Promise.resolve(undefined),
      kept: false,
      state: "waiting",
    };
    mark.record = this.record(key, message, mark);
    mark.reacted = mark.record.then(async (record) =>
      record && mark.state === "waiting" ? this.react(key, record) : undefined,
    );
    this.marks.set(key, mark);
    this.track(mark.reacted);
  }

  private async record(
    key: string,
    message: QueuedMessage,
    mark: Mark,
  ): Promise<WaitingMessage | undefined> {
    const waiting: WaitingMessage = {
      owner: this.deps.instance,
      threadId: message.threadId,
      messageId: message.id,
      excerpt: excerptOf(message.text),
    };
    const expected = await this.attempt(
      "tell whether a waiting message expects an answer",
      waiting,
      () => this.deps.expectsTurn(message),
    );
    if (expected !== undefined) mark.expected = expected;
    if (!expected) return undefined;
    mark.kept = await this.done("keep a waiting message", waiting, () =>
      this.deps.stores.waiting.set(key, waiting),
    );
    return waiting;
  }

  private async react(
    key: string,
    record: WaitingMessage,
  ): Promise<WaitingMessage | undefined> {
    return this.attempt("mark a waiting message", record, async () => {
      const reactionId = await this.deps.actions.addReaction(record);
      if (
        reactionId === undefined ||
        !waitingRecordMachine.can(waitingRecordState(record), "mark")
      )
        return record;
      const marked: WaitingMessage = { ...record, reactionId };
      await this.deps.stores.waiting.compareAndSet(key, record, marked);
      return marked;
    });
  }

  private pickUp(message: QueuedMessage): void {
    this.settle(message, "pick-up", async (key, record, mark) => {
      await this.forget(key, record);
      const marked = await mark.reacted;
      if (marked) await this.clearReaction(marked);
    });
  }

  private leaveOut(message: QueuedMessage): void {
    this.settle(message, "leave-out", async (key, record, mark) => {
      const marked = await mark.reacted;
      const current = marked ?? record;
      const mine =
        !mark.kept ||
        ((await this.takeNotice(key, current, current.owner)) ?? true);
      if (mine) await this.sayLeftOut(key, current, marked !== undefined);
    });
  }

  /** Ends a message's wait, in the background: a turn never waits for it. */
  private settle(
    message: QueuedMessage,
    end: "pick-up" | "leave-out",
    finish: (key: string, record: WaitingMessage, mark: Mark) => Promise<void>,
  ): void {
    const key = this.keyOf(message);
    const mark = key ? this.marks.get(key) : undefined;
    const ended = mark && queuedMessageMachine.next(mark.state, end);
    if (!key || !ended) return;
    mark.state = ended;
    this.track(
      mark.record
        .then((record) => (record ? finish(key, record, mark) : undefined))
        .finally(() => this.marks.delete(key)),
    );
  }

  private async answerFor(key: string, record: WaitingMessage): Promise<void> {
    if (await this.takeNotice(key, record, this.deps.instance)) {
      await this.sayLeftOut(key, record, true);
    }
  }

  /**
   * One notice per message: whoever changes the record as it was read sends
   * it. Undefined when the store could not say.
   */
  private takeNotice(
    key: string,
    record: WaitingMessage,
    owner: string,
  ): Promise<boolean | undefined> {
    return this.attempt(
      "take on a notice",
      record,
      async () =>
        waitingRecordMachine.can(waitingRecordState(record), "answer") &&
        this.deps.stores.waiting.compareAndSet(key, record, {
          ...record,
          owner,
          answering: true,
        }),
    );
  }

  private async sayLeftOut(
    key: string,
    record: WaitingMessage,
    reacted: boolean,
  ): Promise<void> {
    const replied = await this.done(
      "reply to a message that was left out",
      record,
      () => this.deps.actions.reply(record),
    );
    if (reacted) await this.clearReaction(record);
    if (replied || !(await this.leavesNotice(record))) {
      await this.forget(key, record);
    }
  }

  /**
   * Whether the next instance sends a notice that failed here, once this one
   * has stopped: one that the stop cut off, or that failed while a newer
   * instance was already there to do it. Without one, nobody would for long.
   */
  private async leavesNotice(record: WaitingMessage): Promise<boolean> {
    if (this.stopped) return true;
    const platform = parseChatPlatform(record.threadId);
    const bot = platform && this.deps.bots[platform];
    if (!bot) return false;
    const newer = await this.attempt("look for other instances", record, () =>
      this.yieldsToAnother(bot),
    );
    return newer ?? false;
  }

  private async clearReaction(record: WaitingMessage): Promise<void> {
    await this.done("unmark a waiting message", record, () =>
      this.deps.actions.removeReaction(record),
    );
  }

  private async forget(key: string, record: WaitingMessage): Promise<void> {
    await this.done("forget a waiting message", record, () =>
      this.deps.stores.waiting.delete(key),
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
