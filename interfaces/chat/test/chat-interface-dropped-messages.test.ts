import { describe, expect, it, mock } from "bun:test";
import { join } from "node:path";
import type { QueueEntry } from "chat";
import { PermissionService } from "@brains/plugins/test";
// First: it puts stand-ins in the place of the chat apps, which what follows
// would load.
import {
  MockChatSdk,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createPlugin,
  createThread,
  lastAdapter,
  setupChatInterfaceTest,
  stubFetch,
  type MockMessage,
  type MockThread,
} from "./harness/chat-interface-harness";
import { QUEUED_MESSAGE_TTL_MS } from "../src/chat-sdk";
import { createThreadSubscriptionStore } from "../src/subscription-state";
import {
  LEFT_OUT_NOTICE,
  createWaitingMessageStores,
} from "../src/waiting-messages";

const SLACK_THREAD = "slack:C123:17.01";
const DISCORD_THREAD = "discord:guild-123:channel-123:thread-456";

/** Lets the work a message left in the background finish. */
const settle = (): Promise<void> => Bun.sleep(5);

/** Queues a message behind a running turn, as the Chat SDK does. */
async function queue(
  message: Partial<MockMessage>,
  expiresAt = Date.now() + QUEUED_MESSAGE_TTL_MS,
): Promise<void> {
  const threadId = message.threadId ?? SLACK_THREAD;
  await MockChatSdk.instances[0]?.config.state?.enqueue(
    threadId,
    {
      enqueuedAt: Date.now(),
      expiresAt,
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the harness's message, handed to the SDK's own type
      message: createMessage({
        threadId,
        ...message,
      }) as QueueEntry["message"],
    },
    5,
  );
  await settle();
}

/** Runs the turns of what waits in a thread, as the Chat SDK does. */
async function drainTurns(
  thread: MockThread,
  handler: "subscribedMessages" | "mentions" = "subscribedMessages",
): Promise<void> {
  const chat = MockChatSdk.instances[0];
  const takeAll = async (): Promise<QueueEntry["message"][]> => {
    const entry = await chat?.config.state?.dequeue(thread.id);
    return entry ? [entry.message, ...(await takeAll())] : [];
  };
  const waited = await takeAll();
  const latest = waited.at(-1);
  if (!latest) return;
  await chat?.handlers[handler][0]?.(
    thread,
    // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/consistent-type-assertions -- the harness's messages, back from the SDK's own type
    latest as unknown as MockMessage,
    {
      // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/consistent-type-assertions -- as above
      skipped: waited.slice(0, -1) as unknown as MockMessage[],
      totalSinceLastHandler: waited.length,
    },
  );
  await drainTurns(thread, handler);
}

function givenThread(thread: Partial<MockThread> & { id: string }): MockThread {
  const created = createThread({
    channelId: "slack:C123",
    adapter: { name: "slack", userName: "brain" },
    ...thread,
  });
  MockChatSdk.instances[0]?.threads.set(created.id, created);
  return created;
}

const marked = (): unknown[] =>
  (lastAdapter.slack?.addReaction.mock.calls ?? []).map(([, id]) => id);

