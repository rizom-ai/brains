import { describe, expect, it } from "bun:test";
import {
  matrixBotCredentialsContract,
  matrixEncryptContract,
} from "@brains/contracts";
import { chatConfigFromEnv } from "../src/config-from-env";
import { chatConfigSchema } from "../src/config";
import { toPlatformPostOutput } from "../src/chat-output";
import { toPlatformText } from "../src/chat-platform";
import {
  getPermissionContext,
  isAllowedChannel,
  shouldRouteChatMessage,
} from "../src/discord-routing";
import {
  MockChatSdk,
  baseMatrixConfig,
  createChatPlugin,
  createMatrixAdapterMock,
  createMessage,
  createThread,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";

const ROOM_ID = "!room:brain.example.com";

/** A homeserver that accepts the bot's login, for daemons that check it first. */
const loginAccepted = {
  fetch: async (): Promise<Response> => Response.json({ access_token: "t" }),
};
const ROOM_THREAD_ID = `matrix:${encodeURIComponent(ROOM_ID)}`;

describe("Matrix in the chat interface", () => {
  const suite = setupChatInterfaceTest();

  it("creates the Matrix adapter with the bot's password login", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );

    expect(createMatrixAdapterMock).toHaveBeenCalledWith({
      baseURL: "https://brain.example.com",
      auth: {
        type: "password",
        username: "_brain",
        password: "matrix-bot-password",
        userID: "@_brain:brain.example.com",
      },
      userName: "brain",
      inviteAutoJoin: {
        accept: expect.any(Function),
        joined: expect.any(Function),
        failed: expect.any(Function),
      },
      annotate: expect.any(Function),
      isDirect: expect.any(Function),
      encryption: expect.any(Function),
      media: {
        download: expect.any(Function),
        encrypt: expect.any(Function),
      },
      matrixSDKLogLevel: "warn",
    });
    expect(MockChatSdk.instances[0]?.config.adapters).toMatchObject({
      matrix: expect.objectContaining({ name: "matrix" }),
    });
    expect(
      suite.harness.getMockShell().getDaemonRegistry().getByPlugin("chat"),
    ).toHaveLength(1);
  });

  it("declines direct invites when DMs are off", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({
        adapters: { matrix: { ...baseMatrixConfig, allowDMs: false } },
      }),
    );
    const accept =
      createMatrixAdapterMock.mock.calls[0]?.[0].inviteAutoJoin?.accept;

    expect(
      await accept?.({
        roomID: "!dm:brain.example.com",
        inviter: "@alice:other.example",
        isDirect: true,
      }),
    ).toBe(false);
  });

  it("starts the Chat SDK app, which starts Matrix sync, when the daemon starts", async () => {
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: baseMatrixConfig } },
        undefined,
        loginAccepted,
      ),
    );
    const daemon = suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0];

    await daemon?.daemon.start();

    expect(MockChatSdk.instances[0]?.initialize).toHaveBeenCalledTimes(1);
    expect(await daemon?.daemon.healthCheck?.()).toMatchObject({
      status: "healthy",
    });
  });

  it("registers a matrix channel that delivers on its own", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    await suite.harness.finalizeRegistration();
    const channels = suite.harness.getMockShell().getChannelRegistry();

    expect(channels.listDescriptors()).toEqual([
      {
        type: "matrix",
        displayName: "Matrix",
        subjectLabel: "Matrix user ID",
        subjectPattern: {
          source: "^@[a-z0-9._=/+-]+:[A-Za-z0-9.-]+(:[0-9]+)?$",
        },
      },
    ]);
    expect(channels.getDeliveryProvider("matrix")).toBeDefined();
  });

  it("delivers through the homeserver, in the worker too", async () => {
    const requests: string[] = [];
    const fetchFn = async (
      input: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      requests.push(
        `${init?.method ?? "GET"} ${decodeURIComponent(url.pathname)}`,
      );
      if (url.pathname.endsWith("/login")) {
        return Response.json({ access_token: "token" });
      }
      if (url.pathname.endsWith("/m.direct") && init?.method !== "PUT") {
        return Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
      }
      if (url.pathname.endsWith("/joined_rooms")) {
        return Response.json({ joined_rooms: [] });
      }
      if (url.pathname.endsWith("/createRoom")) {
        return Response.json({ room_id: "!dm:brain.example.com" });
      }
      if (url.pathname.includes("/send/")) {
        return Response.json({ event_id: "$sent" });
      }
      if (url.pathname.includes("/state/m.room.encryption")) {
        return Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
      }
      return Response.json({});
    };
    const plugin = createChatPlugin(
      { adapters: { matrix: baseMatrixConfig } },
      undefined,
      { fetch: fetchFn },
    );
    await plugin.registerChannelsForExecution(suite.harness.getMockShell(), {
      executionOnly: true,
    });
    const channels = suite.harness.getMockShell().getChannelRegistry();
    channels.finalize();
    const provider = channels.getDeliveryProvider("matrix");

    expect(await provider?.isAvailable()).toBe(true);
    expect(
      await provider?.send({
        recipient: "@alice:other.example",
        subject: "Your invitation",
        text: "Open the link.",
        idempotencyKey: "delivery-1",
      }),
    ).toEqual({ status: "sent", providerDeliveryId: "$sent" });
    expect(requests).toEqual([
      "POST /_matrix/client/v3/login",
      "GET /_matrix/client/v3/user/@_brain:brain.example.com/account_data/m.direct",
      "GET /_matrix/client/v3/joined_rooms",
      "POST /_matrix/client/v3/createRoom",
      "GET /_matrix/client/v3/user/@_brain:brain.example.com/account_data/m.direct",
      "PUT /_matrix/client/v3/user/@_brain:brain.example.com/account_data/m.direct",
      "GET /_matrix/client/v3/rooms/!dm:brain.example.com/state/m.room.encryption/",
      "PUT /_matrix/client/v3/rooms/!dm:brain.example.com/send/m.room.message/delivery-1",
    ]);
    expect(MockChatSdk.instances).toHaveLength(0);
  });

  it("routes a Matrix DM and replies with Markdown", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const chat = MockChatSdk.instances[0];
    const thread = createThread({
      id: ROOM_THREAD_ID,
      channelId: ROOM_THREAD_ID,
      isDM: true,
      adapter: { name: "matrix" },
    });

    await chat?.handlers.directMessages[0]?.(
      thread,
      createMessage({ text: "Hello brain", isMention: false }),
      thread,
    );

    expect(suite.agentService.chat).toHaveBeenCalledWith(
      "Hello brain",
      `matrix-${ROOM_THREAD_ID}`,
      expect.objectContaining({
        interfaceType: "matrix",
        channelId: ROOM_THREAD_ID,
      }),
    );
    expect(thread.post).toHaveBeenCalledWith({
      markdown: "Agent response text.",
    });
  });
});

