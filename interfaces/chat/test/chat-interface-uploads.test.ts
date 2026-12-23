import { describe, it, expect, mock } from "bun:test";
import { PermissionService } from "@brains/plugins/test";
import type {
  IConversationService,
  RuntimeUploadScopeOptions,
} from "@brains/plugins";
import {
  createChatPlugin,
  MockChatSdk,
  baseMatrixConfig,
  baseSlackConfig,
  stubFetch,
  createMessage,
  createPlugin,
  createThread,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";
import { matrixRoom } from "./harness/matrix-room";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

/** The runtime's shared upload store, where chat keeps what it is sent. */
const sharedUploadStoreScope: RuntimeUploadScopeOptions = {
  namespace: "upload",
  refKind: "upload",
  routePath: "/api/chat/uploads",
};

/** The Discord upload store chat kept before it wrote the shared one. */
const retiredDiscordUploadStoreScope: RuntimeUploadScopeOptions = {
  namespace: "discord-chat",
  refKind: "discord-chat-upload",
  routePath: "/api/webhooks/chat/discord/uploads",
};

type Fetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

describe("ChatInterface uploads", () => {
  const suite = setupChatInterfaceTest();

  it("reads adapter file data delivered as an ArrayBuffer", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "slack:*", level: "trusted" }],
      }),
    );
    const bytes = new TextEncoder().encode("secret");
    const fetchData = mock(() =>
      Promise.resolve(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
      ),
    );
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread({
      id: "slack:C123:1712345678.000200",
      channelId: "slack:C123",
      adapter: { name: "slack" },
    });

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "Read this",
        attachments: [
          { name: "secret.txt", mimeType: "text/plain", size: 6, fetchData },
        ],
      }),
    );

    expect(suite.agentService.chat.mock.calls[0]?.[2]).toMatchObject({
      attachments: [
        expect.objectContaining({ filename: "secret.txt", content: "secret" }),
      ],
    });
  });

  it("fetches trusted Slack files through the adapter and stores them durably", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "slack:*", level: "trusted" }],
      }),
    );
    const fetchData = mock(() => Promise.resolve(Buffer.from("secret")));
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread({
      id: "slack:C123:1712345678.000100",
      channelId: "slack:C123",
      adapter: { name: "slack" },
    });

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "Read this later",
        attachments: [
          {
            name: "secret.txt",
            mimeType: "text/plain",
            size: 6,
            fetchData,
          },
        ],
      }),
    );

    expect(fetchData).toHaveBeenCalledTimes(1);
    expect(suite.agentService.chat.mock.calls[0]?.[2]).toMatchObject({
      userPermissionLevel: "trusted",
      interfaceType: "slack",
      attachments: [
        expect.objectContaining({
          kind: "text",
          filename: "secret.txt",
          content: "secret",
          source: expect.objectContaining({ kind: "upload" }),
        }),
      ],
    });

    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "Use secret.txt again",
        threadId: thread.id,
        isMention: false,
      }),
    );
    expect(suite.agentService.chat.mock.calls[1]?.[2]?.attachments).toEqual([
      expect.objectContaining({
        filename: "secret.txt",
        source: expect.objectContaining({ kind: "upload" }),
      }),
    ]);
  });

  it("does not fetch Slack files for public users", async () => {
    const fetchData = mock(() => Promise.resolve(Buffer.from("secret")));
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread({
      id: "slack:C123:1712345678.000100",
      channelId: "slack:C123",
      adapter: { name: "slack" },
    });

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "Read this",
        attachments: [
          {
            name: "secret.txt",
            mimeType: "text/plain",
            size: 6,
            fetchData,
          },
        ],
      }),
    );

    expect(fetchData).not.toHaveBeenCalled();
    expect(
      suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
    ).toBeUndefined();
  });

  it("stores a trusted person's Matrix file and keeps it for the question that follows", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "matrix:*", level: "trusted" }],
      }),
    );
    const fetchData = mock(() => Promise.resolve(Buffer.from("secret")));
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const chat = MockChatSdk.instances[0];
    // A chat with the bot and nobody else, as Element makes it.
    const { thread } = matrixRoom([createMessage().author.userId]);

    await chat?.handlers.directMessages[0]?.(
      thread,
      createMessage({
        text: "",
        isMention: false,
        attachments: [
          { name: "secret.txt", mimeType: "text/plain", size: 6, fetchData },
        ],
      }),
      thread,
    );
    await chat?.handlers.directMessages[0]?.(
      thread,
      createMessage({ text: "What does it say?", isMention: false }),
      thread,
    );

    expect(fetchData).toHaveBeenCalledTimes(1);
    const file = expect.objectContaining({
      filename: "secret.txt",
      source: expect.objectContaining({ kind: "upload" }),
    });
    expect(suite.agentService.chat.mock.calls[0]?.[2]?.attachments).toEqual([
      file,
    ]);
    expect(suite.agentService.chat.mock.calls[1]?.[0]).toBe(
      "What does it say?",
    );
    expect(suite.agentService.chat.mock.calls[1]?.[2]?.attachments).toEqual([
      file,
    ]);
  });

  it("does not bring a Matrix file back once a stranger is in the room", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "matrix:*", level: "trusted" }],
      }),
    );
    const fetchData = mock(() => Promise.resolve(Buffer.from("secret")));
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const chat = MockChatSdk.instances[0];
    const { thread, invite } = matrixRoom([createMessage().author.userId]);

    await chat?.handlers.directMessages[0]?.(
      thread,
      createMessage({
        text: "",
        isMention: false,
        attachments: [
          { name: "secret.txt", mimeType: "text/plain", size: 6, fetchData },
        ],
      }),
      thread,
    );
    invite("@sam:elsewhere.example");
    await chat?.handlers.directMessages[0]?.(
      thread,
      createMessage({ text: "What does it say?", isMention: false }),
      thread,
    );

    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(
      suite.agentService.chat.mock.calls[1]?.[2]?.attachments,
    ).toBeUndefined();
  });

  it("does not fetch Matrix files for public users", async () => {
    const fetchData = mock(() => Promise.resolve(Buffer.from("secret")));
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const thread = createThread({
      id: "matrix:!room%3Abrain.example.com",
      channelId: "matrix:!room%3Abrain.example.com",
      isDM: true,
      adapter: { name: "matrix" },
    });

    await MockChatSdk.instances[0]?.handlers.directMessages[0]?.(
      thread,
      createMessage({
        text: "Read this",
        isMention: false,
        attachments: [
          { name: "secret.txt", mimeType: "text/plain", size: 6, fetchData },
        ],
      }),
      thread,
    );

    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(fetchData).not.toHaveBeenCalled();
  });

  it("passes trusted text file uploads as durable native attachments", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const fetchData = mock(() => Promise.resolve(Buffer.from("file body")));

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({
        text: "Read this",
        attachments: [
          {
            name: "notes.txt",
            mimeType: "text/plain",
            size: 9,
            fetchData,
          },
        ],
      }),
    );

    expect(fetchData).toHaveBeenCalledTimes(1);
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe("Read this");
    expect(suite.agentService.chat.mock.calls[0]?.[2]?.attachments).toEqual([
      {
        kind: "text",
        filename: "notes.txt",
        mediaType: "text/plain",
        content: "file body",
        sizeBytes: 9,
        source: {
          kind: "upload",
          id: expect.stringMatching(/^upload-/),
        },
      },
    ]);
    const source =
      suite.agentService.chat.mock.calls[0]?.[2]?.attachments?.[0]?.source;
    const uploadStore = suite.harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped(sharedUploadStoreScope);
    const record = await uploadStore.readRecord(source?.id ?? "");
    expect(record.metadata).toEqual({
      interfaceType: "discord",
      channelId: "discord:guild-123:channel-123:thread-456",
      parentChannelId: "discord:guild-123:channel-123",
      messageId: "message-123",
      uploaderId: "user-789",
      uploaderUsername: "mira",
      guildId: "guild-123",
      threadId: "thread-456",
    });
  });

  it("does not download text uploads for public users", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const fetchData = mock(() => Promise.resolve(Buffer.from("file body")));

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({
        text: "Read this",
        attachments: [
          {
            name: "notes.txt",
            mimeType: "text/plain",
            size: 9,
            fetchData,
          },
        ],
      }),
    );

    expect(fetchData).not.toHaveBeenCalled();
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe("Read this");
  });

  it("does not download binary uploads for public users", async () => {
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const imageFetchData = mock(() => Promise.resolve(Buffer.from("image")));
    const pdfFetchData = mock(() => Promise.resolve(Buffer.from("pdf")));

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({
        text: "Use these",
        attachments: [
          {
            name: "diagram.png",
            mimeType: "image/png",
            size: 5,
            fetchData: imageFetchData,
          },
          {
            name: "brief.pdf",
            mimeType: "application/pdf",
            size: 3,
            fetchData: pdfFetchData,
          },
        ],
      }),
    );

    expect(imageFetchData).not.toHaveBeenCalled();
    expect(pdfFetchData).not.toHaveBeenCalled();
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe("Use these");
    expect(
      suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
    ).toBeUndefined();
  });

  it("passes trusted Slack image and PDF uploads as native attachments", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "slack:*", level: "trusted" }],
      }),
    );
    const plugin = createChatPlugin({ adapters: { slack: baseSlackConfig } });
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread({
      id: "slack:C123:1712345678.000100",
      channelId: "slack:C123",
      adapter: { name: "slack" },
    });
    const image = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const pdf = Buffer.from("%PDF-1.7");

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "Use these",
        attachments: [
          {
            name: "diagram.png",
            mimeType: "image/png",
            size: image.byteLength,
            fetchData: mock(() => Promise.resolve(image)),
          },
          {
            name: "brief.pdf",
            mimeType: "application/pdf",
            size: pdf.byteLength,
            fetchData: mock(() => Promise.resolve(pdf)),
          },
        ],
      }),
    );

    expect(suite.agentService.chat.mock.calls[0]?.[2]?.attachments).toEqual([
      expect.objectContaining({
        kind: "file",
        filename: "diagram.png",
        data: image,
        source: expect.objectContaining({ kind: "upload" }),
      }),
      expect.objectContaining({
        kind: "file",
        filename: "brief.pdf",
        data: pdf,
        source: expect.objectContaining({ kind: "upload" }),
      }),
    ]);
  });

  it("passes trusted image and PDF uploads as durable native file attachments", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const image = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const pdf = Buffer.from("%PDF-1.7");
    const imageFetchData = mock(() => Promise.resolve(image));
    const pdfFetchData = mock(() => Promise.resolve(pdf));

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({
        text: "Use these",
        attachments: [
          {
            name: "diagram.png",
            mimeType: "image/png",
            size: image.byteLength,
            fetchData: imageFetchData,
          },
          {
            name: "brief.pdf",
            mimeType: "application/pdf",
            size: pdf.byteLength,
            fetchData: pdfFetchData,
          },
        ],
      }),
    );

    expect(imageFetchData).toHaveBeenCalledTimes(1);
    expect(pdfFetchData).toHaveBeenCalledTimes(1);
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe("Use these");
    expect(suite.agentService.chat.mock.calls[0]?.[2]?.attachments).toEqual([
      {
        kind: "file",
        filename: "diagram.png",
        mediaType: "image/png",
        data: image,
        sizeBytes: image.byteLength,
        source: {
          kind: "upload",
          id: expect.stringMatching(/^upload-/),
        },
      },
      {
        kind: "file",
        filename: "brief.pdf",
        mediaType: "application/pdf",
        data: pdf,
        sizeBytes: pdf.byteLength,
        source: {
          kind: "upload",
          id: expect.stringMatching(/^upload-/),
        },
      },
    ]);
  });

  it("downloads trusted Discord gateway attachments from URL-only metadata", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const pdf = Buffer.from("%PDF-1.7 live attachment");
    const fetchMock = mock((_url: string) =>
      Promise.resolve(new Response(pdf, { status: 200 })),
    );
    // By name: the download is sent to the address the name was checked at.
    stubFetch((input, init) => fetchMock(requestedUrl(input, init).toString()));

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({
        text: "Can you summarize this PDF?",
        attachments: [
          {
            name: "distributed-systems-primer.pdf",
            mimeType: "application/pdf",
            size: pdf.byteLength,
            url: "https://cdn.discordapp.com/attachments/file.pdf",
          },
        ],
      }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://cdn.discordapp.com/attachments/file.pdf",
    );
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe(
      "Can you summarize this PDF?",
    );
    expect(suite.agentService.chat.mock.calls[0]?.[2]?.attachments).toEqual([
      {
        kind: "file",
        filename: "distributed-systems-primer.pdf",
        mediaType: "application/pdf",
        data: pdf,
        sizeBytes: pdf.byteLength,
        source: {
          kind: "upload",
          id: expect.stringMatching(/^upload-/),
        },
      },
    ]);
  });

  describe("a URL-only attachment", () => {
    /** Answers like a real fetch: it follows a redirect unless told not to. */
    function serve(
      routes: Record<string, () => Response>,
    ): ReturnType<typeof mock<Fetch>> {
      const fetchMock = mock<Fetch>(
        async (
          input: string | URL | Request,
          init?: RequestInit,
        ): Promise<Response> => {
          const url = String(input instanceof Request ? input.url : input);
          const answer =
            routes[url]?.() ?? new Response("missing", { status: 404 });
          const location = answer.headers.get("location");
          if (location && init?.redirect !== "manual") {
            return fetchMock(location, init);
          }
          return answer;
        },
      );
      stubFetch(fetchMock);
      return fetchMock;
    }

    async function send(
      url: string,
      size?: number,
    ): Promise<ReturnType<typeof createThread>["post"]> {
      suite.harness.setPermissionService(
        new PermissionService({
          rules: [{ pattern: "discord:*", level: "trusted" }],
        }),
      );
      await suite.harness.installPlugin(createPlugin());
      const thread = createThread();
      await MockChatSdk.instances[0]?.handlers.mentions[0]?.(
        thread,
        createMessage({
          text: "Can you summarize this PDF?",
          attachments: [
            {
              name: "primer.pdf",
              mimeType: "application/pdf",
              ...(size === undefined ? {} : { size }),
              url,
            },
          ],
        }),
      );
      return thread.post;
    }

    const pdf = Buffer.from("%PDF-1.7 internal attachment");

    it("is never downloaded from a private address", async () => {
      const fetchMock = serve({
        "https://files.internal.example/primer.pdf": () => new Response(pdf),
      });

      const post = await send("https://files.internal.example/primer.pdf");

      expect(fetchMock).not.toHaveBeenCalled();
      expect(post).toHaveBeenNthCalledWith(
        1,
        "Some uploads were skipped:\n- Could not read file upload: primer.pdf",
      );
      expect(
        suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
      ).toBeUndefined();
    });

    it("does not follow a redirect to a private address", async () => {
      const fetchMock = serve({
        "https://cdn.discordapp.com/attachments/primer.pdf": () =>
          new Response(null, {
            status: 302,
            headers: { location: "https://files.internal.example/primer.pdf" },
          }),
        "https://files.internal.example/primer.pdf": () => new Response(pdf),
      });

      const post = await send(
        "https://cdn.discordapp.com/attachments/primer.pdf",
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenNthCalledWith(
        1,
        "Some uploads were skipped:\n- Could not read file upload: primer.pdf",
      );
      expect(
        suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
      ).toBeUndefined();
    });

    it("is cut off at the upload limit when it declares no size", async () => {
      // 128 chunks of 64 KiB, past the 5,000,000-byte file limit.
      const chunk = new Uint8Array(64 * 1024);
      let pulled = 0;
      serve({
        "https://cdn.discordapp.com/attachments/primer.pdf": () =>
          new Response(
            new ReadableStream<Uint8Array>({
              pull(controller): void {
                pulled += 1;
                if (pulled > 128) controller.close();
                else controller.enqueue(chunk);
              },
            }),
          ),
      });

      const post = await send(
        "https://cdn.discordapp.com/attachments/primer.pdf",
      );

      expect(pulled).toBeLessThan(80);
      expect(post).toHaveBeenNthCalledWith(
        1,
        "Some uploads were skipped:\n- Could not read file upload: primer.pdf",
      );
    });
  });

  it("reports unsupported, oversized, and spoofed uploads", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    const unsupportedFetchData = mock(() =>
      Promise.resolve(Buffer.from("binary")),
    );
    const oversizedFetchData = mock(() =>
      Promise.resolve(Buffer.from("large")),
    );
    const spoofedFetchData = mock(() =>
      Promise.resolve(Buffer.from([0x00, 0x01, 0x02])),
    );

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "Read these",
        attachments: [
          {
            name: "archive.bin",
            mimeType: "application/octet-stream",
            size: 10,
            fetchData: unsupportedFetchData,
          },
          {
            name: "huge.txt",
            mimeType: "text/plain",
            size: 1024 * 1024 + 1,
            fetchData: oversizedFetchData,
          },
          {
            name: "fake-notes.txt",
            mimeType: "text/plain",
            size: 3,
            fetchData: spoofedFetchData,
          },
        ],
      }),
    );

    expect(unsupportedFetchData).not.toHaveBeenCalled();
    expect(oversizedFetchData).not.toHaveBeenCalled();
    expect(spoofedFetchData).toHaveBeenCalledTimes(1);
    expect(thread.post).toHaveBeenNthCalledWith(
      1,
      [
        "Some uploads were skipped:",
        "- Unsupported file upload type: archive.bin",
        "- File upload too large: huge.txt",
        "- Unsupported file upload type: fake-notes.txt",
      ].join("\n"),
    );
    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe("Read these");
    expect(
      suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
    ).toBeUndefined();
  });

  it("reports skipped uploads without calling the agent when no usable input remains", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "",
        attachments: [
          {
            name: "archive.bin",
            mimeType: "application/octet-stream",
            size: 10,
            fetchData: mock(() => Promise.resolve(Buffer.from("binary"))),
          },
        ],
      }),
    );

    expect(suite.agentService.chat).not.toHaveBeenCalled();
    expect(thread.post).toHaveBeenCalledWith(
      "Some uploads were skipped:\n- Unsupported file upload type: archive.bin",
    );
  });

  it("reuses trusted uploads on follow-up requests after agent chat fails", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    suite.agentService.chat
      .mockRejectedValueOnce(new Error("model unavailable"))
      .mockResolvedValueOnce({
        text: "Described upload.",
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      });
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    const image = Buffer.from([0x89, 0x50, 0x4e, 0x47, 9]);

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "remember this image",
        attachments: [
          {
            name: "failed-turn-robot.png",
            mimeType: "image/png",
            size: image.byteLength,
            fetchData: mock(() => Promise.resolve(image)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "describe that image",
        isMention: false,
      }),
    );

    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(suite.agentService.chat.mock.calls[1]?.[2]?.attachments).toEqual([
      expect.objectContaining({
        kind: "file",
        filename: "failed-turn-robot.png",
        mediaType: "image/png",
        data: image,
      }),
    ]);
  });

  it("passes recent trusted uploads as follow-up candidates without message-text selection", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    const firstImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
    const secondImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 2]);

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "store this",
        attachments: [
          {
            name: "first-robot.png",
            mimeType: "image/png",
            size: firstImage.byteLength,
            fetchData: mock(() => Promise.resolve(firstImage)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "store this too",
        isMention: false,
        attachments: [
          {
            name: "second-robot.png",
            mimeType: "image/png",
            size: secondImage.byteLength,
            fetchData: mock(() => Promise.resolve(secondImage)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "describe the most recent image",
        isMention: false,
      }),
    );

    expect(suite.agentService.chat.mock.calls[2]?.[0]).toBe(
      "describe the most recent image",
    );
    expect(suite.agentService.chat.mock.calls[2]?.[2]?.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "file",
          filename: "first-robot.png",
          mediaType: "image/png",
          data: firstImage,
        }),
        expect.objectContaining({
          kind: "file",
          filename: "second-robot.png",
          mediaType: "image/png",
          data: secondImage,
        }),
      ]),
    );
  });

  it("keeps prior trusted upload candidates even when the follow-up says first", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    const firstImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
    const secondImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 2]);

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "store first",
        attachments: [
          {
            name: "first-robot.png",
            mimeType: "image/png",
            size: firstImage.byteLength,
            fetchData: mock(() => Promise.resolve(firstImage)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "store second",
        isMention: false,
        attachments: [
          {
            name: "second-robot.png",
            mimeType: "image/png",
            size: secondImage.byteLength,
            fetchData: mock(() => Promise.resolve(secondImage)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "describe the first image",
        isMention: false,
      }),
    );

    expect(suite.agentService.chat.mock.calls[2]?.[2]?.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "file",
          filename: "first-robot.png",
          mediaType: "image/png",
          data: firstImage,
        }),
        expect.objectContaining({
          kind: "file",
          filename: "second-robot.png",
          mediaType: "image/png",
          data: secondImage,
        }),
      ]),
    );
  });

  it("passes prior trusted uploads by filename as model-visible candidates", async () => {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const plugin = createPlugin();
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];
    const thread = createThread();
    const firstImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]);
    const secondImage = Buffer.from([0x89, 0x50, 0x4e, 0x47, 2]);

    await chat?.handlers.mentions[0]?.(
      thread,
      createMessage({
        text: "store these",
        attachments: [
          {
            name: "first-robot.png",
            mimeType: "image/png",
            size: firstImage.byteLength,
            fetchData: mock(() => Promise.resolve(firstImage)),
          },
          {
            name: "second-robot.png",
            mimeType: "image/png",
            size: secondImage.byteLength,
            fetchData: mock(() => Promise.resolve(secondImage)),
          },
        ],
      }),
    );
    await chat?.handlers.subscribedMessages[0]?.(
      thread,
      createMessage({
        text: "describe first-robot.png",
        isMention: false,
      }),
    );

    expect(suite.agentService.chat.mock.calls[1]?.[0]).toBe(
      "describe first-robot.png",
    );
    expect(suite.agentService.chat.mock.calls[1]?.[2]?.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "file",
          filename: "first-robot.png",
          mediaType: "image/png",
          data: firstImage,
        }),
        expect.objectContaining({
          kind: "file",
          filename: "second-robot.png",
          mediaType: "image/png",
          data: secondImage,
        }),
      ]),
    );
  });

  async function restoreAfterRestart(
    scope: RuntimeUploadScopeOptions,
    teamChannels?: string[],
  ): Promise<{ image: Buffer; attachments: unknown }> {
    suite.harness.setPermissionService(
      new PermissionService({
        rules: [{ pattern: "discord:*", level: "trusted" }],
      }),
    );
    const image = Buffer.from([7, 8, 9]);
    const uploadStore = suite.harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped(scope);
    const record = await uploadStore.save({
      filename: "stored-robot.png",
      mediaType: "image/png",
      content: image,
    });
    const conversationId = "discord-discord:guild-123:channel-123:thread-456";
    suite.harness.getMockShell().getConversationService =
      (): IConversationService => ({
        startConversation: mock(() => Promise.resolve(conversationId)),
        addMessage: mock(() => Promise.resolve()),
        getConversation: mock(() => Promise.resolve(null)),
        listConversations: mock(() => Promise.resolve([])),
        searchConversations: mock(() => Promise.resolve([])),
        getMessages: mock(() =>
          Promise.resolve([
            {
              id: "stored-message-1",
              conversationId,
              role: "user",
              content: "uploaded image",
              timestamp: new Date().toISOString(),
              metadata: JSON.stringify({
                attachments: [
                  {
                    kind: "file",
                    filename: record.filename,
                    mediaType: record.mediaType,
                    sizeBytes: record.sizeBytes,
                    source: record.ref,
                  },
                ],
              }),
            },
          ]),
        ),
        countMessages: mock(() => Promise.resolve(1)),
        updateConversationMetadata: mock(() => Promise.resolve(false)),
        forgetMessages: mock(() => Promise.resolve(0)),
        deleteConversation: mock(() => Promise.resolve(false)),
        deleteExpiredGuestConversations: mock(() => Promise.resolve(0)),
        close: mock(() => {}),
      });
    const plugin = createPlugin(teamChannels ? { teamChannels } : {});
    await suite.harness.installPlugin(plugin);
    const chat = MockChatSdk.instances[0];

    await chat?.handlers.mentions[0]?.(
      createThread(),
      createMessage({ text: "describe stored-robot.png" }),
    );

    expect(suite.agentService.chat.mock.calls[0]?.[0]).toBe(
      "describe stored-robot.png",
    );
    return {
      image,
      attachments: suite.agentService.chat.mock.calls[0]?.[2]?.attachments,
    };
  }

  it("restores prior uploads from stored conversation metadata after restart", async () => {
    const { image, attachments } = await restoreAfterRestart(
      sharedUploadStoreScope,
    );

    expect(attachments).toEqual([
      expect.objectContaining({
        kind: "file",
        filename: "stored-robot.png",
        mediaType: "image/png",
        data: image,
        source: expect.objectContaining({ kind: "upload" }),
      }),
    ]);
  });

  it("does not bring earlier uploads back in a channel anyone may read", async () => {
    const { attachments } = await restoreAfterRestart(sharedUploadStoreScope, [
      "another-channel",
    ]);

    expect(attachments).toBeUndefined();
  });

  it("does not restore prior uploads stored under a platform upload kind", async () => {
    const { attachments } = await restoreAfterRestart(
      retiredDiscordUploadStoreScope,
    );

    expect(attachments).toBeUndefined();
  });
});
