import { agentActionContract } from "@brains/contracts";
import { describe, expect, it, beforeEach, afterEach, spyOn } from "bun:test";
import type { PluginTestHarness } from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import {
  createSpyAgentService,
  makeConversation,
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

  it("registers as the web-chat interface", async () => {
    const plugin = createWebChatPlugin();

    await harness.installPlugin(plugin);

    expect(plugin.id).toBe("web-chat");
    expect(plugin.type).toBe("interface");
    expect(plugin.packageName).toBe("@brains/web-chat");
  });

  it("leaves operator Chat navigation to Studio", async () => {
    const plugin = createWebChatPlugin({ routePath: "/talk" });
    await harness.installPlugin(plugin);
    await harness.finalizeRegistration();
    // Its one interaction is the public Ask door at its own route; no Chat.
    expect(
      harness
        .getMockShell()
        .listInteractions()
        .map(({ id, href }) => ({ id, href })),
    ).toEqual([{ id: "public-ask", href: "/talk" }]);
    expect(harness.getMockShell().listEndpoints()).toEqual([]);
    expect(
      harness
        .getMockShell()
        .getInboxFollowUpRegistry()
        .getKind("discuss-in-chat"),
    ).toBeUndefined();
  });
  it("exposes chat page, AI SDK endpoint, and UI asset routes", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);

    const registered = plugin.getWebRoutes();
    expect(registered).toHaveLength(25);
    // Everything else is held to the host's default.
    expect(
      registered.flatMap(({ path, maxBodyBytes }) =>
        maxBodyBytes ? [[path, maxBodyBytes]] : [],
      ),
    ).toEqual([
      ["/api/chat", 32 * 1024 * 1024],
      ["/api/chat/continuity", 2 * 1024 * 1024],
      ["/api/chat/uploads", 50 * 1024 * 1024 + 16_384],
      ["/api/agent/chat", 8 * 1024 * 1024],
    ]);
    expect(registered[3]).toMatchObject({
      path: "/api/chat/continuity",
      method: "POST",
      public: true,
    });
    const routes = registered.filter(
      (route) => route.path !== "/api/chat/continuity",
    );
    expect(routes).toHaveLength(24);
    expect(routes[0]).toMatchObject({
      path: "/ask",
      method: "GET",
      public: true,
    });
    expect(routes[1]).toMatchObject({
      path: "/api/chat",
      method: "POST",
      public: true,
    });
    expect(routes[2]).toMatchObject({
      path: "/api/chat/actions",
      method: "POST",
      public: true,
    });
    expect(routes[3]).toMatchObject({
      path: "/api/chat/sessions",
      method: "GET",
      public: true,
    });
    expect(routes[4]).toMatchObject({
      path: "/api/chat/sessions",
      method: "POST",
      public: true,
    });
    expect(routes[5]).toMatchObject({
      path: "/api/chat/sessions",
      method: "DELETE",
      public: true,
    });
    expect(routes[6]).toMatchObject({
      path: "/api/chat/sessions",
      method: "PUT",
      public: true,
    });
    expect(routes[7]).toMatchObject({
      path: "/api/chat/sessions/archive",
      method: "PUT",
      public: true,
    });
    expect(routes.slice(8, 10)).toMatchObject([
      { path: "/api/chat/sessions/sharing", method: "GET", public: true },
      { path: "/api/chat/sessions/sharing", method: "PUT", public: true },
    ]);
    expect(routes[10]).toMatchObject({
      path: "/api/chat/messages",
      method: "GET",
      public: true,
    });
    expect(routes[11]).toMatchObject({
      path: "/api/chat/context-sessions",
      method: "POST",
      public: true,
    });
    expect(routes[12]).toMatchObject({
      path: "/api/chat/attachments/document",
      method: "GET",
      public: true,
    });
    expect(routes[13]).toMatchObject({
      path: "/api/chat/attachments/image",
      method: "GET",
      public: true,
    });
    expect(routes[14]).toMatchObject({
      path: "/api/chat/attachments/video",
      method: "GET",
      public: true,
    });
    expect(routes[15]).toMatchObject({
      path: "/api/chat/jobs/status",
      method: "GET",
      public: true,
    });
    expect(routes[16]).toMatchObject({
      path: "/api/chat/uploads",
      method: "POST",
      public: true,
    });
    expect(routes[17]).toMatchObject({
      path: "/api/chat/uploads",
      method: "GET",
      public: true,
    });
    expect(routes[18]).toMatchObject({
      path: "/api/agent/chat",
      method: "POST",
      public: true,
    });
    expect(routes[19]).toMatchObject({
      path: "/api/agent/chat/confirm",
      method: "POST",
      public: true,
    });
  });

  it("routes Trusted event actions at exact Trusted permission without model chat", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("web-session", "web-chat", {
            personId: "prsn_collaborator",
          }),
        ],
        messagesByConversation: { "web-session": [] },
      }),
    );
    const plugin = trustedAuthPlugin();
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);
    const received: unknown[] = [];
    harness.subscribe(agentActionContract.name, async (message) => {
      received.push(message.payload);
      return {
        success: true,
        data: {
          text: "Continuing onboarding.",
          toolResults: [
            {
              toolName: "playbook_manage",
              args: { action: "send-event", event: "NEXT" },
              data: { currentState: "identity" },
            },
          ],
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        },
      };
    });

    const route = getRoute(plugin, "/api/chat/actions", "POST");
    const response = await route?.handler(
      new Request("http://brain/api/chat/actions", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "web-session",
          action: { type: "event", event: "NEXT" },
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      text: "Continuing onboarding.",
      toolResults: [
        {
          toolName: "playbook_manage",
          args: { action: "send-event", event: "NEXT" },
          data: { currentState: "identity" },
        },
      ],
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    expect(received).toEqual([
      {
        conversationId: "web-session",
        interfaceType: "web-chat",
        channelName: "Web Chat",
        userPermissionLevel: "trusted",
        isAnchor: false,
        action: { type: "event", event: "NEXT" },
      },
    ]);
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("returns 404 before routing an action for another person's conversation", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("foreign-session", "web-chat", {
            personId: "prsn_other",
          }),
        ],
        messagesByConversation: { "foreign-session": [] },
      }),
    );
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const received: unknown[] = [];
    harness.subscribe(agentActionContract.name, async (message) => {
      received.push(message.payload);
      return { success: true, data: { text: "Must not run" } };
    });

    const response = await requireRoute(
      plugin,
      "/api/chat/actions",
      "POST",
    ).handler(
      new Request("http://brain/api/chat/actions", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "foreign-session",
          action: { type: "event", event: "NEXT" },
        }),
      }),
    );

    expect(response.status).toBe(404);
    expect(received).toEqual([]);
  });
  it("returns 400 for malformed JSON on the chat endpoint", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        body: "{not json",
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toBe("Invalid JSON body");
  });

  it("returns 400 for malformed JSON on the chat actions endpoint", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat/actions", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat/actions", {
        method: "POST",
        body: "{not json",
      }),
    );

    expect(response?.status).toBe(400);
    expect(await response?.text()).toBe("Invalid JSON body");
  });

  it("forwards the action fromState through the runtime action channel", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("web-session", "web-chat")],
        messagesByConversation: { "web-session": [] },
      }),
    );
    const plugin = adminPlugin();
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);
    const received: unknown[] = [];
    harness.subscribe(agentActionContract.name, async (message) => {
      received.push(message.payload);
      return {
        success: true,
        data: {
          text: "Continuing onboarding.",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        },
      };
    });

    const route = getRoute(plugin, "/api/chat/actions", "POST");
    const response = await route?.handler(
      new Request("http://brain/api/chat/actions", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "web-session",
          action: { type: "event", event: "NEXT", fromState: "welcome" },
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(received).toEqual([
      {
        conversationId: "web-session",
        interfaceType: "web-chat",
        channelName: "Web Chat",
        userPermissionLevel: "admin",
        isAnchor: false,
        action: { type: "event", event: "NEXT", fromState: "welcome" },
      },
    ]);
  });

  for (const [owner, answer, status] of [
    ["no runtime", undefined, 404],
    ["a runtime with nothing for it", { success: true, data: null }, 404],
    ["a runtime that fails", { success: false, error: "boom" }, 500],
  ] as const) {
    it(`answers an action that reaches ${owner} with ${status}`, async () => {
      harness.getMockShell().setConversationService(
        makeFixedConversationService({
          conversations: [makeConversation("web-session", "web-chat")],
          messagesByConversation: { "web-session": [] },
        }),
      );
      const plugin = adminPlugin();
      await harness.installPlugin(plugin);
      if (answer)
        harness.subscribe(agentActionContract.name, async () => answer);

      const response = await requireRoute(
        plugin,
        "/api/chat/actions",
        "POST",
      ).handler(
        new Request("http://brain/api/chat/actions", {
          method: "POST",
          body: JSON.stringify({
            conversationId: "web-session",
            action: { type: "event", event: "NEXT" },
          }),
        }),
      );

      expect(response.status).toBe(status);
    });
  }

  for (const authenticated of [false, true]) {
    for (const studio of [false, true]) {
      it(`redirects operator Ask only when Studio is registered (authenticated=${authenticated}, studio=${studio})`, async () => {
        const plugin = authenticated
          ? trustedAuthPlugin()
          : createWebChatPlugin();
        await harness.installPlugin(plugin);
        spyOn(harness.getMockShell(), "getPluginWebRoutes").mockReturnValue([
          {
            pluginId: studio ? "studio" : "other",
            fullPath: "/chat",
            definition: {
              path: "/chat",
              method: "GET",
              ...(studio ? { role: "studio-chat" as const } : {}),
              handler: async (): Promise<Response> => new Response("Studio"),
            },
          },
        ]);
        const response = await getRoute(plugin, "/ask", "GET")?.handler(
          new Request("http://brain/ask?discard=1"),
        );
        expect(response?.status).toBe(studio ? 303 : 404);
        expect(response?.headers.get("Location")).toBe(studio ? "/chat" : null);
        expect(response?.headers.get("Cache-Control")).toBe("no-store");
        expect(await response?.text()).not.toContain("/ask/assets/app.js");
      });
    }
  }

  it("registers no playbook bootstrap route", async () => {
    // Fresh conversations open on the empty state; playbooks start through
    // explicit commands instead.
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);

    const bootstrap = plugin
      .getWebRoutes()
      .find((route) => route.path === "/api/chat/bootstrap");
    expect(bootstrap).toBeUndefined();
  });

  it("does not register retired operator bundle routes", async () => {
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const paths = plugin.getWebRoutes().map((route) => route.path);
    expect(paths).not.toContain("/ask/assets/app.js");
    expect(paths).not.toContain("/ask/assets/app.css");
  });

  it("rejects chat POSTs without an auth session", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = createWebChatPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Hello web chat" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(403);
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("rejects malformed chat POSTs", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [] }),
      }),
    );

    expect(response?.status).toBe(400);
  });

  it("generates unique conversation ids across many calls", async () => {
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const ids = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      const response = await route?.handler(
        new Request("http://brain/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                role: "user",
                parts: [{ type: "text", text: `Hello ${i}` }],
              },
            ],
          }),
        }),
      );
      const body = (await response?.text()) ?? "";
      const match = /text-[0-9a-f-]+/.exec(body);
      if (match) ids.add(match[0]);
    }

    expect(ids.size).toBeGreaterThan(990);
  });
});