describe("A peer brain's bot in a shared room", () => {
  const suite = setupChatInterfaceTest();
  const peerBot = {
    userId: "@_brain:peer.example.com",
    userName: "_brain",
    fullName: "Peer brain",
    isBot: "unknown" as const,
    isMe: false,
  };

  it("is answered when it mentions this brain, and not for what it says after", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const chat = MockChatSdk.instances[0];
    const room = createThread({
      id: ROOM_THREAD_ID,
      channelId: ROOM_THREAD_ID,
      isDM: false,
      adapter: { name: "matrix" },
    });

    await chat?.handlers.mentions[0]?.(
      room,
      createMessage({ text: "@brain what do you know?", author: peerBot }),
    );
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);

    suite.agentService.chat.mockClear();
    await chat?.handlers.subscribedMessages[0]?.(
      room,
      createMessage({
        text: "Thanks! And another thing.",
        isMention: false,
        author: peerBot,
      }),
    );
    expect(suite.agentService.chat).not.toHaveBeenCalled();
  });
});

describe("Matrix senders", () => {
  it("treats a brain's bot, @_brain on any server, as a bot", () => {
    const thread = createThreadLike(ROOM_THREAD_ID);
    const message = {
      author: {
        userId: "@_brain:peer.example.com",
        isMe: false,
        isBot: "unknown",
      },
      isMention: false,
      raw: {},
    };
    const config = { allowedChannels: [], allowDMs: true };

    expect(shouldRouteChatMessage(thread, message, config)).toBe(false);
    expect(
      shouldRouteChatMessage(thread, { ...message, isMention: true }, config),
    ).toBe(true);
    expect(getPermissionContext(thread, message)).toEqual({
      channelId: ROOM_ID,
      isBot: true,
    });
  });

  it('routes a person the adapter cannot classify, which it reports as isBot "unknown"', () => {
    const thread = { ...createThreadLike(ROOM_THREAD_ID), isDM: true };
    const message = {
      author: { userId: "user-1", isMe: false, isBot: "unknown" },
      isMention: false,
      raw: {},
    };

    expect(
      shouldRouteChatMessage(thread, message, {
        allowedChannels: [],
        allowDMs: true,
      }),
    ).toBe(true);
    expect(getPermissionContext(thread, message)).toEqual({
      channelId: ROOM_ID,
      isBot: false,
    });
  });
});

