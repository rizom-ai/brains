import type { AuthPrincipal } from "@brains/contracts";
import { createChatClient } from "@brains/contracts/chat";
import { createMockMCPService } from "@brains/mcp-service/test";
import { afterEach, describe, expect, it } from "bun:test";
import {
  AgentService,
  type BrainAgent,
  type BrainAgentFactory,
  type BrainAgentResult,
  type BrainCallOptions,
} from "@brains/ai-service";
import { AuthService } from "@brains/auth-service";
import {
  instantiatePluginPackageDefinition,
  type IConversationService,
  type Plugin,
  type WebRouteDefinition,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { createWebChatInterface, type WebChatDeps } from "@brains/web-chat";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempDirs: string[] = [];
const services: Array<{ close(): Promise<void> }> = [];

async function tempStorageDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "canonical-caller-context-"));
  tempDirs.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.close()));
  await Promise.all(
    tempDirs
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

type StoredConversation = NonNullable<
  Awaited<ReturnType<IConversationService["getConversation"]>>
>;
type StoredMessages = Awaited<ReturnType<IConversationService["getMessages"]>>;

function createMemoryConversationService(): IConversationService {
  const conversations = new Map<string, StoredConversation>();
  const messages = new Map<string, StoredMessages>();
  return {
    startConversation: async (request): Promise<string> => {
      const now = new Date().toISOString();
      conversations.set(request.sessionId, {
        id: request.sessionId,
        sessionId: request.sessionId,
        interfaceType: request.interfaceType,
        channelId: request.channelId,
        personId: request.personId ?? null,
        started: now,
        lastActive: now,
        created: now,
        updated: now,
        metadata: JSON.stringify(request.metadata),
      });
      return request.sessionId;
    },
    addMessage: async (request): Promise<void> => {
      const conversationMessages = messages.get(request.conversationId) ?? [];
      conversationMessages.push({
        id: `msg_${conversationMessages.length + 1}`,
        conversationId: request.conversationId,
        role: request.role,
        content: request.content,
        timestamp: new Date().toISOString(),
        metadata: request.metadata ? JSON.stringify(request.metadata) : null,
      });
      messages.set(request.conversationId, conversationMessages);
    },
    getMessages: async (conversationId): Promise<StoredMessages> =>
      messages.get(conversationId) ?? [],
    countMessages: async (conversationId): Promise<number> =>
      messages.get(conversationId)?.length ?? 0,
    getConversation: async (
      conversationId,
    ): Promise<StoredConversation | null> =>
      conversations.get(conversationId) ?? null,
    listConversations: async (): Promise<StoredConversation[]> =>
      Array.from(conversations.values()),
    searchConversations: async (): Promise<StoredConversation[]> => [],
    updateConversationMetadata: async (): Promise<boolean> => true,
    forgetMessages: async (): Promise<number> => 0,
    deleteConversation: async (conversationId): Promise<boolean> =>
      conversations.delete(conversationId),
    deleteExpiredGuestConversations: async (): Promise<number> => 0,
    close: (): void => {},
  };
}

async function sendChat(
  plugin: WebChatPlugin,
  sessionCookie: string,
  conversationId: string,
): Promise<void> {
  const route = plugin
    .getWebRoutes()
    .find(
      (candidate) =>
        candidate.path === "/api/chat" && candidate.method === "POST",
    );
  if (!route) throw new Error("Missing POST /api/chat route");

  const response = await route.handler(
    new Request("http://brain.example.com/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // A signed-in browser's write names the brain's own origin.
        Origin: "http://brain.example.com",
        cookie: sessionCookie,
      },
      body: JSON.stringify({
        id: conversationId,
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Who am I to you?" }],
          },
        ],
      }),
    }),
  );
  expect(response.status).toBe(200);
  await response.text();
}

