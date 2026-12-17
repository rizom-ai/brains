import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";

import { z } from "@brains/utils/zod";
import type { Lock, QueueEntry, StateAdapter } from "chat";
import {
  createChatSubscriptionStateAdapter,
  createDiscordSubscriptionStateAdapter,
  createDiscordThreadSubscriptionStore,
  discordThreadSubscriptionNamespace,
  slackThreadSubscriptionNamespace,
} from "../src/subscription-state";

class FakeMemoryStateAdapter implements StateAdapter {
  private readonly values = new Map<string, unknown>();
  private readonly lists = new Map<string, unknown[]>();
  private readonly queues = new Map<string, QueueEntry[]>();

  async connect(): Promise<void> {}
  async disconnect(): Promise<void> {}

  async subscribe(_threadId: string): Promise<void> {}
  async unsubscribe(_threadId: string): Promise<void> {}
  async isSubscribed(_threadId: string): Promise<boolean> {
    return false;
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    // The SDK's StateAdapter declares get/getList generic in the value with no
    // schema to check against, so a store that holds `unknown` cannot produce
    // a `T` any other way. The contract is external; there is nothing here to
    // narrow.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
    return (this.values.get(key) as T | undefined) ?? null;
  }

  async set<T = unknown>(key: string, value: T): Promise<void> {
    this.values.set(key, value);
  }

  async setIfNotExists(key: string, value: unknown): Promise<boolean> {
    if (this.values.has(key)) return false;
    this.values.set(key, value);
    return true;
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }

  async appendToList(
    key: string,
    value: unknown,
    options?: { maxLength?: number },
  ): Promise<void> {
    const next = [...(this.lists.get(key) ?? []), value];
    this.lists.set(
      key,
      options?.maxLength ? next.slice(-options.maxLength) : next,
    );
  }

  async getList<T = unknown>(key: string): Promise<T[]> {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the note on get()
    return (this.lists.get(key) ?? []) as T[];
  }

  async acquireLock(threadId: string, ttlMs: number): Promise<Lock> {
    return { threadId, token: "fake-lock", expiresAt: Date.now() + ttlMs };
  }

  async releaseLock(_lock: Lock): Promise<void> {}
  async extendLock(_lock: Lock, _ttlMs: number): Promise<boolean> {
    return true;
  }

  async forceReleaseLock(_threadId: string): Promise<void> {}
  // As the SDK's memory state does: past maxSize the oldest entries go.
  async enqueue(
    threadId: string,
    entry: QueueEntry,
    maxSize: number,
  ): Promise<number> {
    const queue = [...(this.queues.get(threadId) ?? []), entry].slice(-maxSize);
    this.queues.set(threadId, queue);
    return queue.length;
  }

  async dequeue(threadId: string): Promise<QueueEntry | null> {
    const [first, ...rest] = this.queues.get(threadId) ?? [];
    this.queues.set(threadId, rest);
    return first ?? null;
  }

  async queueDepth(threadId: string): Promise<number> {
    return this.queues.get(threadId)?.length ?? 0;
  }
}

function queued(id: string, expiresAt: number): QueueEntry {
  return {
    enqueuedAt: 0,
    expiresAt,
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the state adapter stores the message and never reads it
    message: { id } as QueueEntry["message"],
  };
}

describe("Chat SDK queue ownership", () => {
  it("never evicts a second message when a full queue is drained during an enqueue", async () => {
    const THREAD = "slack:C123:1712345678.000100";
    const state = createChatSubscriptionStateAdapter(
      createMockShell().getRuntimeState(),
      ["slack"],
      new FakeMemoryStateAdapter(),
    );
    const later = Date.now() + 60_000;
    await state.enqueue(THREAD, queued("first", later), 2);
    await state.enqueue(THREAD, queued("second", later), 2);
    const write = state.enqueue(THREAD, queued("third", later), 2);
    const read = await state.dequeue(THREAD);
    await write;
    const remaining = await state.dequeue(THREAD);
    // The SDK may drop the oldest or the drain may consume it, never both.
    expect([read?.message.id, remaining?.message.id]).toContain("second");
  });
});

