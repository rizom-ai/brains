import { afterAll, beforeAll, expect, it } from "bun:test";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { Shell } from "@brains/core";
import { createTestDirectory } from "@brains/test-utils";
import { MockLanguageModelV3 } from "ai/test";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * One whole brain, where a Trusted person asks Chat to write under the id that
 * a channel's conversation will have, before anyone spoke in the channel.
 */

const ORIGIN = "https://brain.test";
const SECRET = "12,000";

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let shell: Shell;
let bob: string;
let ada: string;

beforeAll(async () => {
  directory = await createTestDirectory("channel-conversation-");
  await createFullPresetApp(directory.dir).migrate();
  app = createFullPresetApp(
    directory.dir,
    fullPresetYaml
      .replace("kind: professional", "kind: professional\ndomain: brain.test")
      .replace(
        "plugins:\n",
        `plugins:\n  auth-service:\n    issuer: ${ORIGIN}\n`,
      ),
    (config) => ({
      ...config,
      // No model is asked for a vector.
      shellConfig: { ...config.shellConfig, embedding: { enabled: false } },
    }),
    {
      aiService: new MockLoadAIService(new MockLoadTracker(), {
        delayMs: 0,
        model: new MockLanguageModelV3({
          doGenerate: {
            content: [{ type: "text", text: `Severance is ${SECRET}.` }],
            finishReason: { unified: "stop", raw: "stop" },
            usage: {
              inputTokens: {
                total: 1,
                noCache: 1,
                cacheRead: 0,
                cacheWrite: 0,
              },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
            warnings: [],
          },
        }),
      }),
    },
  );
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();
  const auth = authServiceOf(shell.getAuthRegistry());
  const admin = await auth.createUser({ displayName: "Ada", role: "admin" });
  ada = admin.userId;
  const trusted = await auth.createUser({
    displayName: "Bob",
    role: "trusted",
  });
  const session = await auth.createAuthSession(trusted.userId);
  bob = session.cookie.split(";")[0] ?? "";
}, 120_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
});

/** One of Bob's requests, as his browser sends it. */
async function asBob(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<{ status: number; text: string }> {
  const url = new URL(path, ORIGIN);
  const route = shell
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        fullPath === url.pathname && (definition.method ?? "GET") === method,
    );
  if (!route) throw new Error(`No ${method} ${url.pathname}`);
  const response = await route.definition.handler(
    new Request(url, {
      method,
      headers: {
        cookie: bob,
        origin: ORIGIN,
        "content-type": "application/json",
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );
  return { status: response.status, text: await response.text() };
}

const says = (id: string): Record<string, unknown> => ({
  id,
  messages: [{ role: "user", parts: [{ type: "text", text: "hi" }] }],
});

it.each([
  ["/api/chat", "slack:C0BOARD", says],
  [
    "/api/agent/chat",
    "slack:C0LEGAL",
    (id: string): unknown => ({ conversationId: id, message: "hi" }),
  ],
])(
  "gives nobody a channel's conversation by asking %s for its id first",
  async (path, channel, asks) => {
    // The id the chat interface gives the channel's conversation.
    const id = `slack-${channel}`;
    const taken = await asBob("POST", path, asks(id));

    // What the chat interface does for a message in the channel.
    const answer = await shell
      .getAgentService()
      .chat("What does letting Cy go cost?", id, {
        userPermissionLevel: "admin",
        interfaceType: "slack",
        channelId: channel,
        channelName: "#board",
        isAnchor: false,
        actor: {
          identity: { kind: "user", userId: ada },
          interfaceType: "slack",
          role: "user",
          displayName: "Ada",
        },
      });
    expect(answer.text).toContain(SECRET);

    const read = await asBob(
      "GET",
      `/api/chat/messages?id=${encodeURIComponent(id)}`,
    );
    expect(read.text).not.toContain(SECRET);
    expect(read.status).toBe(404);
    expect(taken.status).toBe(404);
    expect(
      await shell.getConversationService().getConversation(id),
    ).toMatchObject({ interfaceType: "slack", personId: null });
  },
  60_000,
);

it("starts a chat under an id of Chat's own", async () => {
  const id = `web-${crypto.randomUUID()}`;

  expect((await asBob("POST", "/api/chat", says(id))).status).toBe(200);
  const read = await asBob("GET", `/api/chat/messages?id=${id}`);
  expect(read.status).toBe(200);
  expect(read.text).toContain('"content":"hi"');
}, 60_000);
