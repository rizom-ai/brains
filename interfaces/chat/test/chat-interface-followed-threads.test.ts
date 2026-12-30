import { describe, expect, it, mock } from "bun:test";
import {
  createChatSubscriptionStateAdapter,
  createThreadSubscriptionStore,
  type ChatThreadSubscriptionState,
  type ChatThreadSubscriptionStore,
} from "../src/subscription-state";
import {
  MockChatSdk,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createThread,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";
import type { MockMessage, MockThread } from "./harness/chat-interface-harness";

const THREAD = "slack:C123:1712345678.000100";
const AT = "2026-01-01T00:00:00.000Z";
const NEEDED = { subscribedAt: AT, routingMode: "mention-required" } as const;
const TOLD = { ...NEEDED, mentionRequiredNoticeSent: true } as const;
const NOTICE: unknown = expect.stringContaining("Mention me if you need me");

const person = (userId: string): MockMessage["author"] => ({
  userId,
  userName: userId,
  fullName: userId,
  isBot: false,
  isMe: false,
});

describe("a Slack thread the brain follows", () => {
  const suite = setupChatInterfaceTest();

  /** One that two people write in, with what is stored of it. */
  async function followed(
    stored: Partial<ChatThreadSubscriptionState> = {},
  ): Promise<{
    thread: MockThread;
    store: ChatThreadSubscriptionStore;
    hear: (isMention?: boolean) => Promise<void>;
  }> {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { slack: baseSlackConfig } }),
    );
    const runtime = suite.harness.getMockShell().getRuntimeState();
    const store = createThreadSubscriptionStore(runtime, "slack");
    await store.set(THREAD, { subscribedAt: AT, ...stored });
    const state = createChatSubscriptionStateAdapter(runtime, ["slack"]);
    const thread = createThread({
      id: THREAD,
      channelId: "slack:C123",
      adapter: { name: "slack" },
      subscribe: mock(() => state.subscribe(THREAD)),
      getParticipants: mock(() =>
        Promise.resolve([person("one"), person("two")]),
      ),
    });
    return {
      thread,
      store,
      hear: async (isMention = false): Promise<void> => {
        await MockChatSdk.instances[0]?.handlers.subscribedMessages[0]?.(
          thread,
          createMessage({ threadId: THREAD, isMention }),
        );
      },
    };
  }

  it("does not say twice that it needs a mention when it stops right behind it", async () => {
    const { thread, store, hear } = await followed();
    let storedByThen: unknown;
    thread.post.mockImplementationOnce(async () => {
      storedByThen = await store.get(THREAD);
      // Slack has it, and nothing after this runs any more.
      return new Promise(() => {});
    });
    void hear();
    await Bun.sleep(5);
    expect(thread.post).toHaveBeenCalledWith(NOTICE);
    expect(storedByThen).toEqual(TOLD);

    await hear();
    expect(thread.post).toHaveBeenCalledTimes(1);
  });

  it("says it the next time when Slack refused it", async () => {
    const { thread, store, hear } = await followed();
    thread.post.mockImplementationOnce(() =>
      Promise.reject(new Error("ratelimited")),
    );
    await hear().catch(() => undefined);
    expect(await store.get(THREAD)).toEqual(NEEDED);

    await hear();
    await hear();
    expect(thread.post).toHaveBeenCalledTimes(2);
    expect(await store.get(THREAD)).toEqual(TOLD);
  });

  it("says it once for two messages at the same time", async () => {
    const { thread, hear } = await followed();
    await Promise.all([hear(), hear()]);
    expect(thread.post).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{}, 1],
    [{ routingMode: "auto" }, 1],
    [{ routingMode: "mention-required" }, 0],
    [{ routingMode: "mention-required", mentionRequiredNoticeSent: true }, 0],
    // People were told that it needs a mention, so it does.
    [{ mentionRequiredNoticeSent: true }, 0],
    [{ routingMode: "auto", mentionRequiredNoticeSent: true }, 0],
  ] as const)(
    "stored as %o, gives a message for nobody %i answers",
    async (stored, answers) => {
      const { thread, hear } = await followed(stored);
      thread.getParticipants.mockResolvedValue([person("one")]);
      await hear();
      expect(suite.agentService.chat).toHaveBeenCalledTimes(answers);
      await hear(true);
      expect(suite.agentService.chat).toHaveBeenCalledTimes(answers + 1);
    },
  );

  it("still needs a mention when it is followed once more", async () => {
    const { thread, store } = await followed(TOLD);
    await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
      thread,
      createMessage({ threadId: THREAD }),
    );
    expect(thread.subscribe).toHaveBeenCalledTimes(1);
    expect(await store.get(THREAD)).toEqual(TOLD);
  });
});