describe("createDiscordSubscriptionStateAdapter", () => {
  it("persists only Discord thread subscriptions across adapter recreation", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const first = createDiscordSubscriptionStateAdapter(
      runtimeState,
      new FakeMemoryStateAdapter(),
    );
    await first.connect();

    await first.subscribe("discord:guild:channel:thread");
    await first.set("cache-key", "cache-value");
    await first.appendToList("list-key", "list-value");

    expect(await first.isSubscribed("discord:guild:channel:thread")).toBe(true);
    expect(await first.get<string>("cache-key")).toBe("cache-value");
    expect(await first.getList("list-key")).toEqual(["list-value"]);
    await first.disconnect();

    const restarted = createDiscordSubscriptionStateAdapter(
      runtimeState,
      new FakeMemoryStateAdapter(),
    );
    await restarted.connect();

    expect(await restarted.isSubscribed("discord:guild:channel:thread")).toBe(
      true,
    );
    expect(await restarted.get<string>("cache-key")).toBeNull();
    expect(await restarted.getList("list-key")).toEqual([]);
    await restarted.disconnect();
  });

  it("isolates Discord and Slack subscriptions when both adapters run", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const first = createChatSubscriptionStateAdapter(
      runtimeState,
      ["discord", "slack"],
      new FakeMemoryStateAdapter(),
    );

    await first.subscribe("discord:guild:channel:thread");
    await first.subscribe("slack:C123:1712345678.000100");

    const restarted = createChatSubscriptionStateAdapter(
      runtimeState,
      ["discord", "slack"],
      new FakeMemoryStateAdapter(),
    );
    expect(await restarted.isSubscribed("discord:guild:channel:thread")).toBe(
      true,
    );
    expect(await restarted.isSubscribed("slack:C123:1712345678.000100")).toBe(
      true,
    );

    await restarted.unsubscribe("slack:C123:1712345678.000100");
    expect(await restarted.isSubscribed("discord:guild:channel:thread")).toBe(
      true,
    );

    const slackStore = runtimeState.scoped({
      namespace: slackThreadSubscriptionNamespace,
      schema: z.object({ subscribedAt: z.string().datetime() }),
    });
    const discordStore = runtimeState.scoped({
      namespace: discordThreadSubscriptionNamespace,
      schema: z.object({ subscribedAt: z.string().datetime() }),
    });
    expect(await slackStore.has("discord:guild:channel:thread")).toBe(false);
    expect(await discordStore.has("slack:C123:1712345678.000100")).toBe(false);
  });

  it("removes persisted subscriptions on unsubscribe", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const state = createDiscordSubscriptionStateAdapter(
      runtimeState,
      new FakeMemoryStateAdapter(),
    );
    await state.connect();

    await state.subscribe("discord:guild:channel:thread");
    await state.unsubscribe("discord:guild:channel:thread");

    expect(await state.isSubscribed("discord:guild:channel:thread")).toBe(
      false,
    );
    await state.disconnect();
  });

  it("persists mention-required routing policy with the subscription", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const first = createDiscordThreadSubscriptionStore(runtimeState);
    await first.set("discord:guild:channel:thread", {
      subscribedAt: new Date().toISOString(),
      routingMode: "mention-required",
      mentionRequiredNoticeSent: true,
    });

    const restarted = createDiscordThreadSubscriptionStore(runtimeState);

    expect(await restarted.get("discord:guild:channel:thread")).toEqual(
      expect.objectContaining({
        routingMode: "mention-required",
        mentionRequiredNoticeSent: true,
      }),
    );
  });

  it("uses the documented runtime-state namespace", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const state = createDiscordSubscriptionStateAdapter(
      runtimeState,
      new FakeMemoryStateAdapter(),
    );
    await state.connect();

    await state.subscribe("discord:guild:channel:thread");

    const rawStore = runtimeState.scoped({
      namespace: discordThreadSubscriptionNamespace,
      schema: z.object({ subscribedAt: z.string().datetime() }),
    });
    expect(await rawStore.has("discord:guild:channel:thread")).toBe(true);
    await state.disconnect();
  });
});

describe("durable Matrix adapter state", () => {
  it("keeps the Matrix session and sync keys across a restart, and nothing else", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const first = createChatSubscriptionStateAdapter(
      runtimeState,
      ["matrix"],
      new FakeMemoryStateAdapter(),
    );
    await first.set("matrix:session:example:user:@_brain:brain.example.com", {
      accessToken: "token",
    });
    await first.set("dedupe:matrix:$event", true);

    const restarted = createChatSubscriptionStateAdapter(
      runtimeState,
      ["matrix"],
      new FakeMemoryStateAdapter(),
    );

    expect(
      await restarted.get<{ accessToken: string }>(
        "matrix:session:example:user:@_brain:brain.example.com",
      ),
    ).toEqual({ accessToken: "token" });
    expect(await restarted.get("dedupe:matrix:$event")).toBeNull();
  });

  it("lets a durable Matrix key expire after its time to live", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const state = createChatSubscriptionStateAdapter(
      runtimeState,
      ["matrix"],
      new FakeMemoryStateAdapter(),
    );

    await state.set("matrix:store:expiring", { value: 1 }, -1);

    expect(await state.get("matrix:store:expiring")).toBeNull();
  });

  it("stores a durable Matrix key only when it is absent", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const state = createChatSubscriptionStateAdapter(
      runtimeState,
      ["matrix"],
      new FakeMemoryStateAdapter(),
    );

    expect(await state.setIfNotExists("matrix:device:a", "first")).toBe(true);
    expect(await state.setIfNotExists("matrix:device:a", "second")).toBe(false);
    await state.delete("matrix:device:a");

    expect(await state.get("matrix:device:a")).toBeNull();
  });
});