describe("Matrix routing ids", () => {
  it("matches an allowed channel against the raw room id", () => {
    const thread = createThreadLike(`${ROOM_THREAD_ID}:%24root`);

    expect(isAllowedChannel(thread, { allowedChannels: [ROOM_ID] })).toBe(true);
    expect(
      isAllowedChannel(thread, {
        allowedChannels: ["!other:brain.example.com"],
      }),
    ).toBe(false);
  });

  it("uses the raw room id as the permission channel", () => {
    expect(
      getPermissionContext(createThreadLike(ROOM_THREAD_ID), {
        author: {
          userId: "@mira:brain.example.com",
          isBot: false,
          isMe: false,
        },
      }),
    ).toEqual({ channelId: ROOM_ID, isBot: false });
  });
});

describe("Matrix output", () => {
  it("sends text as Markdown and cards as their fallback text", () => {
    expect(toPlatformText(ROOM_THREAD_ID, "**hi**")).toEqual({
      markdown: "**hi**",
    });
    expect(
      toPlatformPostOutput(ROOM_THREAD_ID, {
        card: { type: "card", title: "Approval", children: [] },
        fallbackText: "Reply yes to confirm or no/cancel to abort.",
      }),
    ).toBe("Reply yes to confirm or no/cancel to abort.");
  });
});

