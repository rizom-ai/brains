import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { PluginTestHarness } from "@brains/plugins/test";
import type { WebChatPlugin } from "./web-chat-plugin";
import {
  CHAT_ID,
  createSpyAgentService,
  createWebChatHarness,
  REMOTE_CHAT_ID,
  requireRoute,
  trustedAuthPlugin,
} from "./web-chat-harness";

const taken = [
  "slack-slack:C0BOARD",
  "matrix-matrix:!room%3Abrain.example",
  "links-slack:C0BOARD",
  "mcp:0123456789abcdef:conversation-1",
  "a2a:task-1",
  "cli",
  // One Chat makes itself, for a named person and a named entry.
  "web-context-0123456789abcdef0123456789abcdef",
  // A platform whose thread ids would be UUIDs.
  `slack-${REMOTE_CHAT_ID}`,
];

describe("the id a browser names for a conversation that is not there", () => {
  let harness: PluginTestHarness<WebChatPlugin>;
  let started: string[];
  let agent: ReturnType<typeof createSpyAgentService>;
  let plugin: WebChatPlugin;

  beforeEach(async () => {
    harness = createWebChatHarness();
    started = [];
    const conversations = harness.getMockShell().getConversationService();
    harness.getMockShell().setConversationService({
      ...conversations,
      startConversation: async (request) => {
        started.push(request.sessionId);
        return conversations.startConversation(request);
      },
    });
    agent = createSpyAgentService();
    harness.setAgentService(agent);
    plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
  });

  afterEach(async () => {
    await harness.reset();
  });

  const send = async (path: string, id: string): Promise<Response> =>
    requireRoute(plugin, path, "POST").handler(
      new Request(`http://brain${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          path === "/api/chat"
            ? {
                id,
                messages: [
                  { role: "user", parts: [{ type: "text", text: "hi" }] },
                ],
              }
            : { conversationId: id, message: "hi" },
        ),
      }),
    );

  for (const path of ["/api/chat", "/api/agent/chat"]) {
    it.each(taken)(`starts nothing on ${path} as %s`, async (id) => {
      const response = await send(path, id);

      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Conversation not found");
      expect(started).toEqual([]);
      expect(agent.chatCalls).toEqual([]);
    });
  }

  it("starts a conversation under the ids its clients make", async () => {
    expect((await send("/api/chat", CHAT_ID)).status).toBe(200);
    expect((await send("/api/agent/chat", REMOTE_CHAT_ID)).status).toBe(200);

    expect(started).toEqual([CHAT_ID, REMOTE_CHAT_ID]);
  });
});
