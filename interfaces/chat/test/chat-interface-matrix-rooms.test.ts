import { describe, expect, it, mock, type Mock } from "bun:test";
import type { ChatInterfaceInstance } from "./harness/chat-interface-harness";
import {
  MockChatSdk,
  authState,
  baseMatrixConfig,
  createChatPlugin,
  createMatrixAdapterMock,
  createMessage,
  lastAdapter,
  setupChatInterfaceTest,
  type MatrixAdapterFactoryConfig,
  type MockMessage,
} from "./harness/chat-interface-harness";
import { ROOM, matrixRoom } from "./harness/matrix-room";

const BOT = baseMatrixConfig.userId;
const MIRA = "@mira:brain.example.com";
const JO = "@jo:brain.example.com";
const STRANGER = "@sam:elsewhere.example";

function from(userId: string, text: string, isMention = false): MockMessage {
  return createMessage({
    text,
    threadId: ROOM,
    isMention,
    author: {
      userId,
      userName: "someone",
      fullName: "Someone",
      isBot: "unknown",
      isMe: false,
    },
  });
}

describe("ChatInterface in Matrix rooms", () => {
  const suite = setupChatInterfaceTest();

  function matrixPlugin(
    config: Partial<typeof baseMatrixConfig> = {},
  ): ChatInterfaceInstance {
    authState.resolveIdentityAccess = mock(async ({ subject }) =>
      subject === MIRA || subject === JO
        ? {
            state: "resolved" as const,
            principal: {
              userId: subject,
              personId: subject,
              displayName: subject,
              role: "trusted" as const,
              status: "active" as const,
              permissionLevel: "trusted" as const,
              isAnchor: false,
            },
          }
        : { state: "unbound" as const },
    );
    return createChatPlugin(
      { adapters: { matrix: { ...baseMatrixConfig, ...config } } },
      () => {
        const resolver = authState.resolveIdentityAccess;
        return resolver ? { resolveIdentityAccess: resolver } : undefined;
      },
      {
        fetch: async (): Promise<Response> =>
          Response.json({ access_token: "t" }),
      },
    );
  }

  function sdk(): MockChatSdk {
    const app = MockChatSdk.instances[0];
    if (!app) throw new Error("No chat app");
    return app;
  }

  function adapterConfig(): MatrixAdapterFactoryConfig {
    const config = createMatrixAdapterMock.mock.calls[0]?.[0];
    if (!config) throw new Error("No Matrix adapter was made");
    return config;
  }

  it("takes a room for a direct chat by who is in it", async () => {
    await suite.harness.installPlugin(matrixPlugin());
    const isDirect = adapterConfig().isDirect;
    if (!isDirect) throw new Error("The adapter is not told what is direct");

    expect(isDirect({ memberCount: 2, memberIDs: [BOT, MIRA] })).toBe(true);
    // The bot has not loaded the other member yet.
    expect(isDirect({ memberCount: 2, memberIDs: [BOT] })).toBe(true);
    expect(isDirect({ memberCount: 3, memberIDs: [BOT, MIRA] })).toBe(false);
    // The room a brain keeps for a peer.
    expect(
      isDirect({
        memberCount: 2,
        memberIDs: [BOT, "@_brain:peer.example.com"],
      }),
    ).toBe(false);
  });

  it("names its sources in the answer, not in a message of their own", async () => {
    suite.agentService.chat.mockResolvedValueOnce({
      text: "At Marrow Quay.",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      cards: [
        {
          kind: "sources",
          id: "sources",
          sources: [
            { id: "1", source: "note/festival", title: "Festival programme" },
            { id: "2", source: "note/quay" },
          ],
        },
      ],
    });
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, JO]);

    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Where?", true));

    expect(thread.post).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(thread.post.mock.calls)).toContain(
      "At Marrow Quay.\\n\\nSources: Festival programme, note/quay",
    );
  });

  it("answers only what is meant for it among more people", async () => {
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, JO]);

    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Plans?", true));
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    // Not subscribed, so the next message is not taken for its own.
    expect(thread.subscribe).not.toHaveBeenCalled();

    for (const { pattern, handler } of sdk().handlers.messagePatterns) {
      const message = from(JO, "Mira, did you call the ferry company?");
      if (pattern.test(message.text)) await handler(thread, message);
    }
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(thread.post).toHaveBeenCalledTimes(1);
  });

  it("says once that it needs a mention after a private chat gains a member", async () => {
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA]);
    const alone = { ...room.thread, isDM: true };
    await sdk().handlers.directMessages[0]?.(
      alone,
      from(MIRA, "Plans?"),
      alone,
    );
    expect(alone.subscribe).toHaveBeenCalledTimes(1);

    room.invite(JO);
    const answer = sdk().handlers.subscribedMessages[0];
    if (!answer) throw new Error("No subscribed handler");
    room.thread.post.mockClear();
    await answer(room.thread, from(MIRA, "And the budget?"));
    await answer(room.thread, from(JO, "Lunch, Mira?"));

    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(room.thread.post).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(room.thread.post.mock.calls)).toContain(
      "Mention me if you need me",
    );

    await answer(room.thread, from(MIRA, "And the budget?", true));
    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
  });

  it("says so again when it was a private chat in between", async () => {
    await suite.harness.installPlugin(matrixPlugin());
    const room = matrixRoom([MIRA]);
    const alone = { ...room.thread, isDM: true };
    const { directMessages, subscribedMessages } = sdk().handlers;
    room.invite(JO);
    for (const time of [1, 2]) {
      await directMessages[0]?.(alone, from(MIRA, "Plans?"), alone);
      room.thread.post.mockClear();
      await subscribedMessages[0]?.(room.thread, from(JO, "Lunch, Mira?"));
      await subscribedMessages[0]?.(room.thread, from(JO, "Or dinner?"));

      expect(suite.agentService.chat).toHaveBeenCalledTimes(time);
      expect(room.thread.post).toHaveBeenCalledTimes(1);
    }
  });

  it("stops typing once it has answered, or could not", async () => {
    await suite.harness.installPlugin(matrixPlugin());
    const { thread, sendTyping } = matrixRoom([MIRA]);
    const order: string[] = [];
    thread.startTyping.mockImplementation(async () => {
      order.push("typing");
    });
    const post = thread.post.getMockImplementation();
    if (!post) throw new Error("The thread cannot post");
    thread.post.mockImplementation((message) => {
      order.push("answer");
      return post(message);
    });
    sendTyping.mockImplementation(async (_room, typing) => {
      order.push(typing ? "typing" : "still");
    });

    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Plans?", true));
    expect(order).toEqual(["typing", "answer", "still"]);

    suite.agentService.chat.mockRejectedValueOnce(new Error("no model"));
    order.length = 0;
    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Plans?", true));
    expect(order).toEqual(["typing", "answer", "still"]);
  });

  it("joins the room a teammate invites it to, and nobody else's", async () => {
    await suite.harness.installPlugin(matrixPlugin({ allowDMs: false }));
    const accept = adapterConfig().inviteAutoJoin?.accept;
    if (!accept) throw new Error("No invitation is decided on");
    const invited = (inviter: string, isDirect = false): Promise<boolean> =>
      accept({ roomID: "!new:brain.example.com", inviter, isDirect });

    expect(await invited(JO)).toBe(true);
    expect(await invited(STRANGER)).toBe(false);
    expect(await invited("@unlinked:brain.example.com")).toBe(false);
    // Direct messages stay off for a teammate too.
    expect(await invited(JO, true)).toBe(false);
  });

  describe("when joining a room said to be for two fails", () => {
    const ID = "!room:brain.example.com";
    /** The bot could not join, and is in these rooms after all. */
    async function refused(
      joined: string[],
      others: string[],
    ): Promise<{
      hooks: NonNullable<MatrixAdapterFactoryConfig["inviteAutoJoin"]>;
      leave: Mock<(roomId: string) => Promise<unknown>>;
      sendStateEvent: ReturnType<typeof matrixRoom>["sendStateEvent"];
    }> {
      await suite.harness.installPlugin(matrixPlugin());
      const { client, sendStateEvent } = matrixRoom(others, { botPower: 100 });
      const leave = mock((_roomId: string) => Promise.resolve({}));
      if (!lastAdapter.matrix) throw new Error("No Matrix adapter");
      Object.assign(lastAdapter.matrix, {
        getClient: () => ({
          ...client,
          leave,
          getJoinedRooms: (): Promise<{ joined_rooms: string[] }> =>
            Promise.resolve({ joined_rooms: joined }),
        }),
      });
      const hooks = adapterConfig().inviteAutoJoin;
      if (!hooks?.accept) throw new Error("No invitation is decided on");
      await hooks.accept({ roomID: ID, inviter: STRANGER, isDirect: true });
      await hooks.failed?.(ID);
      return { hooks, leave, sendStateEvent };
    }

    it("stays in it once a teammate brings it in among more people", async () => {
      const { hooks, leave, sendStateEvent } = await refused([], [MIRA, JO]);
      expect(leave).not.toHaveBeenCalled();
      expect(sendStateEvent).not.toHaveBeenCalled();

      await hooks.accept?.({ roomID: ID, inviter: MIRA, isDirect: false });
      await hooks.joined?.(ID);
      expect(leave).not.toHaveBeenCalled();
      expect(sendStateEvent).toHaveBeenCalledTimes(1);
    });

    it("leaves it when it is in there after all, among more people", async () => {
      const { leave, sendStateEvent } = await refused([ID], [STRANGER, JO]);
      expect(leave.mock.calls).toEqual([[ID]]);
      expect(sendStateEvent).not.toHaveBeenCalled();
    });

    it("limits what newcomers can read when it is in there after all", async () => {
      const { leave, sendStateEvent } = await refused([ID], [STRANGER]);
      expect(leave).not.toHaveBeenCalled();
      expect(sendStateEvent).toHaveBeenCalledTimes(1);
    });
  });

  it("limits what newcomers can read on joining, on starting and before answering", async () => {
    const { thread, client, sendStateEvent } = matrixRoom([MIRA], {
      botPower: 100,
    });
    const limited: Parameters<typeof client.sendStateEvent> = [
      "!room:brain.example.com",
      "m.room.history_visibility",
      { history_visibility: "invited" },
      "",
    ];
    await suite.harness.installPlugin(matrixPlugin());
    if (!lastAdapter.matrix) throw new Error("No Matrix adapter");
    Object.assign(lastAdapter.matrix, { getClient: () => client });

    await adapterConfig().inviteAutoJoin?.joined?.("!room:brain.example.com");
    expect(sendStateEvent.mock.calls).toEqual([limited]);

    sendStateEvent.mockClear();
    const daemon = suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0];
    if (!daemon) throw new Error("No chat daemon");
    await daemon.daemon.start();
    // The brain does not wait for it to start chatting.
    await Bun.sleep(0);
    expect(sendStateEvent.mock.calls).toEqual([limited]);

    sendStateEvent.mockClear();
    let limitedFirst = false;
    suite.agentService.chat.mockImplementationOnce(async () => {
      limitedFirst = sendStateEvent.mock.calls.length > 0;
      return {
        text: "Plans.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      };
    });
    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Plans?", true));
    expect(limitedFirst).toBe(true);
  });

  it("answers where it could not limit the history", async () => {
    const { thread, sendStateEvent } = matrixRoom([MIRA], { botPower: 100 });
    sendStateEvent.mockImplementation(async () => {
      throw new Error("M_FORBIDDEN");
    });
    await suite.harness.installPlugin(matrixPlugin());

    await sdk().handlers.mentions[0]?.(thread, from(MIRA, "Plans?", true));

    expect(thread.post).toHaveBeenCalledTimes(1);
  });
});