describe("Matrix config", () => {
  it("accepts a brain whose only chat adapter is Matrix", () => {
    const parsed = chatConfigSchema.safeParse({
      adapters: {
        matrix: {
          baseUrl: "https://brain.example.com",
          userId: "@_brain:brain.example.com",
          password: "secret",
        },
      },
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.adapters.matrix).toMatchObject({
      requireMention: true,
      allowDMs: true,
      allowedChannels: [],
    });
  });

  it("refuses a bot user id that is not a full Matrix id", () => {
    expect(
      chatConfigSchema.safeParse({
        adapters: {
          matrix: {
            baseUrl: "https://brain.example.com",
            userId: "_brain",
            password: "secret",
          },
        },
      }).success,
    ).toBe(false);
  });

  it("wires Matrix from the environment when all three values are set", () => {
    expect(
      chatConfigFromEnv({
        MATRIX_BASE_URL: "https://brain.example.com",
        MATRIX_USER_ID: "@_brain:brain.example.com",
        MATRIX_PASSWORD: "secret",
      }),
    ).toEqual({
      adapters: {
        matrix: {
          baseUrl: "https://brain.example.com",
          userId: "@_brain:brain.example.com",
          password: "secret",
        },
      },
    });
    expect(
      chatConfigFromEnv({ MATRIX_BASE_URL: "https://brain.example.com" }),
    ).toEqual({});
  });

  it("wires Discord and Matrix together from the environment", () => {
    expect(
      chatConfigFromEnv({
        DISCORD_BOT_TOKEN: "t",
        DISCORD_PUBLIC_KEY: "k",
        DISCORD_APPLICATION_ID: "a",
        MATRIX_BASE_URL: "https://brain.example.com",
        MATRIX_USER_ID: "@_brain:brain.example.com",
        MATRIX_PASSWORD: "secret",
      }),
    ).toEqual({
      adapters: {
        discord: { botToken: "t", publicKey: "k", applicationId: "a" },
        matrix: {
          baseUrl: "https://brain.example.com",
          userId: "@_brain:brain.example.com",
          password: "secret",
        },
      },
    });
  });
});

function createThreadLike(id: string): {
  id: string;
  channelId: string;
  isDM: boolean;
} {
  return { id, channelId: ROOM_THREAD_ID, isDM: false };
}

describe("Matrix on the brain's own homeserver", () => {
  const suite = setupChatInterfaceTest();
  const { password: _password, ...withoutPassword } = baseMatrixConfig;

  function answerCredentials(): void {
    suite.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(matrixBotCredentialsContract.name, async () => ({
        success: true,
        data: {
          userId: "@_brain:brain.example.com",
          password: "from-homeserver",
        },
      }));
  }

  it("logs in with the password the brain's homeserver hands it when none is configured", async () => {
    answerCredentials();
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: withoutPassword } },
        undefined,
        loginAccepted,
      ),
    );
    const daemon = suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0];

    await daemon?.daemon.start();

    expect(createMatrixAdapterMock.mock.calls[0]?.[0].auth.password).toBe(
      "from-homeserver",
    );
  });

  it.each([true, false])(
    "tells the homeserver whether it answers direct messages (%p)",
    async (allowDMs) => {
      const asked: unknown[] = [];
      suite.harness
        .getMockShell()
        .getMessageBus()
        .subscribe(matrixBotCredentialsContract.name, async ({ payload }) => {
          asked.push(payload);
          return {
            success: true,
            data: { userId: "@_brain:brain.example.com", password: "p" },
          };
        });
      await suite.harness.installPlugin(
        createChatPlugin(
          { adapters: { matrix: { ...withoutPassword, allowDMs } } },
          undefined,
          loginAccepted,
        ),
      );
      await suite.harness
        .getMockShell()
        .getDaemonRegistry()
        .getByPlugin("chat")[0]
        ?.daemon.start();

      expect(asked).toContainEqual({
        purpose: "chat",
        directMessages: allowDMs,
      });
    },
  );

  it("chats encrypted, on the device the brain's homeserver hands it with the bot's recovery key", async () => {
    suite.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(matrixBotCredentialsContract.name, async () => ({
        success: true,
        data: {
          userId: "@_brain:brain.example.com",
          password: "from-homeserver",
          deviceId: "brain-chat-1",
          recoveryKey: "BOT KEY",
        },
      }));
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: withoutPassword } },
        undefined,
        loginAccepted,
      ),
    );
    const config = createMatrixAdapterMock.mock.calls[0]?.[0];
    // Built before the credentials arrive; read when the adapter starts.
    expect(config?.encryption?.()).toBeUndefined();

    await suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0]
      ?.daemon.start();

    expect(config?.encryption?.()).toEqual({
      deviceID: "brain-chat-1",
      recoveryKey: "BOT KEY",
    });
  });

  it("tells delivery the bot has no encryption when it got no key, and fails until it knows", async () => {
    const bus = suite.harness.getMockShell().getMessageBus();
    const ask = (): Promise<unknown> =>
      bus.send({
        type: matrixEncryptContract.name,
        payload: { recipient: "@alice:other.example" },
        sender: "chat",
      });
    answerCredentials();
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: withoutPassword } },
        undefined,
        loginAccepted,
      ),
    );
    expect(await ask()).toMatchObject({ success: false });

    await suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0]
      ?.daemon.start();
    expect(await ask()).toEqual({ success: true, data: { status: "off" } });
  });

  it("delivers with that password in the worker too, encrypted by the process that can", async () => {
    answerCredentials();
    suite.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(matrixEncryptContract.name, async () => ({
        success: true,
        data: { status: "encrypted", content: { ciphertext: "sealed" } },
      }));
    const sent: string[] = [];
    const logins: unknown[] = [];
    const plugin = createChatPlugin(
      { adapters: { matrix: withoutPassword } },
      undefined,
      {
        fetch: async (input, init) => {
          const path = new URL(String(input)).pathname;
          if (path.endsWith("/login")) {
            logins.push(JSON.parse(String(init?.body)));
            return Response.json({ access_token: "token" });
          }
          if (path.endsWith("/m.direct") && init?.method !== "PUT") {
            return Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });
          }
          if (path.endsWith("/joined_rooms")) {
            return Response.json({ joined_rooms: [] });
          }
          if (path.endsWith("/createRoom")) {
            return Response.json({ room_id: "!dm:brain.example.com" });
          }
          if (path.includes("/send/")) {
            sent.push(`${path.split("/").at(-2)} ${String(init?.body)}`);
          }
          return Response.json({ event_id: "$sent" });
        },
      },
    );
    await plugin.registerChannelsForExecution(suite.harness.getMockShell(), {
      executionOnly: true,
    });
    const channels = suite.harness.getMockShell().getChannelRegistry();
    channels.finalize();

    const result = await channels.getDeliveryProvider("matrix")?.send({
      recipient: "@alice:other.example",
      subject: "Hi",
      text: "Hello",
      idempotencyKey: "d1",
    });

    expect(result).toEqual({ status: "sent", providerDeliveryId: "$sent" });
    expect(sent).toEqual(['m.room.encrypted {"ciphertext":"sealed"}']);
    expect(logins[0]).toMatchObject({ password: "from-homeserver" });
  });
});

