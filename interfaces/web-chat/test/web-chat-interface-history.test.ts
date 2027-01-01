import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { PluginTestHarness } from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import {
  makeConversation,
  makeMessage,
  makeFixedConversationService,
  adminPlugin,
  trustedPrincipal,
  trustedAuthPlugin,
  getRoute,
  createWebChatHarness,
} from "./web-chat-harness";

describe("WebChatPlugin", () => {
  let harness: PluginTestHarness<WebChatPlugin>;

  beforeEach(() => {
    harness = createWebChatHarness();
  });

  afterEach(async () => {
    await harness.reset();
  });

  it("syncs drafts and restores canvases through the HTTPS proxy without accepting foreign origins", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("web-a", "web-chat", {
            personId: trustedPrincipal().personId,
          }),
        ],
        messagesByConversation: { "web-a": [] },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/continuity", "POST");
    if (!route) throw new Error("No continuity route");
    const sync = async (
      body: object,
      origin = "https://studio.example",
    ): Promise<Response> =>
      route.handler(
        new Request("http://brain:8080/api/chat/continuity", {
          method: "POST",
          headers: {
            cookie: "session=test",
            origin,
            "x-forwarded-proto": "https",
            "x-forwarded-host": "studio.example",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            expectedUserId: trustedPrincipal().userId,
            session: "web-a",
            ...body,
          }),
        }),
      );
    expect((await sync({}, "https://other.example")).status).toBe(403);
    expect((await sync({ canvas: null }, "http://brain:8080")).status).toBe(
      403,
    );
    const draft = await sync({
      draft: { text: "Private draft", revision: "" },
    });
    const canvas = await sync({ canvas: null });
    expect([draft.status, canvas.status]).toEqual([200, 200]);
    expect(await (await sync({})).json()).toMatchObject({
      draft: { text: "Private draft" },
    });
    expect(await canvas.json()).toMatchObject({ value: null, conflict: false });
  });

  it("shares reading position, pins and draft text without overwriting another device's changes", async () => {
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/continuity", "POST");
    if (!route) throw new Error("No continuity route");
    const sync = async (body: object): Promise<Response> =>
      route.handler(
        new Request("http://brain/api/chat/continuity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedUserId: trustedPrincipal().userId,
            session: "web-a",
            ...body,
          }),
        }),
      );
    const at = "2026-09-19T00:00:00.000Z";
    expect(
      (
        await sync({
          pin: { id: "web-a", pinned: true },
          bookmark: {
            conversationId: "web-a",
            messageId: "answer",
            saved: true,
          },
          read: { id: "web-a", at },
          draft: { text: "Private", revision: "" },
        })
      ).status,
    ).toBe(200);
    const stale = await sync({ draft: { text: "Other", revision: "" } });
    expect(await stale.json()).toMatchObject({
      pins: ["web-a"],
      read: [["web-a", at]],
      conflict: true,
      bookmarks: [["web-a", "answer"]],
      draft: { text: "Private" },
    });
    expect(await (await sync({ session: "web-b" })).json()).toMatchObject({
      draft: { text: "" },
    });
    expect((await sync({ userId: "other" })).status).toBe(400);
    expect(
      (
        await sync({
          expectedUserId: "different-account",
          pin: { id: "other", pinned: true },
        })
      ).status,
    ).toBe(403);
    const newDraft = await sync({
      session: null,
      draft: { revision: "", text: "Unsent new conversation" },
    });
    expect(await newDraft.json()).toMatchObject({
      draft: { text: "Unsent new conversation" },
    });
    const marks = await sync({
      session: undefined,
      read: { id: "web-a", at: "2026-09-18T00:00:00.000Z" },
    });
    expect(await marks.json()).toMatchObject({
      pins: ["web-a"],
      read: [["web-a", at]],
      draft: { text: "" },
    });
    const { draft } = await (await sync({})).json();
    const cleared = await sync({
      draft: { revision: draft.revision, text: "" },
    });
    expect(await cleared.json()).toMatchObject({
      conflict: false,
      draft: { text: "" },
    });
    const delayed = await sync({
      draft: { revision: "", text: "Stale autosave" },
    });
    expect(await delayed.json()).toMatchObject({
      conflict: true,
      draft: { text: "" },
    });
  });

  it("rejects session deletes from unauthenticated callers", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
      }),
    );
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "DELETE");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=web-session", {
        method: "DELETE",
      }),
    );

    expect(response?.status).toBe(403);
  });

  it("deletes web chat sessions for an Admin", async () => {
    const shell = harness.getMockShell();
    const deleteCalls: string[] = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
        deleteConversation: async (conversationId): Promise<boolean> => {
          deleteCalls.push(conversationId);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "DELETE");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=web-session", {
        method: "DELETE",
      }),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({ deleted: true });
    expect(deleteCalls).toEqual(["web-session"]);
  });

  it("does not delete sessions owned by other interfaces", async () => {
    const shell = harness.getMockShell();
    const deleteCalls: string[] = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("discord-session", "discord")],
        messagesByConversation: {},
        deleteConversation: async (conversationId): Promise<boolean> => {
          deleteCalls.push(conversationId);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "DELETE");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=discord-session", {
        method: "DELETE",
      }),
    );

    expect(response?.status).toBe(404);
    expect(deleteCalls).toEqual([]);
  });

  it("rejects session deletes without an id", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "DELETE");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions", { method: "DELETE" }),
    );

    expect(response?.status).toBe(400);
  });

  it("rejects session renames from unauthenticated callers", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
      }),
    );
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=web-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Renamed thread" }),
      }),
    );

    expect(response?.status).toBe(403);
  });

  it("renames web chat sessions for an Admin", async () => {
    const shell = harness.getMockShell();
    const updateCalls: Array<{
      conversationId: string;
      metadata: Record<string, unknown>;
    }> = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=web-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Renamed thread" }),
      }),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({ renamed: true, title: "Renamed thread" });
    expect(updateCalls).toEqual([
      {
        conversationId: "web-session",
        metadata: { title: "Renamed thread", titleTyped: true },
      },
    ]);
  });

  it("does not rename sessions owned by other interfaces", async () => {
    const shell = harness.getMockShell();
    const updateCalls: unknown[] = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("discord-session", "discord")],
        messagesByConversation: {},
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=discord-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Renamed thread" }),
      }),
    );

    expect(response?.status).toBe(404);
    expect(updateCalls).toEqual([]);
  });

  it("rejects invalid session rename requests", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions?id=web-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "" }),
      }),
    );

    expect(response?.status).toBe(400);
  });

  it("rejects session archives from unauthenticated callers", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
      }),
    );
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions/archive", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions/archive?id=web-session", {
        method: "PUT",
      }),
    );

    expect(response?.status).toBe(403);
  });

  it("archives web chat sessions for an Admin", async () => {
    const shell = harness.getMockShell();
    const updateCalls: Array<{
      conversationId: string;
      metadata: Record<string, unknown>;
    }> = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {},
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions/archive", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions/archive?id=web-session", {
        method: "PUT",
      }),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({ archived: true });
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0]?.conversationId).toBe("web-session");
    expect(typeof updateCalls[0]?.metadata["archivedAt"]).toBe("string");
  });

  it("does not archive sessions owned by other interfaces", async () => {
    const shell = harness.getMockShell();
    const updateCalls: unknown[] = [];
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("discord-session", "discord")],
        messagesByConversation: {},
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions/archive", "PUT");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions/archive?id=discord-session", {
        method: "PUT",
      }),
    );

    expect(response?.status).toBe(404);
    expect(updateCalls).toEqual([]);
  });

  it("refuses to load session messages for unauthenticated callers", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {
          "web-session": [
            makeMessage("message-1", "web-session", "user", "Hello"),
          ],
        },
      }),
    );
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/messages", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/messages?id=web-session"),
    );

    expect(response?.status).toBe(403);
  });

  it("shows what a person attached to a question, not what the brain read along with it", async () => {
    const passage = {
      kind: "text",
      filename: "selection.md",
      mediaType: "text/markdown",
      sizeBytes: 12,
      source: {
        kind: "upload",
        id: "upload-6f1d2c3b-8a4e-4d5f-9b6a-7c8d9e0f1a2b",
      },
    };
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {
          "web-session": [
            makeMessage(
              "message-1",
              "web-session",
              "user",
              "Shorten this.",
              JSON.stringify({
                attachments: [
                  {
                    kind: "text",
                    filename: "open-entry.md",
                    mediaType: "text/markdown",
                    sizeBytes: 900,
                  },
                  passage,
                ],
              }),
            ),
          ],
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const response = await getRoute(
      plugin,
      "/api/chat/messages",
      "GET",
    )?.handler(new Request("http://brain/api/chat/messages?id=web-session"));
    expect(await response?.json()).toMatchObject({
      messages: [{ attachments: [{ filename: "selection.md" }] }],
    });
  });

  it("loads stored generated attachment, source citation, and action cards for an Admin", async () => {
    const actionsCard = {
      kind: "actions",
      id: "actions:onboarding",
      title: "Next steps",
      actions: [
        {
          type: "prompt",
          id: "review-draft",
          label: "Review draft",
          prompt: "Show me the transformed draft.",
        },
      ],
    };
    const sourcesCard = {
      kind: "sources",
      id: "sources:agent-context",
      title: "Retrieved context",
      sources: [
        {
          id: "summary-1",
          title: "Relay decision summary",
          source: "conversation-memory",
          entityType: "summary",
          entityId: "summary-1",
          excerpt: "The team decided to use explicit memory retrieval.",
        },
      ],
    };
    const card = {
      kind: "attachment",
      id: "attachment:mossy-robot",
      jobId: "job-1",
      title: "mossy-robot.png",
      description: "image generation has been queued.",
      attachment: {
        mediaType: "image/png",
        url: "/api/chat/attachments/image?id=mossy-robot",
        downloadUrl: "/api/chat/attachments/image?id=mossy-robot&download=1",
        filename: "mossy-robot.png",
        source: {
          entityType: "image",
          entityId: "mossy-robot",
          attachmentType: "generated",
        },
      },
    };
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {
          "web-session": [
            makeMessage(
              "message-1",
              "web-session",
              "assistant",
              'Queued image generation.\n\n[Entities affected this turn: image "mossy-robot" (generating). Reference these IDs directly in follow-ups instead of searching for them.]',
              JSON.stringify({ cards: [card, sourcesCard, actionsCard] }),
            ),
          ],
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/messages", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/messages?id=web-session"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({
      messages: [
        {
          id: "message-1",
          role: "assistant",
          content: "Queued image generation.",
          cards: [card, sourcesCard, actionsCard],
        },
      ],
    });
  });

  it("includes current playbook progress only for an authorized admin thread", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: { "web-session": [] },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const progress = {
      runId: "first",
      title: "Welcome",
      currentState: "idea",
      linear: true,
      completed: false,
      canSkip: false,
      steps: [
        {
          id: "idea",
          title: "Capture an idea",
          optional: false,
          skipped: false,
          done: false,
        },
      ],
    };
    const requests: unknown[] = [];
    harness.subscribe("playbooks:progress", async (message) => {
      requests.push(message.payload);
      return { success: true, data: progress };
    });
    const route = getRoute(plugin, "/api/chat/messages", "GET");
    await route?.handler(
      new Request("http://brain/api/chat/messages?id=other"),
    );
    expect(requests).toHaveLength(0);
    const response = await route?.handler(
      new Request("http://brain/api/chat/messages?id=web-session"),
    );
    expect(await response?.json()).toEqual({
      messages: [],
      playbook: progress,
    });
    expect(requests).toEqual([
      { conversationId: "web-session", userPermissionLevel: "admin" },
    ]);
  });

  it("loads web chat session messages for an Admin", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: {
          "web-session": [
            makeMessage(
              "message-1",
              "web-session",
              "user",
              "Hello",
              JSON.stringify({
                attachments: [
                  {
                    kind: "text",
                    filename: "notes.md",
                    mediaType: "text/markdown",
                    sizeBytes: 7,
                    source: { kind: "upload", id: "upload-123" },
                  },
                ],
              }),
            ),
          ],
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/messages", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/messages?id=web-session"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({
      messages: [
        {
          id: "message-1",
          role: "user",
          content: "Hello",
          attachments: [
            {
              kind: "text",
              filename: "notes.md",
              mediaType: "text/markdown",
              sizeBytes: 7,
              createdAt: "2026-05-24T00:00:30.000Z",
              source: { kind: "upload", id: "upload-123" },
            },
          ],
        },
      ],
    });
  });
});
