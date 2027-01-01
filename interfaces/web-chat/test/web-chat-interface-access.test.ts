import type { AuthPrincipal } from "@brains/contracts";
import { createExternalActorId } from "@brains/contracts";
import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { IConversationService } from "@brains/plugins";
import type { PluginTestHarness } from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import {
  type Conversation,
  createSpyAgentService,
  makeConversation,
  makeFixedConversationService,
  adminPlugin,
  trustedPrincipal,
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

  it("serves remote-agent chat JSON with server-derived Trusted permission", async () => {
    const plugin = trustedAuthPlugin();
    const agent = createSpyAgentService({
      text: "Remote response",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    });
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/agent/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          message: "Evaluate this",
          conversationId: "remote-conversation",
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      text: "Remote response",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    });
    expect(agent.chatCalls).toEqual([
      {
        message: "Evaluate this",
        conversationId: "remote-conversation",
        context: {
          userPermissionLevel: "trusted",
          isAnchor: false,
          interfaceType: "remote-agent",
          channelId: "remote-conversation",
          channelName: "Remote Agent",
          actor: {
            identity: {
              kind: "user",
              userId: "usr_collaborator",
              canonicalId: "user:collaborator",
            },
            interfaceType: "remote-agent",
            role: "user",
            displayName: "Collaborator",
          },
        },
      },
    ]);
  });

  describe("a signed-in browser's requests from another origin", () => {
    const sessionCookie = "__Host-brains_auth_session=session-token";
    const chatBody = JSON.stringify({
      id: "attacker-chosen",
      messages: [
        {
          role: "user",
          parts: [{ type: "text", text: "attacker instruction" }],
        },
      ],
    });
    const agentBody = JSON.stringify({
      message: "attacker instruction",
      conversationId: "attacker-chosen",
    });

    /** Signed in by the session cookie alone, as auth-service resolves it. */
    function cookieSessionPlugin(): WebChatPlugin {
      return createWebChatPlugin(
        {},
        {
          resolveAuthPrincipal: async (request) =>
            request.headers.get("cookie")?.includes(sessionCookie)
              ? trustedPrincipal({ role: "admin", permissionLevel: "admin" })
              : undefined,
        },
      );
    }

    /** What a page on a sibling subdomain can send without a preflight. */
    function siblingSubdomainPost(path: string, body: string): Request {
      return new Request(`https://brain.example.com${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
          Origin: "https://evil.example.com",
          Host: "brain.example.com",
          Cookie: sessionCookie,
        },
        body,
      });
    }

    it("refuses a chat turn posted from a sibling subdomain", async () => {
      const plugin = cookieSessionPlugin();
      const agent = createSpyAgentService();
      harness.setAgentService(agent);
      await harness.installPlugin(plugin);

      const response = await requireRoute(plugin, "/api/chat", "POST").handler(
        siblingSubdomainPost("/api/chat", chatBody),
      );
      await response.text();

      expect(response.status).toBe(403);
      expect(agent.chatCalls).toEqual([]);
    });

    it("refuses a remote-agent turn posted from a sibling subdomain", async () => {
      const plugin = cookieSessionPlugin();
      const agent = createSpyAgentService();
      harness.setAgentService(agent);
      await harness.installPlugin(plugin);

      const response = await requireRoute(
        plugin,
        "/api/agent/chat",
        "POST",
      ).handler(siblingSubdomainPost("/api/agent/chat", agentBody));

      expect(response.status).toBe(403);
      expect(agent.chatCalls).toEqual([]);
    });

    it("refuses a same-origin chat turn whose body is not declared JSON", async () => {
      const plugin = cookieSessionPlugin();
      const agent = createSpyAgentService();
      harness.setAgentService(agent);
      await harness.installPlugin(plugin);

      const response = await requireRoute(plugin, "/api/chat", "POST").handler(
        new Request("https://brain.example.com/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "text/plain",
            Origin: "https://brain.example.com",
            Host: "brain.example.com",
            Cookie: sessionCookie,
          },
          body: chatBody,
        }),
      );

      expect(response.status).toBe(415);
      expect(agent.chatCalls).toEqual([]);
    });

    it("runs the turn the brain's own page posts", async () => {
      const plugin = cookieSessionPlugin();
      const agent = createSpyAgentService();
      harness.setAgentService(agent);
      await harness.installPlugin(plugin);

      const response = await requireRoute(plugin, "/api/chat", "POST").handler(
        new Request("http://brain.internal:8080/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://brain.example.com",
            "X-Forwarded-Host": "brain.example.com",
            "X-Forwarded-Proto": "https",
            Cookie: sessionCookie,
          },
          body: chatBody,
        }),
      );
      await response.text();

      expect(response.status).toBe(200);
      expect(agent.chatCalls.map((call) => call.message)).toEqual([
        "attacker instruction",
      ]);
    });

    it("leaves a client that sends no cookie to the handler's own check", async () => {
      const plugin = createWebChatPlugin(
        {},
        {
          resolvePermissionLevel: async (request) =>
            request.headers.get("authorization") === "Bearer eval-token"
              ? "admin"
              : "public",
        },
      );
      const agent = createSpyAgentService();
      harness.setAgentService(agent);
      await harness.installPlugin(plugin);
      const route = requireRoute(plugin, "/api/agent/chat", "POST");
      const post = (authorization?: string): Promise<Response> =>
        Promise.resolve(
          route.handler(
            new Request("http://brain/api/agent/chat", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(authorization ? { Authorization: authorization } : {}),
              },
              body: agentBody,
            }),
          ),
        );

      expect((await post("Bearer eval-token")).status).toBe(200);
      expect((await post()).status).toBe(403);
      expect(agent.chatCalls).toHaveLength(1);
    });
  });

  it("creates remote-agent conversations with the server-derived person owner", async () => {
    const startCalls: Parameters<
      IConversationService["startConversation"]
    >[0][] = [];
    const conversations: Conversation[] = [];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations,
        messagesByConversation: {},
        startConversation: async (request): Promise<string> => {
          startCalls.push(request);
          conversations.push(
            makeConversation(request.sessionId, request.interfaceType, {
              personId: request.personId ?? null,
            }),
          );
          return request.sessionId;
        },
      }),
    );
    const plugin = trustedAuthPlugin();
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);

    const response = await requireRoute(
      plugin,
      "/api/agent/chat",
      "POST",
    ).handler(
      new Request("http://brain/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          message: "Evaluate this",
          conversationId: "remote-owned",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(startCalls).toEqual([
      {
        sessionId: "remote-owned",
        interfaceType: "remote-agent",
        channelId: "remote-owned",
        personId: "prsn_collaborator",
        metadata: {
          channelName: "Remote Agent",
          interfaceType: "remote-agent",
          channelId: "remote-owned",
        },
      },
    ]);
  });

  it("rejects remote-agent chat and confirmation for another person's conversation", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("remote-foreign", "remote-agent", {
            personId: "prsn_other",
          }),
        ],
        messagesByConversation: { "remote-foreign": [] },
      }),
    );
    const plugin = trustedAuthPlugin();
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);

    const chat = await requireRoute(plugin, "/api/agent/chat", "POST").handler(
      new Request("http://brain/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          message: "Read it",
          conversationId: "remote-foreign",
        }),
      }),
    );
    const confirmation = await requireRoute(
      plugin,
      "/api/agent/chat/confirm",
      "POST",
    ).handler(
      new Request("http://brain/api/agent/chat/confirm", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "remote-foreign",
          approvalId: "approval-1",
          confirmed: true,
        }),
      }),
    );

    expect([chat.status, confirmation.status]).toEqual([404, 404]);
    expect(agent.chatCalls).toEqual([]);
    expect(agent.confirmCalls).toEqual([]);
  });

  it("serves remote-agent confirmation JSON through the agent", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("remote-conversation", "remote-agent"),
        ],
        messagesByConversation: { "remote-conversation": [] },
      }),
    );
    const plugin = adminPlugin();
    const agent = createSpyAgentService(undefined, {
      text: "Remote confirmed",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    });
    harness.setAgentService(agent);
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/agent/chat/confirm", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/agent/chat/confirm", {
        method: "POST",
        body: JSON.stringify({
          conversationId: "remote-conversation",
          approvalId: "approval-1",
          confirmed: true,
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(await response?.json()).toEqual({
      text: "Remote confirmed",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    });
    expect(agent.confirmCalls).toEqual([
      {
        conversationId: "remote-conversation",
        confirmed: true,
        approvalId: "approval-1",
        context: {
          userPermissionLevel: "admin",
          isAnchor: false,
          interfaceType: "remote-agent",
          channelId: "remote-conversation",
          channelName: "Remote Agent",
          actor: {
            identity: {
              kind: "external",
              externalActorId: createExternalActorId(
                "remote-agent",
                "remote-agent:remote-conversation:browser-user",
              ),
            },
            interfaceType: "remote-agent",
            role: "user",
            displayName: "Remote agent user",
          },
        },
      },
    ]);
  });

  it("rejects remote-agent JSON requests without an auth session", async () => {
    const plugin = createWebChatPlugin(
      {},
      { resolveAuthSession: async (): Promise<boolean> => false },
    );
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/agent/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({
          message: "Evaluate this",
          conversationId: "remote-conversation",
        }),
      }),
    );

    expect(response?.status).toBe(403);
    expect(await response?.text()).toBe("Forbidden");
  });

  it("runs authenticated Trusted web chat at exact Trusted permission", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "trusted-conversation",
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Show shared notes" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(1);
    expect(agent.chatCalls[0]?.context).toEqual(
      expect.objectContaining({
        userPermissionLevel: "trusted",
        isAnchor: false,
        actor: expect.objectContaining({
          identity: {
            kind: "user",
            userId: "usr_collaborator",
            canonicalId: "user:collaborator",
          },
          displayName: "Collaborator",
        }),
      }),
    );
  });

  it("creates Trusted web-chat conversations with the server-derived person owner", async () => {
    const startCalls: Parameters<
      IConversationService["startConversation"]
    >[0][] = [];
    const conversations: Conversation[] = [];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations,
        messagesByConversation: {},
        startConversation: async (request): Promise<string> => {
          startCalls.push(request);
          conversations.push(
            makeConversation(request.sessionId, request.interfaceType, {
              personId: request.personId ?? null,
            }),
          );
          return request.sessionId;
        },
      }),
    );
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "owned-conversation",
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Hello" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(startCalls).toEqual([
      {
        sessionId: "owned-conversation",
        interfaceType: "web-chat",
        channelId: "owned-conversation",
        personId: "prsn_collaborator",
        metadata: {
          channelName: "Web Chat",
          interfaceType: "web-chat",
          channelId: "owned-conversation",
        },
      },
    ]);
  });

  it("fails closed when another person wins a conversation-creation race", async () => {
    const conversations: Conversation[] = [];
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations,
        messagesByConversation: {},
        startConversation: async (request): Promise<string> => {
          conversations.push(
            makeConversation(request.sessionId, request.interfaceType, {
              personId: "prsn_other",
            }),
          );
          return request.sessionId;
        },
      }),
    );
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);

    const response = await requireRoute(plugin, "/api/chat", "POST").handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "raced-conversation",
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Hello" }],
            },
          ],
        }),
      }),
    );

    expect(response.status).toBe(404);
    expect(agent.chatCalls).toEqual([]);
  });

  it("returns 404 before sending a Trusted message to another person's conversation", async () => {
    harness.getMockShell().setConversationService(
      makeFixedConversationService({
        conversations: [
          makeConversation("foreign-conversation", "web-chat", {
            personId: "prsn_other",
          }),
        ],
        messagesByConversation: { "foreign-conversation": [] },
      }),
    );
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "foreign-conversation",
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Show me the secret" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(404);
    expect(agent.chatCalls).toHaveLength(0);
  });

  it("denies suspended Trusted principals", async () => {
    const plugin = createWebChatPlugin(
      {},
      {
        resolveAuthPrincipal: async (): Promise<AuthPrincipal> =>
          trustedPrincipal({ status: "suspended" }),
      },
    );
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response?.status).toBe(403);
    expect(await response?.text()).toBe("Forbidden");
  });

  it("denies active Public principals", async () => {
    const plugin = createWebChatPlugin(
      {},
      {
        resolveAuthPrincipal: async (): Promise<AuthPrincipal> =>
          trustedPrincipal({ role: "public", permissionLevel: "public" }),
      },
    );
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response?.status).toBe(403);
    expect(await response?.text()).toBe("Forbidden");
  });

  it("resolves the default browser principal once per request", async () => {
    let resolutionCount = 0;
    const plugin = createWebChatPlugin(
      {},
      {
        resolveAuthPrincipal: async (): Promise<undefined> => {
          resolutionCount += 1;
          return undefined;
        },
      },
    );
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        body: "{}",
      }),
    );

    expect(response?.status).toBe(403);
    expect(resolutionCount).toBe(1);
  });
});