describe("ChatInterface queued messages", () => {
  const suite = setupChatInterfaceTest();
  const install = async (
    slack: Partial<typeof baseSlackConfig> = {},
  ): Promise<void> => {
    await suite.harness.installPlugin(
      createChatPlugin({
        adapters: { slack: { ...baseSlackConfig, ...slack } },
      }),
    );
  };

  it("gives a follow-up thirty minutes without increasing queue depth", async () => {
    await install();
    expect(QUEUED_MESSAGE_TTL_MS).toBe(30 * 60_000);
    expect(MockChatSdk.instances[0]?.config.concurrency).toMatchObject({
      strategy: "queue",
      queueEntryTtlMs: QUEUED_MESSAGE_TTL_MS,
      maxQueueSize: 5,
      onQueueFull: "drop-oldest",
    });
  });

  it("shows a sender their message is waiting, and when it no longer is", async () => {
    await install();
    await queue({ id: "17.02" });
    expect(lastAdapter.slack?.addReaction.mock.calls).toEqual([
      [SLACK_THREAD, "17.02", "hourglass_flowing_sand"],
    ]);

    await MockChatSdk.instances[0]?.config.state?.dequeue(SLACK_THREAD);
    await settle();
    expect(lastAdapter.slack?.removeReaction.mock.calls).toEqual([
      [SLACK_THREAD, "17.02", "hourglass_flowing_sand"],
    ]);
    expect(
      MockChatSdk.instances[0]?.threads.get(SLACK_THREAD)?.post,
    ).not.toHaveBeenCalled();
  });

  it("quotes a message that waited too long, in its thread", async () => {
    await install();
    const thread = givenThread({ id: SLACK_THREAD });
    await queue({ id: "17.02", text: "Any news?" }, Date.now() - 1);
    await MockChatSdk.instances[0]?.config.state?.dequeue(SLACK_THREAD);
    await settle();
    expect(thread.post.mock.calls).toEqual([
      [{ markdown: `> Any news?\n\n${LEFT_OUT_NOTICE}` }],
    ]);
  });

  it("answers what a restart left waiting", async () => {
    const requests: { url: string; body: unknown }[] = [];
    stubFetch(async (input, init) => {
      requests.push({
        url: String(input),
        body: JSON.parse(String(init?.body)),
      });
      return new Response("{}");
    });
    await suite.harness.installPlugin(createPlugin());
    const { waiting: store } = createWaitingMessageStores(
      suite.harness.getMockShell().getRuntimeState(),
    );
    await Promise.all(
      ["one", "two"].map((messageId) =>
        store.set(`discord:bot-user-123/${DISCORD_THREAD}/${messageId}`, {
          owner: "crashed",
          threadId: DISCORD_THREAD,
          messageId,
          excerpt: "",
        }),
      ),
    );

    const registry = suite.harness.getMockShell().getDaemonRegistry();
    await registry.startPlugin("chat");
    await settle();
    await registry.stopPlugin("chat");

    expect(requests).toHaveLength(2);
    expect(requests).toContainEqual({
      url: "https://discord.com/api/v10/channels/thread-456/messages",
      body: {
        content: LEFT_OUT_NOTICE,
        message_reference: { message_id: "one" },
      },
    });
    expect(lastAdapter.discord?.removeReaction).toHaveBeenCalledTimes(2);
    expect(await store.list({ keyPrefix: "" })).toEqual([]);
  });

  it("answers what is waiting when the brain starts to stop", async () => {
    await install();
    const thread = givenThread({ id: SLACK_THREAD });
    await queue({ id: "17.02", text: "Any news?" });
    const stopping = suite.harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: "system:shutting-down",
        payload: { timestamp: new Date().toISOString() },
        sender: "shell",
        broadcast: true,
      });
    await settle();
    expect(thread.post).not.toHaveBeenCalled();
    // The running turn ends; the shutdown goes on after the notice.
    await MockChatSdk.instances[0]?.config.state?.dequeue(SLACK_THREAD);
    await stopping;
    expect(thread.post.mock.calls).toEqual([
      [{ markdown: `> Any news?\n\n${LEFT_OUT_NOTICE}` }],
    ]);
  });

  describe("marks only a message the brain will answer", () => {
    it("in a channel it listens to: the mentions", async () => {
      await install();
      await queue({ id: "chatter", isMention: false });
      await queue({ id: "mention", isMention: true });
      expect(marked()).toEqual(["mention"]);
    });

    it("in a channel where no mention is needed: every message but a bot's", async () => {
      await install({ requireMention: false });
      await queue({ id: "chatter", isMention: false });
      await queue({
        id: "bot",
        isMention: false,
        author: { ...createMessage().author, isBot: true },
      });
      expect(marked()).toEqual(["chatter"]);
    });

    it("outside the allowed channels: none", async () => {
      await install({ allowedChannels: ["C999"] });
      await queue({ id: "mention" });
      expect(marked()).toEqual([]);
    });

    it("in a DM: every message, while DMs are allowed", async () => {
      await install({ allowDMs: false });
      givenThread({ id: SLACK_THREAD, isDM: true });
      await queue({ id: "refused", isMention: false });
      expect(marked()).toEqual([]);
    });

    it("in a thread it follows: every message, until others join", async () => {
      await install();
      const thread = givenThread({ id: SLACK_THREAD });
      thread.isSubscribed.mockResolvedValue(true);
      const subscriptions = createThreadSubscriptionStore(
        suite.harness.getMockShell().getRuntimeState(),
        "slack",
      );
      await subscriptions.set(SLACK_THREAD, {
        subscribedAt: new Date().toISOString(),
      });
      await queue({ id: "alone", isMention: false });

      const { author } = createMessage();
      thread.getParticipants.mockResolvedValue([
        author,
        { ...author, userId: "user-2" },
      ]);
      await queue({ id: "joined", isMention: false });
      await queue({ id: "mention", isMention: true });
      expect(marked()).toEqual(["alone", "mention"]);
      // Looking ahead neither posts the mention notice nor saves the policy.
      expect(thread.post).not.toHaveBeenCalled();
      expect(await subscriptions.get(SLACK_THREAD)).not.toHaveProperty(
        "routingMode",
      );
    });
  });

  describe("in a followed thread where a mention is needed", () => {
    const bot = { ...createMessage().author, userId: "bot-9", isBot: true };
    const mention = createMessage({ id: "17.02", text: "@brain which one?" });
    const chatter = createMessage({
      id: "17.03",
      text: "The blue one, I think",
      isMention: false,
    });

    /** Hands the thread what waited behind a turn, as the Chat SDK does. */
    const endTurn = async (
      messages: MockMessage[],
      latest: MockMessage,
    ): Promise<MockThread> => {
      await install();
      const thread = givenThread({ id: SLACK_THREAD });
      const subscriptions = createThreadSubscriptionStore(
        suite.harness.getMockShell().getRuntimeState(),
        "slack",
      );
      await subscriptions.set(SLACK_THREAD, {
        subscribedAt: new Date().toISOString(),
        routingMode: "mention-required",
      });
      await MockChatSdk.instances[0]?.handlers.subscribedMessages[0]?.(
        thread,
        latest,
        {
          skipped: messages,
          totalSinceLastHandler: messages.length + 1,
        },
      );
      return thread;
    };

    it("answers a mention that waited behind a message without one", async () => {
      const thread = await endTurn([mention], chatter);
      expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
      const [input] = suite.agentService.chat.mock.calls[0] ?? [];
      expect(input).toContain("@brain which one?");
      expect(input).toContain("Message to answer:\nThe blue one, I think");
      // It was mentioned, so it does not ask for a mention.
      expect(thread.post.mock.calls).toEqual([
        [{ markdown: "Agent response text." }],
      ]);
    });

    it("answers a mention that waited behind another bot's message", async () => {
      await endTurn([mention], { ...chatter, author: bot });
      expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe(
        "@brain which one?",
      );
    });

    describe("runs the turn as the person who mentioned it", () => {
      const person = (
        userId: string,
        fullName: string,
      ): MockMessage["author"] => ({
        ...createMessage().author,
        userId,
        userName: fullName.toLowerCase(),
        fullName,
      });
      const guest = person("U-GUEST", "Gil");
      const admin = person("U-ADMIN", "Ada");
      const other = person("U-OTHER", "Oz");
      const request = "@brain publish my draft";
      const upload = (): NonNullable<MockMessage["attachments"]>[number] & {
        fetchData: ReturnType<typeof mock>;
      } => ({
        name: "notes.md",
        mimeType: "text/markdown",
        size: 7,
        fetchData: mock(() => Promise.resolve(Buffer.from("# Notes"))),
      });
      const givenLevels = (): void =>
        suite.harness.setPermissionService(
          new PermissionService({
            rules: [
              { pattern: "slack:U-ADMIN", level: "admin" },
              { pattern: "slack:U-OTHER", level: "trusted" },
            ],
          }),
        );
      const turn = (): {
        input: string;
        level: unknown;
        actor: unknown;
        source: unknown;
        attachments: unknown;
      } => {
        expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
        const [input, , context] = suite.agentService.chat.mock.calls[0] ?? [];
        return {
          input: input ?? "",
          level: context?.userPermissionLevel,
          actor: context?.actor,
          source: context?.source,
          attachments: context?.attachments,
        };
      };
      const saidBy = (author: MockMessage["author"]): unknown =>
        expect.objectContaining({ username: author.userName });

      it("when an admin writes an ordinary line after a guest's mention", async () => {
        givenLevels();
        const file = upload();
        await endTurn([{ ...mention, author: guest, text: request }], {
          ...chatter,
          author: admin,
          attachments: [file],
        });
        const { input, level, actor, source, attachments } = turn();
        expect(level).toBe("public");
        expect(actor).toEqual(saidBy(guest));
        expect(source).toMatchObject({ messageId: "17.02" });
        expect(input).toContain(`Message to answer:\n${request}`);
        expect(input).toContain("- Ada: The blue one, I think");
        expect(file.fetchData).not.toHaveBeenCalled();
        expect(attachments).toBeUndefined();
      });

      it("when a guest writes an ordinary line after an admin's mention", async () => {
        givenLevels();
        const file = upload();
        await endTurn(
          [{ ...mention, author: admin, text: request, attachments: [file] }],
          { ...chatter, author: guest },
        );
        const { input, level, actor, attachments } = turn();
        expect(level).toBe("admin");
        expect(actor).toEqual(saidBy(admin));
        expect(input).toContain(`Message to answer:\n${request}`);
        expect(input).toContain("- Gil: The blue one, I think");
        expect(file.fetchData).toHaveBeenCalledTimes(1);
        expect(attachments).toHaveLength(1);
      });

      it("when two people mention it: each in a turn of their own", async () => {
        givenLevels();
        await install();
        const thread = givenThread({ id: SLACK_THREAD });
        thread.isSubscribed.mockResolvedValue(true);
        await createThreadSubscriptionStore(
          suite.harness.getMockShell().getRuntimeState(),
          "slack",
        ).set(SLACK_THREAD, {
          subscribedAt: new Date().toISOString(),
          routingMode: "mention-required",
        });
        await queue({
          ...mention,
          id: "17.01",
          threadId: SLACK_THREAD,
          author: admin,
          text: "@brain list all",
        });
        await queue({
          ...mention,
          threadId: SLACK_THREAD,
          author: guest,
          text: request,
        });
        await queue({ ...chatter, threadId: SLACK_THREAD, author: other });
        expect(marked()).toEqual(["17.01", "17.02"]);

        // Who still waits while each turn runs.
        const unmarked: unknown[][] = [];
        suite.agentService.chat.mockImplementation(async () => {
          await settle();
          unmarked.push(
            (lastAdapter.slack?.removeReaction.mock.calls ?? []).map(
              ([, id]) => id,
            ),
          );
          return {
            text: "Agent response text.",
            usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
          };
        });
        await drainTurns(thread);

        const turns = suite.agentService.chat.mock.calls.map(
          ([input, , context]) => ({
            input,
            level: context?.userPermissionLevel,
            actor: context?.actor,
          }),
        );
        expect<unknown>(turns).toEqual([
          { input: "@brain list all", level: "admin", actor: saidBy(admin) },
          {
            input: expect.stringContaining(`Message to answer:\n${request}`),
            level: "public",
            actor: saidBy(guest),
          },
        ]);
        expect(turns[1]?.input).toContain("- Oz: The blue one, I think");
        expect(turns[1]?.input).not.toContain("list all");
        expect(unmarked).toEqual([["17.01"], ["17.01", "17.02"]]);
      });

      it("in a channel it does not follow yet", async () => {
        givenLevels();
        await install();
        await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
          givenThread({ id: SLACK_THREAD }),
          { ...chatter, author: admin },
          {
            skipped: [{ ...mention, author: guest, text: request }],
            totalSinceLastHandler: 2,
          },
        );
        expect(turn()).toMatchObject({
          level: "public",
          actor: saidBy(guest),
        });
      });

      it("each in a turn of their own where no mention is needed too", async () => {
        givenLevels();
        await install({ requireMention: false });
        const thread = givenThread({ id: SLACK_THREAD });
        const threadId = SLACK_THREAD;
        await queue({ ...mention, threadId, author: guest, text: request });
        await queue({ ...chatter, threadId, author: admin });
        await queue({ ...chatter, id: "17.04", threadId, author: admin });
        await drainTurns(thread, "mentions");
        expect(
          suite.agentService.chat.mock.calls.map(([input, , context]) => [
            input,
            context?.userPermissionLevel,
          ]),
        ).toEqual([
          [request, "public"],
          [
            expect.stringContaining(
              "Message to answer:\nThe blue one, I think",
            ),
            "admin",
          ],
        ]);
      });
    });

    it("stays silent when none of the messages mentions it", async () => {
      await endTurn([chatter], { ...chatter, id: "17.04" });
      expect(suite.agentService.chat).not.toHaveBeenCalled();
    });
  });
});

