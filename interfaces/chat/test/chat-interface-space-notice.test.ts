import { describe, expect, it, mock } from "bun:test";
import {
  spaceNoticeActionContract,
  spaceNoticeContract,
  type SpaceNoticeRequest,
} from "@brains/contracts";
import { PermissionService } from "@brains/plugins/test";
import {
  MockChatSdk,
  authState,
  said,
  type MockSaidMessage,
  baseMatrixConfig,
  createChatPlugin,
  createPlugin,
  createThread,
  setupChatInterfaceTest,
  stubFetch,
} from "./harness/chat-interface-harness";

type PermissionConfig = ConstructorParameters<typeof PermissionService>[0];

const CHANNEL = "discord:guild-123:channel-123";

const request: SpaceNoticeRequest = {
  channelId: CHANNEL,
  interfaceType: "discord",
  title: "Added to Tasks",
  lines: ["Send INC the proposal · Jo", "Book the venue"],
  actions: [
    { label: "Undo: Send INC the proposal", value: "card-1" },
    { label: "Undo: Book the venue", value: "card-2" },
  ],
  reactions: [
    { messageId: "message-12", emoji: "📌" },
    { messageId: "message-14", emoji: "📌" },
  ],
};

/** A channel whose history the bot may not read. */
async function* refused(): AsyncGenerator<MockSaidMessage> {
  yield await Promise.reject(new Error("Missing Access"));
}