describe("canonical authenticated caller context", () => {
  it("lists sessions and syncs a signed-in draft through HTTPS termination and an internal HTTP hop", async () => {
    const directory = await tempStorageDir();
    const key = join(directory, "key.pem"),
      cert = join(directory, "cert.pem");
    const generator = Bun.spawn({
      cmd: [
        "openssl",
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      stdout: "ignore",
      stderr: "pipe",
    });
    if ((await generator.exited) !== 0)
      throw new Error("Could not create the temporary HTTPS proxy certificate");
    const ca = await Bun.file(cert).text();
    const routes: WebRouteDefinition[] = [];
    const backend = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const route = routes.find(
          (r) =>
            r.path === new URL(request.url).pathname &&
            r.method === request.method,
        );
        return route
          ? route.handler(request)
          : new Response(null, { status: 404 });
      },
    });
    // The socket is local, but production uses a non-loopback virtual host
    // (and therefore the host-bound Secure cookie, not the dev cookie).
    const issuer = "https://chat.example.test";
    const proxy = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      tls: { cert: ca, key: await Bun.file(key).text() },
      async fetch(request) {
        const url = new URL(request.url);
        const headers = new Headers(request.headers);
        headers.delete("host");
        headers.set("x-forwarded-host", new URL(issuer).host);
        headers.set("x-forwarded-proto", "https");
        return fetch(new URL(url.pathname + url.search, backend.url), {
          method: request.method,
          headers,
          body: request.body,
        });
      },
    });
    try {
      const auth = new AuthService({
        storageDir: directory,
        issuer,
        anchor: "person",
      });
      services.push(auth);
      await auth.initialize();
      const user = await auth.createUser({
        displayName: "Operator",
        role: "trusted",
      });
      const sessionCookie = await auth.createAuthSession(user.userId);
      const cookie = sessionCookie.cookie.split(";")[0] ?? "";
      expect(cookie).toStartWith("__Host-brains_auth_session=");
      const conversations = createMemoryConversationService();
      const session = "browser-chat";
      const metadata = {
        channelId: session,
        interfaceType: "web-chat",
        channelName: "Web Chat",
        title: "A".repeat(100),
      };
      await conversations.startConversation({
        sessionId: session,
        interfaceType: "web-chat",
        channelId: session,
        personId: user.personId,
        metadata,
      });
      const harness = createPluginHarness<WebChatPlugin>({
        logger: createSilentLogger("chat-proxy"),
      });
      harness.getMockShell().setConversationService(conversations);
      const plugin = createWebChatPlugin({
        resolveAuthPrincipal: (request) => auth.resolveSession(request),
      });
      await harness.installPlugin(plugin);
      routes.push(...plugin.getWebRoutes());
      const client = createChatClient({
        fetch: (path, init) => {
          const headers = new Headers(init?.headers);
          headers.set("cookie", cookie);
          headers.set("origin", issuer);
          return fetch(new URL(String(path), proxy.url), {
            ...init,
            headers,
            tls: { ca },
          });
        },
      });
      expect(await client.listSessions()).toMatchObject([
        { id: session, title: `${"A".repeat(47)}…` },
      ]);
      const identity = { expectedUserId: user.userId, session };
      const saved = await client.syncChat({
        ...identity,
        draft: { revision: "", text: "Unsent" },
      });
      expect(saved.conflict).toBe(false);
      expect((await client.syncChat(identity)).draft.text).toBe("Unsent");
      expect(
        (await client.syncCanvas({ ...identity, canvas: null })).value,
      ).toBeNull();
      expect((await client.getThread(session)).messages).toEqual([]);
      const denied = await fetch(new URL("/api/chat/continuity", proxy.url), {
        method: "POST",
        tls: { ca },
        headers: {
          cookie,
          origin: "https://other.example",
          "content-type": "application/json",
        },
        body: JSON.stringify(identity),
      });
      expect(denied.status).toBe(403);
      const anonymous = await fetch(new URL("/api/chat/sessions", proxy.url), {
        tls: { ca },
      });
      expect(anonymous.status).toBe(403);
    } finally {
      await proxy.stop(true);
      await backend.stop(true);
    }
  });

  it("carries resolved Anchor and permission facts into AI call options", async () => {
    const auth = new AuthService({
      storageDir: await tempStorageDir(),
      issuer: "http://brain.example.com",
      anchor: "person",
    });
    services.push(auth);
    await auth.initialize();

    const anchorSession = await auth.createAuthSession();
    const trusted = await auth.createUser({
      displayName: "Trusted Member",
      role: "trusted",
    });
    const trustedSession = await auth.createAuthSession(trusted.userId);
    const additionalAdmin = await auth.createUser({
      displayName: "Additional Admin",
      role: "admin",
    });
    const additionalAdminSession = await auth.createAuthSession(
      additionalAdmin.userId,
    );

    const callOptions: BrainCallOptions[] = [];
    const agentFactory: BrainAgentFactory = (): BrainAgent => ({
      generate: async ({ options }): Promise<BrainAgentResult> => {
        callOptions.push(options);
        return {
          text: "Context captured.",
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      },
    });
    const logger = createSilentLogger("canonical-caller-context");
    const harness = createPluginHarness<WebChatPlugin>({ logger });
    const shell = harness.getMockShell();
    shell.setConversationService(createMemoryConversationService());
    const agent = AgentService.createFresh(
      createMockMCPService(),
      shell.getConversationService(),
      { getCharacter: () => shell.getIdentity() },
      { getProfile: () => shell.getProfile() },
      logger,
      { agentFactory },
    );
    services.push({ close: (): Promise<void> => agent.shutdown() });
    harness.setAgentService(agent);

    const plugin = createWebChatPlugin({
      resolveAuthPrincipal: (request): Promise<AuthPrincipal | undefined> =>
        auth.resolveSession(request),
    });
    await harness.installPlugin(plugin);

    await sendChat(plugin, anchorSession.cookie, "anchor-conversation");
    await sendChat(plugin, trustedSession.cookie, "trusted-conversation");
    await sendChat(
      plugin,
      additionalAdminSession.cookie,
      "additional-admin-conversation",
    );

    expect(
      callOptions.map((options) => ({
        permissionLevel: options.userPermissionLevel,
        isAnchor: options.isAnchor,
      })),
    ).toEqual([
      { permissionLevel: "admin", isAnchor: true },
      { permissionLevel: "trusted", isAnchor: false },
      { permissionLevel: "admin", isAnchor: false },
    ]);
    for (const options of callOptions) {
      expect(options).not.toHaveProperty("session");
      expect(options).not.toHaveProperty("claims");
      expect(options).not.toHaveProperty("credentials");
    }
  });
});

/** The web chat plugin as the shell holds it: its routes. */
type WebChatPlugin = Plugin & { getWebRoutes(): WebRouteDefinition[] };

/** Web chat as the canonical brain creates it, with the test's principal lookup. */
function createWebChatPlugin(deps: WebChatDeps): WebChatPlugin {
  const [plugin] = instantiatePluginPackageDefinition(
    createWebChatInterface(deps),
    {},
    { name: "@brains/web-chat", version: "0.0.0-test" },
    { pluginId: "web-chat" },
  );
  if (!plugin || !isWebChatPlugin(plugin)) {
    throw new Error("Web chat created no routes");
  }
  return plugin;
}

function isWebChatPlugin(plugin: Plugin): plugin is WebChatPlugin {
  return typeof plugin.getWebRoutes === "function";
}
