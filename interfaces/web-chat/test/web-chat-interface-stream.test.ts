import { studioApprovalRequested } from "@brains/contracts";
import { readChatProtocolEvents } from "@brains/contracts/chat";
import { describe, expect, it, beforeEach, afterEach } from "bun:test";
import type { IAgentService } from "@brains/plugins";
import type { PluginTestHarness } from "@brains/plugins/test";
import type { WebChatPlugin } from "./web-chat-plugin";
import {
  type AgentResponse,
  createSpyAgentService,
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

  it("keeps the live message stream compatible with the public decoder", async () => {
    const agent = createSpyAgentService({
      text: "Decoded response",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "Decode this response" }],
            },
          ],
        }),
      }),
    );
    if (!response) throw new Error("Missing Chat stream response");

    const events = [];
    for await (const event of readChatProtocolEvents(response)) {
      events.push(event);
    }

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "text-delta",
        delta: "Decoded response",
      }),
    );
    expect(events.at(-1)).toEqual(
      expect.objectContaining({ type: "finish", finishReason: "stop" }),
    );
  });

  for (const outcome of ["abort", "error", "reported-error"] as const) {
    it(`does not mark ${outcome} as a successful stream completion`, async () => {
      const controller = new AbortController();
      const agent = createSpyAgentService();
      agent.chat = async (): Promise<AgentResponse> => {
        if (outcome === "error") throw new Error("Private provider failure");
        if (outcome === "abort") controller.abort();
        return {
          text: "Partial response",
          ...(outcome === "reported-error"
            ? { error: "Private provider failure" }
            : {}),
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      };
      harness.setAgentService(agent);
      const plugin = adminPlugin();
      await harness.installPlugin(plugin);
      const response = await requireRoute(plugin, "/api/chat", "POST").handler(
        new Request("http://brain/api/chat", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: "test-conversation",
            messages: [
              { role: "user", parts: [{ type: "text", text: "Hello" }] },
            ],
          }),
        }),
      );
      const events = [];
      for await (const event of readChatProtocolEvents(response))
        events.push(event);
      expect(events.at(-1)?.type).toBe(
        outcome === "reported-error" ? "error" : outcome,
      );
      expect(JSON.stringify(events)).not.toContain("Private provider failure");
      expect(events.some((event) => event.type === "finish")).toBe(false);
      // What the agent said about the failure is the person's to read.
      if (outcome === "reported-error")
        expect(events).toContainEqual(
          expect.objectContaining({
            type: "text-delta",
            delta: "Partial response",
          }),
        );
    });
  }

  it("keeps streamed tool results compatible with the public decoder", async () => {
    const agent = createSpyAgentService({
      text: "Found one note",
      toolResults: [{ toolName: "note_search", data: { count: 1 } }],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "Find the note" }],
            },
          ],
        }),
      }),
    );
    if (!response) throw new Error("Missing Chat stream response");

    const events = [];
    for await (const event of readChatProtocolEvents(response)) {
      events.push(event);
    }

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "data-tool-result",
        data: expect.objectContaining({ toolName: "note_search" }),
      }),
    );
    expect(events.filter((event) => event.type === "finish")).toHaveLength(1);
    expect(events.at(-1)?.type).toBe("finish");
  });

  it("streams native approval cards and signals only the authenticated caller's id", async () => {
    const signals: unknown[] = [];
    harness.subscribe(studioApprovalRequested.name, async (message) => {
      signals.push({ sender: message.source, data: message.payload });
      return { success: true };
    });
    const agent = createSpyAgentService({
      text: "Confirmation required.",
      cards: [
        {
          kind: "tool-approval",
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note?",
          state: "approval-requested",
        },
      ],
      pendingConfirmations: [
        {
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "delete_note",
          summary: "Delete note?",
          args: { noteId: "123" },
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
          messages: [
            {
              role: "user",
              parts: [{ type: "text", text: "Delete it" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("tool-input-available");
    expect(body).toContain("tool-approval-request");
    expect(body).toContain("approval:call-1");
    expect(body).not.toContain("data-approval-card");
    expect(signals).toEqual([
      { sender: "web-chat", data: { userId: trustedPrincipal().userId } },
    ]);
  });

  it("streams progress notifications as structured data parts", async () => {
    const agent: IAgentService = {
      chat: async (_message, conversationId) => {
        await harness.sendMessage("job-progress", {
          id: "batch-1",
          type: "batch",
          status: "completed",
          message: "Finished indexing 24 files",
          metadata: {
            rootJobId: "batch-1",
            operationType: "batch_processing",
            operationTarget: "/tmp/brain-data",
            interfaceType: "web-chat",
            conversationId,
          },
        });
        return {
          text: "Batch finished.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Run batch" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-progress");
    expect(body).toContain('"status":"completed"');
    expect(body).toContain('"operationType":"batch_processing"');
    expect(body).toContain('"operationTarget":"/tmp/brain-data"');
    expect(body).toContain("Finished indexing 24 files");
    expect(body).toContain('"transient":false');
    expect(body).not.toContain("✅");
    expect(body).not.toContain("**batch processing");
  });

  it("keeps pending progress transient and failed progress durable", async () => {
    const agent: IAgentService = {
      chat: async (_message, conversationId) => {
        await harness.sendMessage("job-progress", {
          id: "import-1",
          type: "job",
          status: "pending",
          message: "Queued upload import",
          metadata: {
            rootJobId: "import-1",
            operationType: "file_operations",
            operationTarget: "notes.pdf",
            interfaceType: "web-chat",
            conversationId,
          },
        });
        await harness.sendMessage("job-progress", {
          id: "import-1",
          type: "job",
          status: "failed",
          message: "Upload import failed",
          metadata: {
            rootJobId: "import-1",
            operationType: "file_operations",
            operationTarget: "notes.pdf",
            interfaceType: "web-chat",
            conversationId,
          },
        });
        return {
          text: "Import failed.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Import upload" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain('"status":"pending"');
    expect(body).toContain("Queued upload import");
    expect(body).toContain('"transient":true');
    expect(body).toContain('"status":"failed"');
    expect(body).toContain("Upload import failed");
    expect(body).toContain('"transient":false');
  });

  it("streams active tool activity as readable transient status parts", async () => {
    const agent: IAgentService = {
      chat: async (_message, conversationId) => {
        await harness.sendMessage("tool:invoking", {
          toolName: "playbook_manage",
          conversationId,
          interfaceType: "web-chat",
          actor: { kind: "agent", agentId: "brain-agent" },
          channelId: conversationId,
        });
        return {
          text: "Playbook started.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Start onboarding" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-status");
    expect(body).toContain("tool-running");
    expect(body).toContain("Using playbook…");
    expect(body).not.toContain("Using playbook_manage…");
  });

  it("streams awaiting approval when a completed tool returns a pending confirmation", async () => {
    const agent: IAgentService = {
      chat: async (_message, conversationId) => {
        await harness.sendMessage("tool:invoking", {
          toolName: "system_create",
          conversationId,
          interfaceType: "web-chat",
          actor: { kind: "agent", agentId: "brain-agent" },
          channelId: conversationId,
        });
        await harness.sendMessage("tool:completed", {
          toolName: "system_create",
          conversationId,
          interfaceType: "web-chat",
          actor: { kind: "agent", agentId: "brain-agent" },
          channelId: conversationId,
        });
        return {
          text: "Approval needed.",
          pendingConfirmations: [
            {
              id: "approval-1",
              toolName: "system_create",
              summary: "Create note",
              args: {},
            },
          ],
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Create note" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("tool-running");
    expect(body).not.toContain("tool-completed");
    expect(body).toContain("tool-awaiting-approval");
    expect(body).toContain("Create is awaiting approval.");
  });

  it("ignores tool activity outside the active web-chat channel", async () => {
    const agent: IAgentService = {
      chat: async () => {
        await harness.sendMessage("tool:invoking", {
          toolName: "background_tool",
          conversationId: "other-conversation",
          interfaceType: "web-chat",
          actor: { kind: "agent", agentId: "brain-agent" },
          channelId: "other-conversation",
        });
        return {
          text: "No visible tool status.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Search notes" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).not.toContain("background_tool");
    expect(body).not.toContain("tool-running");
  });

  it("ignores progress notifications outside the active web-chat conversation", async () => {
    const agent: IAgentService = {
      chat: async () => {
        await harness.sendMessage("job-progress", {
          id: "batch-2",
          type: "batch",
          status: "completed",
          metadata: {
            rootJobId: "batch-2",
            operationType: "batch_processing",
            operationTarget: "/tmp/background",
            interfaceType: "web-chat",
            conversationId: "other-conversation",
          },
        });
        return {
          text: "No visible progress.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      confirmPendingAction: async () => ({
        text: "Action confirmed.",
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      }),
      invalidateAgent: (): void => {},
    };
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
              role: "user",
              parts: [{ type: "text", text: "Run batch" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).not.toContain("data-progress");
    expect(body).not.toContain("/tmp/background");
  });

  it("does not infer artifact cards from assistant text without structured cards", async () => {
    const agent = createSpyAgentService({
      text: "Started generating image wild-robot.",
      toolResults: [
        {
          toolName: "system_create",
          jobId: "job-1",
          data: {
            success: true,
            entityId: "wild-robot",
            status: "generating",
          },
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "Generate a wild robot" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("Started generating image wild-robot.");
    expect(body).toContain("data-tool-result");
    expect(body).not.toContain("data-attachment");
    expect(body).not.toContain("/api/chat/attachments/image");
  });

  it("redacts raw upload refs from streamed tool result details and approval input", async () => {
    const uploadId = "upload-00000000-0000-4000-8000-000000000888";
    const uploadArg = { kind: "upload", id: uploadId };
    const agent = createSpyAgentService({
      text: "Confirmation required.",
      toolResults: [
        {
          toolName: "system_create",
          args: {
            entityType: "document",
            upload: uploadArg,
          },
        },
      ],
      cards: [
        {
          kind: "tool-approval",
          id: "approval:call-1",
          toolCallId: "call-1",
          toolName: "system_create",
          input: {
            entityType: "document",
            upload: uploadArg,
          },
          summary: "Create document?",
          preview: "Entity type: document\nUpload: uploaded file",
          state: "approval-requested",
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "Save the upload" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-tool-result");
    expect(body).toContain("uploaded file");
    expect(body).not.toContain(uploadId);
  });

  it("streams source citation cards as Brain data parts", async () => {
    const agent = createSpyAgentService({
      text: "According to retrieved context...",
      cards: [
        {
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
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "What did we decide?" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-sources");
    expect(body).toContain("Retrieved context");
    expect(body).toContain("summary-1");
  });

  it("streams action cards as Brain data parts", async () => {
    const agent = createSpyAgentService({
      text: "Choose the next step.",
      cards: [
        {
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
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "What next?" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-actions");
    expect(body).toContain("Next steps");
    expect(body).toContain("review-draft");
  });

  it("streams attachment cards as Brain data parts", async () => {
    const agent = createSpyAgentService({
      text: "Export ready.",
      cards: [
        {
          kind: "attachment",
          id: "attachment:report-1",
          title: "Weekly export",
          description: "PDF export generated by the publish tool.",
          attachment: {
            mediaType: "application/pdf",
            url: "/media/documents/report-1",
            downloadUrl: "/media/documents/report-1?download=1",
            filename: "weekly-export.pdf",
            sizeBytes: 42_000,
            source: {
              entityType: "document",
              entityId: "report-1",
              attachmentType: "export",
            },
          },
        },
      ],
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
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
              role: "user",
              parts: [{ type: "text", text: "Export this" }],
            },
          ],
        }),
      }),
    );
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(body).toContain("data-attachment");
    expect(body).toContain("attachment:report-1");
    expect(body).toContain("Weekly export");
    expect(body).toContain("/media/documents/report-1");
    expect(body).not.toContain("tool-input-available");
  });
});