describe("Matrix while the homeserver is still starting", () => {
  const suite = setupChatInterfaceTest();

  it("starts the app only once the bot can log in, and keeps trying until then", async () => {
    let logins = 0;
    await suite.harness.installPlugin(
      createChatPlugin(
        { adapters: { matrix: baseMatrixConfig }, gatewayRestartDelayMs: 1 },
        undefined,
        {
          fetch: async (): Promise<Response> => {
            logins += 1;
            return logins < 3
              ? Response.json(
                  {
                    errcode: "M_UNKNOWN",
                    error: "The homeserver is not reachable",
                  },
                  { status: 502 },
                )
              : Response.json({ access_token: "t" });
          },
        },
      ),
    );
    const chat = MockChatSdk.instances[0];
    if (!chat) throw new Error("Expected the Chat SDK app");
    const daemon = suite.harness
      .getMockShell()
      .getDaemonRegistry()
      .getByPlugin("chat")[0];

    await daemon?.daemon.start();
    expect(chat.initialize).not.toHaveBeenCalled();
    expect(await daemon?.daemon.healthCheck?.()).toMatchObject({
      status: "error",
    });
    const deadline = Date.now() + 2000;
    const healthy = async (): Promise<boolean> =>
      (await daemon?.daemon.healthCheck?.())?.status === "healthy" ||
      (Date.now() < deadline && (await Bun.sleep(5), healthy()));

    expect(await healthy()).toBe(true);
    expect(logins).toBe(3);
    // The Chat SDK keeps its first initialization, failed or not, so it is
    // asked once, when the login is known to work.
    expect(chat.initialize).toHaveBeenCalledTimes(1);
    await daemon?.daemon.stop();
  });
});
