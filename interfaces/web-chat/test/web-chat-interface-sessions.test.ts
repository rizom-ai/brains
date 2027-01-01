import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { PluginTestHarness } from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import { z } from "@brains/utils/zod";
import {
  type Message,
  makeConversation,
  makeMessage,
  makeFixedConversationService,
  adminPlugin,
  trustedAuthPlugin,
  getRoute,
  requireRoute,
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

  it("rejects sessions list requests from unauthenticated callers", async () => {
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
    const route = getRoute(plugin, "/api/chat/sessions", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    const body = await response?.text();

    expect(response?.status).toBe(403);
    expect(body).toBe("Forbidden");
  });

  it("lists only the Trusted person's sessions and never derives another title", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("own-session", "web-chat", {
            personId: "prsn_collaborator",
          }),
          makeConversation("foreign-session", "web-chat", {
            personId: "prsn_other",
          }),
          makeConversation("legacy-session", "web-chat"),
        ],
        messagesByConversation: {
          "own-session": [
            makeMessage("message-own", "own-session", "user", "My thread"),
          ],
          "foreign-session": [
            makeMessage(
              "message-secret",
              "foreign-session",
              "user",
              "Another person's secret title",
            ),
          ],
          "legacy-session": [
            makeMessage(
              "message-legacy",
              "legacy-session",
              "user",
              "Unowned legacy title",
            ),
          ],
        },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions"),
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      sessions: [
        {
          id: "own-session",
          title: "My thread",
          lastActiveAt: "2026-05-24T00:01:00.000Z",
        },
      ],
    });
  });

  it("restores only public tool outcomes and branches authorized text without replaying cards", async () => {
    const owner = "prsn_collaborator";
    const conversations = [
      makeConversation("source", "web-chat", { personId: owner }),
      makeConversation("foreign", "web-chat", { personId: "other" }),
    ];
    const writes: unknown[] = [];
    const toolCalls = [{ toolName: "system_search", ok: true }];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations,
        messagesByConversation: {
          source: [
            makeMessage(
              "m1",
              "source",
              "user",
              "Question",
              JSON.stringify({ userPermissionLevel: "trusted" }),
            ),
            makeMessage(
              "m2",
              "source",
              "assistant",
              "Answer",
              JSON.stringify({
                userPermissionLevel: "trusted",
                fromSharedCopy: ["atlas.example"],
                readSharedCopy: ["atlas.example"],
                assistantTurn: {
                  startedAt: "2026-05-24T00:00:00.000Z",
                  retrieved: [{ entityType: "note", entityId: "private-id" }],
                  toolCalls,
                },
                cards: [
                  {
                    kind: "tool-approval",
                    id: "approval",
                    toolName: "system_delete",
                    summary: "Delete?",
                    state: "approval-requested",
                  },
                ],
              }),
            ),
            makeMessage(
              "m3",
              "source",
              "assistant",
              "Later",
              JSON.stringify({ userPermissionLevel: "admin" }),
            ),
          ],
        },
        startConversation: async (input) => {
          conversations.push(
            makeConversation(input.sessionId, "web-chat", { personId: owner }),
          );
          return input.sessionId;
        },
        addMessage: async (input) => {
          writes.push(input);
        },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const read = await requireRoute(
      plugin,
      "/api/chat/messages",
      "GET",
    ).handler(new Request("http://brain/api/chat/messages?id=source"));
    const text = await read.text();
    expect(text).toContain(JSON.stringify(toolCalls));
    expect(text).not.toContain("private-id");
    // Who puts the answer in an entry says whose content it holds.
    expect(text).toContain('"fromBrains":["atlas.example"]');
    const list = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "GET",
    ).handler(new Request("http://brain/api/chat/sessions"));
    expect(await list.text()).toContain('"pendingApprovals":1');
    const branch = async (id: string, messageId: string): Promise<Response> =>
      requireRoute(plugin, "/api/chat/sessions", "POST").handler(
        new Request(`http://brain/api/chat/sessions?id=${id}`, {
          method: "POST",
          body: JSON.stringify({ messageId }),
        }),
      );
    expect((await branch("foreign", "m1")).status).toBe(404);
    expect((await branch("source", "unknown")).status).toBe(404);
    expect((await branch("source", "m3")).status).toBe(403);
    expect((await branch("source", "m2")).status).toBe(200);
    expect(writes).toHaveLength(2);
    expect(JSON.stringify(writes)).not.toContain("approval");
    expect(writes[1]).toMatchObject({
      metadata: {
        fromSharedCopy: ["atlas.example"],
        readSharedCopy: ["atlas.example"],
      },
    });
  });

  it("lists web chat sessions for a Trusted user", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("web-session", "web-chat", {
            personId: "prsn_collaborator",
          }),
          makeConversation("discord-session", "discord", {
            metadata: JSON.stringify({ channelName: "Discord" }),
          }),
        ],
        messagesByConversation: {
          "web-session": [
            makeMessage(
              "message-1",
              "web-session",
              "user",
              "What did Rover do today?\nPlease summarize it.",
            ),
          ],
          "discord-session": [],
        },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body).toEqual({
      sessions: [
        {
          id: "web-session",
          title: "What did Rover do today?",
          lastActiveAt: "2026-05-24T00:01:00.000Z",
        },
      ],
    });
  });

  it("keeps the opening topic as the automatic title and returns a matching message excerpt", async () => {
    const messages = [
      makeMessage(
        "opening",
        "web-session",
        "user",
        "Could you please review [[note/launch|Launch notes]]?",
      ),
      ...Array.from({ length: 8 }, (_, index) =>
        makeMessage(
          `next-${index}`,
          "web-session",
          "user",
          `Follow up ${index}`,
        ),
      ),
      makeMessage(
        "match",
        "web-session",
        "assistant",
        "The deadline is Tuesday.",
      ),
    ];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("web-session", "web-chat", {
            personId: "prsn_collaborator",
          }),
        ],
        messagesByConversation: { "web-session": messages },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const response = await getRoute(
      plugin,
      "/api/chat/sessions",
      "GET",
    )?.handler(new Request("http://brain/api/chat/sessions?q=DEADLINE"));
    expect(await response?.json()).toMatchObject({
      sessions: [
        {
          title: "Review Launch notes?",
          match: { messageId: "match", excerpt: "The deadline is Tuesday." },
        },
      ],
    });
  });

  it("isolates corrupt sessions, falls back to valid dates and does not follow a trimmed identity", async () => {
    const service = makeFixedConversationService({
      conversations: [
        makeConversation("good", "web-chat", { lastActive: "broken" }),
        makeConversation(" good ", "web-chat"),
        makeConversation("failed", "web-chat"),
        makeConversation("missing-dates", "web-chat", {
          lastActive: "",
          started: "",
          created: "",
          updated: "",
        }),
      ],
      messagesByConversation: {
        good: [makeMessage("msg", "good", "user", "Valid subject")],
      },
    });
    const read = service.getMessages;
    const seen: string[] = [];
    service.getMessages = async (id, opts): Promise<Message[]> => {
      seen.push(id);
      if (id === "failed") throw new Error("private detail");
      return read(id, opts);
    };
    harness.getMockShell().setConversationService(service);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");
    if (!route) throw new Error("No session route");
    const response = await route.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Chat-Omitted")).toBe("3");
    expect(await response.json()).toEqual({
      sessions: [
        {
          id: "good",
          title: "Valid subject",
          lastActiveAt: "2026-05-24T00:01:00.000Z",
        },
      ],
    });
    expect(seen).toEqual(["good", "failed"]);
    const unavailable = await route.handler(
      new Request("http://brain/api/chat/sessions?offset=2"),
    );
    expect(unavailable.status).toBe(503);
    expect(await unavailable.text()).not.toContain("private detail");
  });

  it("lists every session when a stored title exceeds the display limit", async () => {
    const prefix = "x".repeat(46);
    const titles = [
      `${prefix}🌱 longer stored title`,
      "a".repeat(48),
      "Renamed thread",
    ];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: titles.map((title, index) =>
          makeConversation(`web-${index}`, "web-chat", {
            metadata: JSON.stringify({ title }),
          }),
        ),
        messagesByConversation: {},
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");
    if (!route) throw new Error("Missing session list route");
    const response = await route.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      sessions: [
        { title: `${prefix}…` },
        { title: titles[1] },
        { title: titles[2] },
      ],
    });
  });

  it("uses renamed session titles from conversation metadata", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("web-session", "web-chat", {
            metadata: JSON.stringify({
              channelName: "Web Chat",
              title: "Renamed thread",
            }),
          }),
        ],
        messagesByConversation: {
          "web-session": [
            makeMessage("message-1", "web-session", "user", "Original title"),
          ],
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body.sessions[0].title).toBe("Renamed thread");
  });

  it("lists active sessions by default and supports explicit archived search", async () => {
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("active-session", "web-chat"),
          makeConversation("archived-session", "web-chat", {
            metadata: JSON.stringify({
              channelName: "Web Chat",
              archivedAt: "2026-05-24T00:02:00.000Z",
            }),
          }),
        ],
        messagesByConversation: {
          "active-session": [
            makeMessage("message-1", "active-session", "user", "Active"),
          ],
          "archived-session": [
            makeMessage("message-2", "archived-session", "user", "Archived"),
          ],
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/sessions", "GET");

    const response = await route?.handler(
      new Request("http://brain/api/chat/sessions"),
    );
    const body = await response?.json();

    expect(response?.status).toBe(200);
    expect(body.sessions.map((session: { id: string }) => session.id)).toEqual([
      "active-session",
    ]);
    const archived = await route?.handler(
      new Request(
        "http://brain/api/chat/sessions?archived=true&q=Archived&limit=1",
      ),
    );
    const archivedBody = z
      .object({
        sessions: z.array(z.object({ id: z.string(), archived: z.boolean() })),
      })
      .parse(await archived?.json());
    expect(archivedBody.sessions).toEqual([
      { id: "archived-session", archived: true },
    ]);
    for (const search of [
      "offset=-1",
      "limit=101",
      "archived=maybe",
      `q=${"x".repeat(201)}`,
    ]) {
      const invalid = await route?.handler(
        new Request(`http://brain/api/chat/sessions?${search}`),
      );
      expect(invalid?.status).toBe(400);
    }
  });

  it("returns 404 for every Trusted read or mutation of another person's session", async () => {
    const updateCalls: unknown[] = [];
    const deleteCalls: string[] = [];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("foreign-session", "web-chat", {
            personId: "prsn_other",
          }),
        ],
        messagesByConversation: {
          "foreign-session": [
            makeMessage(
              "foreign-message",
              "foreign-session",
              "user",
              "Private conversation",
            ),
          ],
        },
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
        deleteConversation: async (conversationId): Promise<boolean> => {
          deleteCalls.push(conversationId);
          return true;
        },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);

    const messages = await requireRoute(
      plugin,
      "/api/chat/messages",
      "GET",
    ).handler(new Request("http://brain/api/chat/messages?id=foreign-session"));
    const deleted = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "DELETE",
    ).handler(
      new Request("http://brain/api/chat/sessions?id=foreign-session", {
        method: "DELETE",
      }),
    );
    const renamed = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "PUT",
    ).handler(
      new Request("http://brain/api/chat/sessions?id=foreign-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Stolen" }),
      }),
    );
    const archived = await requireRoute(
      plugin,
      "/api/chat/sessions/archive",
      "PUT",
    ).handler(
      new Request("http://brain/api/chat/sessions/archive?id=foreign-session", {
        method: "PUT",
      }),
    );

    expect([
      messages.status,
      deleted.status,
      renamed.status,
      archived.status,
    ]).toEqual([404, 404, 404, 404]);
    expect(updateCalls).toEqual([]);
    expect(deleteCalls).toEqual([]);
  });

  it("keeps one person's sessions from Admins", async () => {
    const updateCalls: unknown[] = [];
    const deleteCalls: string[] = [];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("member-session", "web-chat", {
            personId: "prsn_member",
          }),
        ],
        messagesByConversation: {
          "member-session": [
            makeMessage(
              "member-message",
              "member-session",
              "user",
              "Member thread",
            ),
          ],
        },
        updateConversationMetadata: async (request): Promise<boolean> => {
          updateCalls.push(request);
          return true;
        },
        deleteConversation: async (conversationId): Promise<boolean> => {
          deleteCalls.push(conversationId);
          return true;
        },
      }),
    );
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);

    const sessions = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "GET",
    ).handler(new Request("http://brain/api/chat/sessions"));
    const messages = await requireRoute(
      plugin,
      "/api/chat/messages",
      "GET",
    ).handler(new Request("http://brain/api/chat/messages?id=member-session"));
    const renamed = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "PUT",
    ).handler(
      new Request("http://brain/api/chat/sessions?id=member-session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Admin rename" }),
      }),
    );
    const archived = await requireRoute(
      plugin,
      "/api/chat/sessions/archive",
      "PUT",
    ).handler(
      new Request("http://brain/api/chat/sessions/archive?id=member-session", {
        method: "PUT",
      }),
    );
    const deleted = await requireRoute(
      plugin,
      "/api/chat/sessions",
      "DELETE",
    ).handler(
      new Request("http://brain/api/chat/sessions?id=member-session", {
        method: "DELETE",
      }),
    );

    expect([
      sessions.status,
      messages.status,
      renamed.status,
      archived.status,
      deleted.status,
    ]).toEqual([200, 404, 404, 404, 404]);
    expect(await sessions.json()).toEqual({ sessions: [] });
    expect(updateCalls).toEqual([]);
    expect(deleteCalls).toEqual([]);
  });
});