describe("the real Chat SDK", () => {
  it("runs the turns the senders were shown", async () => {
    const child = Bun.spawn(
      [process.execPath, join(import.meta.dir, "fixtures/waiting-messages.ts")],
      { stdout: "pipe", stderr: "inherit" },
    );
    const result = await new Response(child.stdout).json();
    expect(await child.exited).toBe(0);
    // The last five share the next turn; the first is the one told.
    expect(result.full.turns).toEqual([["turn-1"], ["b", "c", "d", "e", "f"]]);
    expect(result.full.seen.sort()).toEqual(
      [
        ...["a", "b", "c", "d", "e", "f"].flatMap((id) => [`+${id}`, `-${id}`]),
        "!a",
      ].sort(),
    );
    expect(result.expired.turns).toEqual([["turn-2"], ["fresh"]]);
    expect(result.expired.seen.sort()).toEqual(
      ["+late", "+fresh", "-late", "-fresh", "!late"].sort(),
    );
    // One turn each, the first person's follow-up in theirs.
    expect(result.people.turns).toEqual([
      ["turn-3"],
      ["ada-1", "ada-2"],
      ["gil"],
    ]);
    // Neither the message taken on elsewhere nor the waiting one got a turn.
    expect(result.stopped.turns).toEqual([["turn-4"]]);
    expect(result.stopped.seen).toEqual(["+waiting", "!waiting", "-waiting"]);
  });
});
