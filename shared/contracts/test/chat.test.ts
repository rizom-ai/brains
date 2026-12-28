import { describe, expect, it } from "bun:test";
import {
  CHAT_API_VERSION,
  ChatApiError,
  type ChatFetch,
  chatContextHandoffRequestSchema,
  chatMessageRequestSchema,
  chatMessagesResponseSchema,
  chatProgressEventSchema,
  chatProtocolEventSchema,
  chatSessionSchema,
  chatToolStatusEventSchema,
  chatUploadResponseSchema,
  createChatApiPaths,
  createChatClient,
  readChatProtocolEvents,
} from "../src/chat";

describe("public headless Chat contract", () => {
  it("reports omitted rows without changing the session array or trusting an invalid count", async () => {
    const counts: number[] = [];
    for (const raw of ["1", "-1", "26", "NaN", "0"]) {
      const client = createChatClient({
        fetch: async () =>
          Response.json(
            { sessions: [] },
            { headers: { "X-Chat-Omitted": raw } },
          ),
      });
      expect(
        await client.listSessions({}, (count) => counts.push(count)),
      ).toEqual([]);
    }
    expect(counts).toEqual([1]);
  });
  it("serializes bounded session search and archive pages without widening the transport scope", async () => {
    const requests: string[] = [];
    const client = createChatClient({
      apiPath: "/custom/chat",
      fetch: async (input): Promise<Response> => {
        requests.push(String(input));
        return Response.json({ sessions: [] });
      },
    });
    await client.listSessions({
      query: "  Release & notes  ",
      archived: true,
      offset: 25,
    });
    expect(requests).toEqual([
      "/custom/chat/sessions?q=Release+%26+notes&archived=true&offset=25",
    ]);
    const rejected = await Promise.all(
      [{ offset: -1 }, { limit: 101 }].map(async (query): Promise<boolean> => {
        try {
          await client.listSessions(query);
          return false;
        } catch {
          return true;
        }
      }),
    );
    expect(rejected).toEqual([true, true]);
    expect(requests).toHaveLength(1);
  });

  it("derives every supported path from one configurable API root", () => {
    const paths = createChatApiPaths("/custom/chat/");

    expect(CHAT_API_VERSION).toBe(1);
    expect(paths).toEqual({
      stream: "/custom/chat",
      actions: "/custom/chat/actions",
      sessions: "/custom/chat/sessions",
      continuity: "/custom/chat/continuity",
      sessionArchive: "/custom/chat/sessions/archive",
      sessionSharing: "/custom/chat/sessions/sharing",
      messages: "/custom/chat/messages",
      uploads: "/custom/chat/uploads",
      contextSessions: "/custom/chat/context-sessions",
      documentAttachments: "/custom/chat/attachments/document",
      imageAttachments: "/custom/chat/attachments/image",
      videoAttachments: "/custom/chat/attachments/video",
      jobStatus: "/custom/chat/jobs/status",
    });
    expect(() => createChatApiPaths("https://example.com/chat")).toThrow(
      "Chat API path must be a same-origin absolute path",
    );
  });

  it("bounds public session and history payloads", () => {
    expect(
      chatSessionSchema.parse({
        id: "session-1",
        title: "Field notes",
        lastActiveAt: "2026-09-01T16:00:00.000Z",
        contextHandoff: {
          version: 1,
          sourceId: "unified-inbox",
          itemId: "item-1",
          titleSeed: "Discuss field notes",
        },
      }),
    ).toEqual({
      id: "session-1",
      title: "Field notes",
      lastActiveAt: "2026-09-01T16:00:00.000Z",
      contextHandoff: {
        version: 1,
        sourceId: "unified-inbox",
        itemId: "item-1",
        titleSeed: "Discuss field notes",
      },
    });
    expect(
      chatSessionSchema.safeParse({
        id: "session-1",
        title: "x".repeat(49),
        lastActiveAt: "not-a-date",
      }).success,
    ).toBe(false);
    expect(
      chatMessagesResponseSchema.safeParse({
        messages: [{ id: "m1", role: "system", content: "hidden" }],
      }).success,
    ).toBe(false);
    expect(
      chatUploadResponseSchema.safeParse({
        id: "upload-550e8400-e29b-41d4-a716-446655440000",
        ref: {
          kind: "upload",
          id: "upload-6ba7b810-9dad-41d1-80b4-00c04fd430c8",
        },
        filename: "notes.md",
        mediaType: "text/markdown",
        sizeBytes: 7,
        createdAt: "2026-09-01T16:00:00.000Z",
        url: "https://attacker.example/upload",
        downloadUrl: "/api/chat/uploads?id=upload",
      }).success,
    ).toBe(false);
  });

  it("rejects browser-supplied Inbox context on owner chat requests", () => {
    expect(
      chatMessageRequestSchema.safeParse({
        id: "session-1",
        messages: [{ role: "user", parts: [{ type: "text", text: "Hello" }] }],
        inboxContext: {
          sourceId: "mail-items",
          itemId: "mail-1",
          label: "Email",
        },
      }).success,
    ).toBe(false);
  });

  it("models message, approval, progress, and handoff domain data without view state", () => {
    expect(
      chatMessageRequestSchema.parse({
        id: "session-1",
        messages: [
          {
            id: "assistant-1",
            role: "assistant",
            parts: [
              {
                type: "dynamic-tool",
                state: "approval-responded",
                toolCallId: "call-1",
                toolName: "delete_note",
                approval: { id: "approval-1", approved: true },
              },
            ],
          },
        ],
      }),
    ).toMatchObject({ id: "session-1" });
    expect(
      chatProgressEventSchema.parse({
        type: "job",
        status: "processing",
        operationType: "data_processing",
        progress: { current: 1, total: 2, percentage: 50 },
      }),
    ).toEqual({
      type: "job",
      status: "processing",
      operationType: "data_processing",
      progress: { current: 1, total: 2, percentage: 50 },
    });
    expect(
      chatToolStatusEventSchema.parse({
        status: "tool-awaiting-approval",
        toolName: "delete_note",
        message: "presentation-specific extra",
      }),
    ).toMatchObject({
      status: "tool-awaiting-approval",
      toolName: "delete_note",
    });
    expect(
      chatContextHandoffRequestSchema.safeParse({
        version: 1,
        sourceId: "unified-inbox",
        itemId: "item-1",
        titleSeed: "Discuss this item",
        route: "/studio/private-view",
      }).success,
    ).toBe(false);
  });

  it("decodes bounded protocol events without assembling UI state", async () => {
    expect(
      chatProtocolEventSchema.parse({
        type: "data-progress",
        id: "progress-1",
        data: {
          type: "job",
          status: "processing",
          operationType: "content_operations",
          progress: { current: 2, total: 4, percentage: 50 },
        },
        transient: true,
      }),
    ).toMatchObject({ type: "data-progress", transient: true });

    const chunks = [
      'data: {"type":"start","messageId":"assistant-1"}\n',
      '\ndata: {"type":"text-start","id":"text-1"}\n\n',
      'data: {"type":"text-delta","id":"text-1","delta":"Hello"}\n\n',
      'data: {"type":"data-tool-result","id":"tool-1","data":{"toolName":"note_search","data":{"count":1}}}\n\n',
      'data: {"type":"finish","finishReason":"stop"}\n\n',
      "data: [DONE]\n\n",
    ];
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller): void {
          for (const chunk of chunks) {
            controller.enqueue(new TextEncoder().encode(chunk));
          }
          controller.close();
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
    const events = [];
    for await (const event of readChatProtocolEvents(response)) {
      events.push(event);
    }
    expect(events).toEqual([
      { type: "start", messageId: "assistant-1" },
      { type: "text-start", id: "text-1" },
      { type: "text-delta", id: "text-1", delta: "Hello" },
      {
        type: "data-tool-result",
        id: "tool-1",
        data: { toolName: "note_search", data: { count: 1 } },
      },
      { type: "finish", finishReason: "stop" },
    ]);

    const malformed = new Response('data: {"type":"private-view-state"}\n\n');
    const consume = async (): Promise<void> => {
      for await (const _event of readChatProtocolEvents(malformed)) {
        // Consume the stream to force validation.
      }
    };
    await expect(consume()).rejects.toThrow(
      "Chat API could not read stream (502)",
    );
  });

  it("uses the public schemas for headless client operations", async () => {
    const requests: Array<{
      url: string;
      method: string;
      body?: unknown;
    }> = [];
    const fetchFn: ChatFetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      // Annotated rather than asserted: JSON.parse is typed `any`, and naming
      // the binding `unknown` narrows it without claiming a shape.
      const parseBody = (raw: string): unknown => JSON.parse(raw);
      requests.push({
        url,
        method,
        ...(typeof init?.body === "string"
          ? { body: parseBody(init.body) }
          : {}),
      });

      if (url === "/custom/chat/sessions" && method === "GET") {
        return Response.json({
          sessions: [
            {
              id: "session-1",
              title: "Field notes",
              lastActiveAt: "2026-09-01T16:00:00.000Z",
            },
          ],
        });
      }
      if (url === "/custom/chat/messages?id=session%2F1") {
        return Response.json({
          messages: [{ id: "m1", role: "assistant", content: "Hello" }],
        });
      }
      if (url === "/custom/chat/sessions?id=session%2F1" && method === "PUT") {
        return Response.json({ renamed: true, title: "Renamed" });
      }
      if (
        url === "/custom/chat/sessions/archive?id=session%2F1" &&
        method === "PUT"
      ) {
        return Response.json({ archived: true });
      }
      if (
        url === "/custom/chat/sessions?id=session%2F1" &&
        method === "DELETE"
      ) {
        return Response.json({ deleted: true });
      }
      if (url === "/custom/chat/jobs/status?id=job%2F1") {
        return Response.json({ id: "job/1", status: "completed" });
      }
      if (url === "/custom/chat/context-sessions" && method === "POST") {
        return Response.json({ conversationId: "context-session-1" });
      }
      if (url === "/custom/chat/actions" && method === "POST") {
        return Response.json({
          text: "Advanced",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        });
      }
      if (url === "/custom/chat" && method === "POST") {
        return new Response('data: {"type":"finish"}\n\n', {
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      if (url === "/custom/chat/uploads" && method === "POST") {
        return Response.json({
          id: "upload-550e8400-e29b-41d4-a716-446655440000",
          ref: {
            kind: "upload",
            id: "upload-550e8400-e29b-41d4-a716-446655440000",
          },
          filename: "notes.md",
          mediaType: "text/markdown",
          sizeBytes: 7,
          createdAt: "2026-09-01T16:00:00.000Z",
          url: "/custom/chat/uploads?id=upload-550e8400-e29b-41d4-a716-446655440000",
          downloadUrl:
            "/custom/chat/uploads?id=upload-550e8400-e29b-41d4-a716-446655440000&download=1",
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };
    const client = createChatClient({
      apiPath: "/custom/chat",
      fetch: fetchFn,
    });

    expect(await client.listSessions()).toHaveLength(1);
    expect(await client.getMessages("session/1")).toEqual([
      { id: "m1", role: "assistant", content: "Hello" },
    ]);
    expect(await client.renameSession("session/1", "Renamed")).toEqual({
      renamed: true,
      title: "Renamed",
    });
    expect(await client.archiveSession("session/1")).toEqual({
      archived: true,
    });
    expect(await client.deleteSession("session/1")).toEqual({ deleted: true });
    expect(await client.getJobStatus("job/1")).toEqual({
      id: "job/1",
      status: "completed",
    });
    expect(
      await client.openContextSession({
        version: 1,
        sourceId: "unified-inbox",
        itemId: "mail/1",
        titleSeed: "Discuss project mail",
      }),
    ).toEqual({ conversationId: "context-session-1" });
    expect(
      await client.runAction({
        conversationId: "session/1",
        action: {
          type: "event",
          event: "advance",
        },
      }),
    ).toMatchObject({ text: "Advanced" });
    const stream = await client.streamMessages({
      id: "session/1",
      messages: [
        {
          id: "user-1",
          role: "user",
          parts: [{ type: "text", text: "Hello" }],
        },
      ],
    });
    expect(stream.headers.get("content-type")).toBe("text/event-stream");
    expect(
      await client.upload(
        new Blob(["# Notes"], { type: "text/markdown" }),
        "notes.md",
      ),
    ).toMatchObject({ filename: "notes.md", mediaType: "text/markdown" });
    expect(client.paths.stream).toBe("/custom/chat");
    expect(client.getDocumentAttachmentUrl("document/1", true)).toBe(
      "/custom/chat/attachments/document?id=document%2F1&download=1",
    );
    expect(client.getImageAttachmentUrl("image/1")).toBe(
      "/custom/chat/attachments/image?id=image%2F1",
    );
    expect(requests).toContainEqual({
      url: "/custom/chat/context-sessions",
      method: "POST",
      body: {
        version: 1,
        sourceId: "unified-inbox",
        itemId: "mail/1",
        titleSeed: "Discuss project mail",
      },
    });
    expect(requests).toContainEqual({
      url: "/custom/chat/sessions?id=session%2F1",
      method: "PUT",
      body: { title: "Renamed" },
    });
    expect(requests).toContainEqual({
      url: "/custom/chat",
      method: "POST",
      body: {
        id: "session/1",
        messages: [
          {
            id: "user-1",
            role: "user",
            parts: [{ type: "text", text: "Hello" }],
          },
        ],
      },
    });
  });

  it("gives a safe explanation for a stale page without exposing response text", async () => {
    const client = createChatClient({
      fetch: async (): Promise<Response> =>
        new Response("sensitive", {
          status: 409,
          headers: { "X-Studio-Page": "changed" },
        }),
    });
    const failure = await client
      .streamMessages({
        messages: [{ role: "user", content: "first" }],
        viewing: { page: "shows", query: {}, pageVersion: "a".repeat(64) },
      })
      .catch((cause: unknown) => cause);
    expect(failure).toBeInstanceOf(ChatApiError);
    expect(String(failure)).toContain("page changed");
    expect(String(failure)).not.toContain("sensitive");
  });
  it("carries why a guest question was turned away, and when that ends", async () => {
    const client = createChatClient({
      fetch: async (): Promise<Response> =>
        Response.json(
          { error: "visitor-busy", retryAfterSeconds: 42 },
          { status: 429 },
        ),
    });
    const error = await client
      .streamMessages({ messages: [{ role: "user", content: "Hello" }] })
      .catch((failure: unknown): unknown => failure);
    if (!(error instanceof ChatApiError))
      throw new Error("Expected HTTP error");
    expect(error.status).toBe(429);
    expect(error.guestRefusal).toEqual({
      error: "visitor-busy",
      retryAfterSeconds: 42,
    });
  });

  it("carries a refusal of a question the brain could not take at all", async () => {
    const client = createChatClient({
      fetch: async (): Promise<Response> =>
        Response.json({ error: "unavailable" }, { status: 503 }),
    });
    const error = await client
      .streamMessages({ messages: [{ role: "user", content: "Hello" }] })
      .catch((failure: unknown): unknown => failure);
    if (!(error instanceof ChatApiError))
      throw new Error("Expected HTTP error");
    expect(error.status).toBe(503);
    expect(error.guestRefusal).toEqual({ error: "unavailable" });
  });

  it.each([
    "private diagnostic",
    JSON.stringify({ error: "private diagnostic" }),
    JSON.stringify({ error: "visitor-busy", retryAfterSeconds: -1 }),
    JSON.stringify({ error: "visitor-busy", detail: "private diagnostic" }),
  ])("does not expose unvalidated refusal bodies: %s", async (body) => {
    const client = createChatClient({
      fetch: async (): Promise<Response> => new Response(body, { status: 429 }),
    });
    const error = await client
      .streamMessages({ messages: [{ role: "user", content: "Hello" }] })
      .catch((failure: unknown): unknown => failure);
    if (!(error instanceof ChatApiError))
      throw new Error("Expected HTTP error");
    expect(error.status).toBe(429);
    expect(error.guestRefusal).toBeUndefined();
    expect(String(error)).not.toContain("private diagnostic");
  });

  it.each([
    "private diagnostic",
    JSON.stringify({ state: "invalid", conversationId: "private diagnostic" }),
    JSON.stringify({
      state: "completed",
      conversationId: "locator",
      prompt: "private diagnostic",
    }),
  ])("does not expose unvalidated send-conflict bodies: %s", async (body) => {
    const client = createChatClient({
      fetch: async (): Promise<Response> => new Response(body, { status: 409 }),
    });
    const error = await client
      .streamMessages({ messages: [{ role: "user", content: "Hello" }] })
      .catch((failure: unknown): unknown => failure);
    expect(error).toBeInstanceOf(ChatApiError);
    if (!(error instanceof ChatApiError))
      throw new Error("Expected HTTP error");
    expect(error.status).toBe(409);
    expect(error.guestSubmission).toBeUndefined();
    expect(String(error)).not.toContain("private diagnostic");
    expect(JSON.stringify(error)).not.toContain("private diagnostic");
  });

  it("reports bounded HTTP failures without exposing response bodies", async () => {
    const client = createChatClient({
      fetch: async () => new Response("private diagnostic", { status: 403 }),
    });

    try {
      await client.listSessions();
      throw new Error("Expected listSessions to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ChatApiError);
      expect(error).toMatchObject({ status: 403, operation: "list sessions" });
      expect(String(error)).not.toContain("private diagnostic");
    }
  });
});