describe("ChatInterface space notices", () => {
  const suite = setupChatInterfaceTest();

  it("posts the notice into the space with a button per action and pins its messages", async () => {
    const fetched = mock(
      (_input: string | URL | Request, _init?: RequestInit) =>
        Promise.resolve(new Response(null, { status: 204 })),
    );
    stubFetch(fetched);
    await suite.harness.installPlugin(createPlugin());

    const response = await suite.harness.sendMessage(
      spaceNoticeContract.name,
      request,
      "conversation-memory",
    );

    const channel = MockChatSdk.instances[0]?.channels.get(CHANNEL);
    expect(channel?.post).toHaveBeenCalledWith({
      card: {
        type: "card",
        title: "Added to Tasks",
        children: [
          { type: "text", content: "Send INC the proposal · Jo" },
          { type: "text", content: "Book the venue" },
          {
            type: "actions",
            children: [
              {
                type: "button",
                id: "chat.space-notice",
                label: "Undo: Send INC the proposal",
                value: "card-1",
              },
              {
                type: "button",
                id: "chat.space-notice",
                label: "Undo: Book the venue",
                value: "card-2",
              },
            ],
          },
        ],
      },
    });
    expect(response).toEqual({ messageId: "posted-1" });
    const pinned = fetched.mock.calls.map(([input, init]) => [
      String(input),
      init?.method,
    ]);
    expect(pinned).toEqual([
      [
        `https://discord.com/api/v10/channels/channel-123/messages/message-12/reactions/${encodeURIComponent("📌")}/@me`,
        "PUT",
      ],
      [
        `https://discord.com/api/v10/channels/channel-123/messages/message-14/reactions/${encodeURIComponent("📌")}/@me`,
        "PUT",
      ],
    ]);
  });

  it("posts it as a message in Matrix, which shows no cards", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const channelId = "matrix:!room";
    await suite.harness.sendMessage(
      spaceNoticeContract.name,
      { ...request, interfaceType: "matrix", channelId },
      "conversation-memory",
    );
    const channel = MockChatSdk.instances[0]?.channels.get(channelId);
    expect(channel?.post).toHaveBeenCalledWith({
      markdown:
        "**Added to Tasks**\n- Send INC the proposal · Jo\n- Book the venue",
    });
  });

  describe("that an earlier try may have posted", () => {
    const AT = "2026-10-23T10:00:00.000Z";
    const tried = {
      at: AT,
      posts: [{ title: request.title, lines: request.lines }],
    };
    /** The notice as Discord gives it back: all of it in the embed. */
    const posted: MockSaidMessage = {
      id: "posted-before",
      text: "",
      raw: {
        embeds: [
          {
            title: "Added to Tasks",
            description: "Send INC the proposal · Jo\n\nBook the venue",
          },
        ],
      },
      author: { isMe: true },
      metadata: { dateSent: new Date("2026-10-23T10:00:01.000Z") },
    };

    /** Ask again for a notice in a channel where this was said. */
    async function again(
      history: AsyncIterable<MockSaidMessage>,
      asked: SpaceNoticeRequest = { ...request, tried },
    ): Promise<{ answer: unknown; posts: number }> {
      stubFetch(mock(async () => new Response(null, { status: 204 })));
      await suite.harness.installPlugin(
        asked.interfaceType === "matrix"
          ? createChatPlugin({ adapters: { matrix: baseMatrixConfig } })
          : createPlugin(),
      );
      const channel = MockChatSdk.instances[0]?.channel(asked.channelId);
      if (!channel) throw new Error("The chat app is not built");
      channel.messages = history;
      const answer = await suite.harness
        .sendMessage(spaceNoticeContract.name, asked, "conversation-memory")
        .catch(() => undefined);
      return { answer, posts: channel.post.mock.calls.length };
    }

    it("is not posted twice when it is there", async () => {
      const chatter = {
        ...posted,
        id: "answer",
        raw: { content: "Book the venue? Done." },
      };
      expect(await again(said([chatter, posted]))).toEqual({
        answer: { messageId: "posted-before" },
        posts: 0,
      });
    });

    it("is found in what Slack makes of it", async () => {
      const lines = ["Ship R&D notes 🎉 to example.com · due 28 Oct"];
      const slack = {
        ...posted,
        raw: {
          text: "*Added to Tasks*\nShip R&amp;D notes :tada: to <http://example.com|example.com> · due 28 Oct",
        },
      };
      const asked = {
        ...request,
        lines,
        tried: { at: AT, posts: [{ title: request.title, lines }] },
      };
      expect((await again(said([slack]), asked)).posts).toBe(0);
    });

    it.each<[string, MockSaidMessage[]]>([
      ["nothing was said", []],
      ["someone else said it", [{ ...posted, author: { isMe: false } }]],
      [
        "the bot said it before that try",
        [
          {
            ...posted,
            metadata: { dateSent: new Date("2026-10-23T09:00:00.000Z") },
          },
        ],
      ],
      [
        "the bot posted another notice",
        [{ ...posted, raw: { embeds: [{ title: "Added to Tasks" }] } }],
      ],
    ])("is posted when %s", async (_case, history) => {
      expect((await again(said(history))).posts).toBe(1);
    });

    const unreadable: MockSaidMessage = {
      ...posted,
      text: "** Unable to decrypt **",
      raw: { isDecryptionFailure: (): boolean => true },
    };
    const matrix: SpaceNoticeRequest = {
      ...request,
      interfaceType: "matrix",
      channelId: "matrix:!room",
      tried,
    };

    it("waits while the bot cannot read what it said since", async () => {
      expect(await again(said([unreadable]), matrix)).toEqual({
        answer: undefined,
        posts: 0,
      });
    });

    it("waits while the channel cannot be read", async () => {
      expect((await again(refused())).posts).toBe(0);
    });

    it("is posted all the same when a person asks", async () => {
      const asked = { ...tried, postIfUnsure: true };
      expect(
        (await again(said([unreadable]), { ...matrix, tried: asked })).posts,
      ).toBe(1);
    });
  });

  it("refuses a request that is not a space notice", async () => {
    await suite.harness.installPlugin(createPlugin());

    const response = await suite.harness.sendMessage(
      spaceNoticeContract.name,
      { channelId: CHANNEL },
      "conversation-memory",
    );

    expect(response).toBeUndefined();
    expect(MockChatSdk.instances[0]?.channels.get(CHANNEL)).toBeUndefined();
  });

  describe("a click on a notice's button", () => {
    const space = createThread({ id: CHANNEL, channelId: CHANNEL });

    /** What the clicker's Discord account is linked to in the brain. */
    function clickerIs(level: "admin" | "trusted" | "public"): void {
      authState.resolveIdentityAccess = mock(async () => ({
        state: "resolved" as const,
        principal: {
          userId: "usr_mira",
          personId: "usr_mira",
          displayName: "Mira",
          role: level,
          status: "active" as const,
          permissionLevel: level,
          isAnchor: false,
        },
      }));
    }

    async function click(): Promise<ReturnType<typeof mock>> {
      const editMessage = mock(() => Promise.resolve({}));
      const handler = MockChatSdk.instances[0]?.handlers.actions.find(
        ({ actionIds }) => actionIds === "chat.space-notice",
      )?.handler;
      await handler?.({
        actionId: "chat.space-notice",
        adapter: { name: "discord", editMessage },
        messageId: "notice-1",
        openModal: mock(() => Promise.resolve(undefined)),
        raw: {},
        thread: space,
        threadId: space.id,
        user: {
          userId: "user-789",
          userName: "mira",
          fullName: "Mira Ops",
          isBot: false,
          isMe: false,
        },
        value: "card-1",
      });
      return editMessage;
    }

    it("goes to the notice's poster, and the notice is edited to its answer", async () => {
      clickerIs("trusted");
      await suite.harness.installPlugin(createPlugin());
      // Another plugin's notices share the channel; it passes on this one.
      suite.harness.subscribe(spaceNoticeActionContract.name, () => ({
        success: true,
        data: null,
      }));
      const answer = mock(() => ({
        success: true,
        data: {
          title: "Added to Tasks",
          lines: ["~~Send INC the proposal~~ · removed by Mira Ops"],
          actions: [],
        },
      }));
      suite.harness.subscribe(spaceNoticeActionContract.name, answer);

      const editMessage = await click();

      expect(answer).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: {
            conversationId: `discord-${CHANNEL}`,
            noticeMessageId: "notice-1",
            value: "card-1",
            by: "Mira Ops",
          },
        }),
      );
      expect(editMessage).toHaveBeenCalledWith(CHANNEL, "notice-1", {
        card: {
          type: "card",
          title: "Added to Tasks",
          children: [
            {
              type: "text",
              content: "~~Send INC the proposal~~ · removed by Mira Ops",
            },
          ],
        },
      });
    });

    for (const [who, config] of [
      ["in `admins`", { admins: ["discord:user-789"] }],
      ["in `trusted`", { trusted: ["discord:user-789"] }],
      ["in `anchors`", { anchors: ["discord:user-789"] }],
      [
        "by a trusted pattern",
        { rules: [{ pattern: "discord:user-*", level: "trusted" }] },
      ],
    ] satisfies [string, PermissionConfig][]) {
      it(`counts for an account without a person that the configuration names ${who}`, async () => {
        suite.harness.setPermissionService(new PermissionService(config));
        await suite.harness.installPlugin(createPlugin());
        const answer = mock(() => ({
          success: true,
          data: { title: "Added to Tasks", lines: ["Gone"], actions: [] },
        }));
        suite.harness.subscribe(spaceNoticeActionContract.name, answer);
        space.post.mockClear();

        const editMessage = await click();

        expect(answer).toHaveBeenCalledTimes(1);
        expect(editMessage).toHaveBeenCalledTimes(1);
        expect(space.post).not.toHaveBeenCalled();
      });
    }

    describe("by someone who is not on the team", () => {
      const refusal = "Only team members can undo a record.";

      /** Clicks, and says who heard of it and what the channel read. */
      const outcome = async (): Promise<{
        asked: number;
        edited: number;
        posted: unknown[][];
      }> => {
        await suite.harness.installPlugin(createPlugin());
        const answer = mock(() => ({ success: true, data: null }));
        suite.harness.subscribe(spaceNoticeActionContract.name, answer);
        space.post.mockClear();
        const editMessage = await click();
        return {
          asked: answer.mock.calls.length,
          edited: editMessage.mock.calls.length,
          posted: space.post.mock.calls,
        };
      };
      const nothingButTheReply = {
        asked: 0,
        edited: 0,
        posted: [
          [
            {
              card: {
                type: "card",
                title: "Undo not available",
                children: [{ type: "text", content: refusal }],
              },
              fallbackText: refusal,
            },
          ],
        ],
      };

      it("changes nothing for an account trusted only because it writes in the space", async () => {
        const permissions = new PermissionService(
          {},
          { spaces: ["discord:channel-123"] },
        );
        expect(
          permissions.determineUserLevel("discord", "user-789", {
            channelId: "channel-123",
          }),
        ).toBe("trusted");
        suite.harness.setPermissionService(permissions);
        expect(await outcome()).toEqual(nothingButTheReply);
      });

      it("changes nothing for a person at the Public level", async () => {
        clickerIs("public");
        expect(await outcome()).toEqual(nothingButTheReply);
      });
    });

    it("leaves the notice alone when no plugin answers for it", async () => {
      clickerIs("trusted");
      await suite.harness.installPlugin(createPlugin());

      const editMessage = await click();

      expect(editMessage).not.toHaveBeenCalled();
    });
  });
});
