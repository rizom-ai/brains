import type { AuthPrincipal } from "@brains/contracts";
import { createExternalActorId } from "@brains/contracts";
import { readChatProtocolEvents } from "@brains/contracts/chat";
import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { IConversationService } from "@brains/plugins";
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

  it("terminally resolves an expired AI SDK approval card", async () => {
    const persistedMessages: Parameters<
      IConversationService["addMessage"]
    >[0][] = [];
    const shell = harness.getMockShell();
    shell.setConversationService(
      makeFixedConversationService({
        conversations: [makeConversation("test-conversation", "web-chat")],
        messagesByConversation: {},
        addMessage: async (message): Promise<void> => {
          persistedMessages.push(message);
        },
      }),
    );
    const agent = createSpyAgentService(undefined, {
      text: "No pending action to confirm.",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    harness.setAgentService(agent);
    const plugin = adminPlugin();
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
              id: "assistant-message-1",
              role: "assistant",
              parts: [
                {
                  type: "dynamic-tool",
                  toolCallId: "expired-call",
                  toolName: "delete_note",
                  state: "approval-responded",
                  title: "Delete note?",
                  input: { noteId: "123" },
                  approval: {
                    id: "approval:expired-call",
                    approved: true,
                  },
                },
              ],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(agent.confirmCalls).toHaveLength(1);
    expect(body).toContain('"type":"finish"');
    expect(body).toContain("tool-output-error");
    expect(body).toContain("expired-call");
    expect(persistedMessages).toContainEqual(
      expect.objectContaining({
        conversationId: "test-conversation",
        role: "assistant",
        metadata: expect.objectContaining({
          cards: [
            expect.objectContaining({
              kind: "tool-approval",
              id: "approval:expired-call",
              toolCallId: "expired-call",
              toolName: "delete_note",
              summary: "Delete note?",
              state: "output-error",
            }),
          ],
        }),
      }),
    );
  });

  it("handles Trusted AI SDK approval responses at exact Trusted permission", async () => {
    const agent = createSpyAgentService(undefined, {
      text: "Completed: Delete note?",
      cards: [
        {
          kind: "tool-approval",
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note?",
          state: "output-available",
          output: { success: true },
        },
      ],
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    harness.setAgentService(agent);
    const plugin = trustedAuthPlugin();
    await harness.installPlugin(plugin);
    const route = getRoute(plugin, "/api/chat", "POST");

    const response = await route?.handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          trigger: "submit-message",
          messages: [
            {
              id: "assistant-message-1",
              role: "assistant",
              parts: [
                {
                  type: "dynamic-tool",
                  toolCallId: "call-1",
                  toolName: "delete_note",
                  state: "approval-responded",
                  input: { noteId: "123" },
                  approval: {
                    id: "approval:call-1",
                    approved: true,
                  },
                },
              ],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(0);
    expect(agent.confirmCalls).toEqual([
      expect.objectContaining({
        conversationId: "test-conversation",
        confirmed: true,
        approvalId: "approval:call-1",
        context: expect.objectContaining({
          userPermissionLevel: "trusted",
          interfaceType: "web-chat",
          channelId: "test-conversation",
          channelName: "Web Chat",
          actor: expect.objectContaining({
            identity: {
              kind: "user",
              userId: "usr_collaborator",
              canonicalId: "user:collaborator",
            },
            interfaceType: "web-chat",
            role: "user",
          }),
          source: expect.objectContaining({
            channelId: "test-conversation",
            channelName: "Web Chat",
            metadata: expect.objectContaining({ trigger: "approval-response" }),
          }),
        }),
      }),
    ]);
    expect(body).toContain("tool-output-available");
    expect(body).toContain("call-1");
  });

  it("handles approval responses when full message history includes prior user input", async () => {
    const agent = createSpyAgentService(undefined, {
      text: "Completed: Delete note?",
      cards: [
        {
          kind: "tool-approval",
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note?",
          state: "output-available",
          output: { success: true },
        },
      ],
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    harness.setAgentService(agent);
    const plugin = adminPlugin();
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
              id: "user-message-1",
              role: "user",
              parts: [{ type: "text", text: "Delete it" }],
            },
            {
              id: "assistant-message-1",
              role: "assistant",
              parts: [
                { type: "text", text: "Confirmation required." },
                {
                  type: "dynamic-tool",
                  toolCallId: "call-1",
                  toolName: "delete_note",
                  state: "approval-responded",
                  input: { noteId: "123" },
                  approval: {
                    id: "approval:call-1",
                    approved: true,
                  },
                },
              ],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(0);
    expect(agent.confirmCalls).toEqual([
      expect.objectContaining({
        conversationId: "test-conversation",
        confirmed: true,
        approvalId: "approval:call-1",
        context: expect.objectContaining({ interfaceType: "web-chat" }),
      }),
    ]);
    expect(body).toContain("tool-output-available");
    expect(body).toContain("call-1");
  });

  it("reports approval failures without leaking details or replaying submitted decisions", async () => {
    const agent = createSpyAgentService(undefined, {
      text: "Private provider failure",
      error: "Private provider failure",
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    harness.setAgentService(agent);
    const plugin = adminPlugin();
    await harness.installPlugin(plugin);
    const response = await requireRoute(plugin, "/api/chat", "POST").handler(
      new Request("http://brain/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "test-conversation",
          messages: [
            {
              id: "assistant-message",
              role: "assistant",
              parts: [true, false].map((approved, index) => ({
                type: "dynamic-tool",
                toolCallId: `call-${index}`,
                toolName: "delete_note",
                state: "approval-responded",
                approval: { id: `approval:call-${index}`, approved },
              })),
            },
          ],
        }),
      }),
    );
    const events = [];
    for await (const event of readChatProtocolEvents(response))
      events.push(event);
    expect(agent.chatCalls).toHaveLength(0);
    expect(
      agent.confirmCalls.map((call) => ({
        id: call.approvalId,
        approved: call.confirmed,
      })),
    ).toEqual([
      { id: "approval:call-0", approved: true },
      { id: "approval:call-1", approved: false },
    ]);
    expect(events.at(-1)?.type).toBe("error");
    expect(events.some((event) => event.type === "finish")).toBe(false);
    expect(JSON.stringify(events)).not.toContain("Private provider failure");
    expect(JSON.stringify(events)).toContain("The action failed.");
  });

  it("handles multiple AI SDK approval responses through one chat request", async () => {
    const agent = createSpyAgentService(undefined, {
      text: "Completed approval.",
      cards: [
        {
          kind: "tool-approval",
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note?",
          state: "output-available",
          output: { success: true },
        },
      ],
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    });
    harness.setAgentService(agent);
    const plugin = adminPlugin();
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
              id: "assistant-message-1",
              role: "assistant",
              parts: [
                {
                  type: "dynamic-tool",
                  toolCallId: "call-1",
                  toolName: "delete_note",
                  state: "approval-responded",
                  approval: { id: "approval:call-1", approved: true },
                },
                {
                  type: "dynamic-tool",
                  toolCallId: "call-2",
                  toolName: "delete_note",
                  state: "approval-responded",
                  approval: { id: "approval:call-2", approved: false },
                },
              ],
            },
          ],
        }),
      }),
    );

    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(0);
    expect(agent.confirmCalls).toEqual([
      expect.objectContaining({
        conversationId: "test-conversation",
        confirmed: true,
        approvalId: "approval:call-1",
        context: expect.objectContaining({ interfaceType: "web-chat" }),
      }),
      expect.objectContaining({
        conversationId: "test-conversation",
        confirmed: false,
        approvalId: "approval:call-2",
        context: expect.objectContaining({ interfaceType: "web-chat" }),
      }),
    ]);
    expect(body).toContain("tool-output-available");
  });

  it("routes new user messages instead of replaying old approval responses", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = adminPlugin();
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
              id: "assistant-message-1",
              role: "assistant",
              parts: [
                {
                  type: "dynamic-tool",
                  toolCallId: "call-1",
                  toolName: "delete_note",
                  state: "approval-responded",
                  approval: { id: "approval:call-1", approved: true },
                },
              ],
            },
            {
              id: "user-message-2",
              role: "user",
              parts: [{ type: "text", text: "What happened next?" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.confirmCalls).toHaveLength(0);
    expect(agent.chatCalls).toEqual([
      {
        message: "What happened next?",
        conversationId: "test-conversation",
        context: expect.objectContaining({
          interfaceType: "web-chat",
          channelId: "test-conversation",
          channelName: "Web Chat",
          actor: expect.objectContaining({
            identity: {
              kind: "external",
              externalActorId: createExternalActorId(
                "web-chat",
                "web-chat:test-conversation:browser-user",
              ),
            },
            interfaceType: "web-chat",
            role: "user",
          }),
          source: expect.objectContaining({
            messageId: "user-message-2",
            channelId: "test-conversation",
            channelName: "Web Chat",
            metadata: expect.objectContaining({ trigger: "message" }),
          }),
        }),
      },
    ]);
  });

  it("propagates authenticated Admin and Anchor facets independently", async () => {
    const agent = createSpyAgentService();
    harness.setAgentService(agent);
    const plugin = createWebChatPlugin(
      {},
      {
        resolveAuthPrincipal: async (): Promise<AuthPrincipal> => ({
          userId: "usr_owner",
          personId: "prsn_owner",
          displayName: "Owner",
          role: "admin",
          status: "active",
          permissionLevel: "admin",
          canonicalId: "user:owner",
          isAnchor: true,
        }),
      },
    );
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
              parts: [{ type: "text", text: "Hello anchor" }],
            },
          ],
        }),
      }),
    );

    expect(response?.status).toBe(200);
    expect(agent.chatCalls).toHaveLength(1);
    expect(agent.chatCalls[0]?.context?.userPermissionLevel).toBe("admin");
    expect(agent.chatCalls[0]?.context?.isAnchor).toBe(true);
    expect(agent.chatCalls[0]?.context?.actor?.identity).toEqual({
      kind: "user",
      userId: "usr_owner",
      canonicalId: "user:owner",
    });
    expect(agent.chatCalls[0]?.context?.interfaceType).toBe("web-chat");
    expect(agent.chatCalls[0]?.context?.channelId).toBe("test-conversation");
    expect(agent.chatCalls[0]?.context?.channelName).toBe("Web Chat");
  });
});
