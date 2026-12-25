import { describe, expect, it, mock } from "bun:test";
import { createExternalActorId, type AgentResponse } from "@brains/contracts";
import { MCPService } from "@brains/mcp-service";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createMcpPlugin } from "./mcp-plugin";
import { z } from "@brains/utils/zod";
import {
  createInterfacePluginContext,
  createMockShell,
  createPluginHarness,
  type MockShellOptions,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { createMCPTools } from "../src/tools";

type AgentService = NonNullable<MockShellOptions["agentService"]>;

function externalToolContext(userId: string): {
  interfaceType: "mcp";
  actor: { kind: "external"; externalActorId: string };
} {
  return {
    interfaceType: "mcp",
    actor: {
      kind: "external",
      externalActorId: createExternalActorId("mcp", userId),
    },
  };
}

function createAgentService(conversationIds?: string[]): AgentService {
  return {
    chat: mock(async (_message, conversationId) => {
      conversationIds?.push(conversationId);
      return {
        text: "Agent response",
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      };
    }),
    confirmPendingAction: mock(async () => ({
      text: "Confirmed",
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    })),
    invalidateAgent: mock(() => {}),
  };
}

describe("MCP tools", () => {
  it("creates a chat command tool", () => {
    const tools = createMCPTools(
      createInterfacePluginContext(
        createMockShell({ logger: createSilentLogger("mcp-tools-test") }),
        "mcp",
      ),
    );

    expect(tools.map((tool) => tool.name)).toEqual(["chat", "confirm"]);
    expect(tools[0]?.visibility).toBe("public");
    expect(tools[0]?.sideEffects).toBe("writes");
    expect(tools[0]?.agentTool).toBe(false);
    expect(tools[0]?.directMcpExposure).toBe("basic");
    expect(tools[1]?.visibility).toBe("public");
    expect(tools[1]?.sideEffects).toBe("writes");
    expect(tools[1]?.agentTool).toBe(false);
    expect(tools[1]?.directMcpExposure).toBe("basic");
  });

  it("routes chat through the shared agent entrypoint with MCP context", async () => {
    const agentService = createAgentService();
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);

    if (!chatTool) {
      throw new Error("Expected chat tool");
    }

    const response = await chatTool.handler(
      { message: "Save this note", conversationId: "client-conversation" },
      {
        interfaceType: "mcp",
        actor: {
          kind: "user",
          userId: "operator-1",
          canonicalId: "user:operator-1",
        },
        displayName: "Mira",
        conversationId: "session-conversation",
        channelId: "session-1",
        channelName: "MCP Session",
        userPermissionLevel: "admin",
        isAnchor: true,
      },
    );

    expect(response).toEqual({
      success: true,
      data: {
        text: "Agent response",
        conversationId: "client-conversation",
      },
    });
    expect(agentService.chat).toHaveBeenCalledWith(
      "Save this note",
      expect.stringMatching(/^mcp:[a-f0-9]{16}:client-conversation$/),
      {
        userPermissionLevel: "admin",
        isAnchor: true,
        onlyAskerReads: true,
        interfaceType: "mcp",
        channelId: "session-1",
        channelName: "MCP Session",
        actor: {
          identity: {
            kind: "user",
            userId: "operator-1",
            canonicalId: "user:operator-1",
          },
          interfaceType: "mcp",
          role: "user",
          displayName: "Mira",
        },
      },
    );
  });

  it("asks as a guest, alone, for a signed-in Public account", async () => {
    const agentService = createAgentService();
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const [chatTool] = createMCPTools(
      createInterfacePluginContext(shell, "mcp"),
    );
    if (!chatTool) throw new Error("Expected chat tool");
    expect(chatTool.visibility).toBe("public");
    await chatTool.handler(
      { message: "What did the board decide?" },
      {
        interfaceType: "mcp",
        actor: { kind: "user", userId: "guest-1" },
        userPermissionLevel: "public",
      },
    );
    expect(agentService.chat).toHaveBeenCalledWith(
      "What did the board decide?",
      expect.any(String),
      expect.objectContaining({
        userPermissionLevel: "public",
        onlyAskerReads: true,
      }),
    );
  });

  it("returns a turn that ended in an error as a failed call", async () => {
    const agentService = createAgentService();
    const declined =
      "The AI provider declined this request. Try rephrasing your message.";
    agentService.chat = mock(async () => ({
      text: declined,
      error: declined,
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    }));
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const [chatTool] = createMCPTools(
      createInterfacePluginContext(shell, "mcp"),
    );
    if (!chatTool) throw new Error("Expected chat tool");

    const response = await chatTool.handler(
      { message: "Summarize my notes" },
      {
        interfaceType: "mcp",
        actor: { kind: "user", userId: "operator-1" },
        userPermissionLevel: "admin",
      },
    );

    expect(response).toEqual({ success: false, error: declined });
  });

  it("scopes MCP session conversation ids to the verified caller", async () => {
    const agentService = createAgentService();
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);

    if (!chatTool) {
      throw new Error("Expected chat tool");
    }

    await chatTool.handler(
      { message: "Continue" },
      {
        ...externalToolContext("operator-1"),
        conversationId: "session-conversation",
        userPermissionLevel: "trusted",
      },
    );

    expect(agentService.chat).toHaveBeenCalledWith(
      "Continue",
      expect.stringMatching(/^mcp:[a-f0-9]{16}:session-conversation$/),
      expect.objectContaining({ userPermissionLevel: "trusted" }),
    );
    // Nobody is known behind the caller, so nor is who reads the answer.
    expect(agentService.chat).toHaveBeenCalledWith(
      "Continue",
      expect.any(String),
      expect.not.objectContaining({ onlyAskerReads: true }),
    );
  });

  it("creates an isolated conversation when the caller omits one", async () => {
    const conversationIds: string[] = [];
    const agentService = createAgentService(conversationIds);
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);
    if (!chatTool) throw new Error("Expected chat tool");

    const first = await chatTool.handler(
      { message: "First" },
      externalToolContext("operator-1"),
    );
    const second = await chatTool.handler(
      { message: "Second" },
      externalToolContext("operator-1"),
    );

    const conversationResponseSchema = z.object({
      data: z.object({ conversationId: z.string() }),
    });
    const firstConversation =
      conversationResponseSchema.parse(first).data.conversationId;
    const secondConversation =
      conversationResponseSchema.parse(second).data.conversationId;
    expect(firstConversation).toStartWith("conversation-");
    expect(secondConversation).toStartWith("conversation-");
    expect(secondConversation).not.toBe(firstConversation);
    expect(conversationIds[0]).not.toBe(conversationIds[1]);
  });

  it("partitions the same conversation handle by caller", async () => {
    const conversationIds: string[] = [];
    const agentService = createAgentService(conversationIds);
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);
    if (!chatTool) throw new Error("Expected chat tool");

    for (const userId of ["operator-1", "operator-2"]) {
      await chatTool.handler(
        { message: "Continue", conversationId: "shared-handle" },
        externalToolContext(userId),
      );
    }

    expect(conversationIds[0]).not.toBe(conversationIds[1]);
  });

  it("replies with the answer and read-your-writes handles, not raw tool results", async () => {
    const toolResults = [
      {
        toolName: "system_create",
        args: { entityType: "note", title: "Note" },
        data: { entityId: "note-1", status: "queued", jobId: "job-1" },
      },
      {
        toolName: "system_update",
        args: { type: "note" },
        jobId: "job-2",
        data: { id: "note-2" },
      },
    ];
    const agentService: AgentService = {
      ...createAgentService(),
      chat: mock(async () => ({
        text: "Created note.",
        toolResults,
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      })),
    };
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);

    if (!chatTool) {
      throw new Error("Expected chat tool");
    }

    const response = await chatTool.handler(
      { message: "Save note" },
      externalToolContext("operator-1"),
    );

    expect(response).toEqual({
      success: true,
      data: {
        text: "Created note.",
        conversationId: expect.stringMatching(/^conversation-/),
        readYourWrites: [
          {
            toolName: "system_create",
            entityType: "note",
            entityId: "note-1",
            jobId: "job-1",
          },
          {
            toolName: "system_update",
            entityType: "note",
            entityId: "note-2",
            jobId: "job-2",
          },
        ],
      },
    });
  });

  it("shows exact peer reviews over MCP without disclosing replay credentials", async () => {
    const agentService: AgentService = {
      ...createAgentService(),
      chat: async () => ({
        text: "Nothing sent yet.",
        pendingConfirmations: ["agent_call", "network_ask"].map(
          (toolName, index) => ({
            id: `approval:peer-${index}`,
            toolName,
            summary: "To: peer.example",
            preview: "Exact  message\nnext line",
            args: {
              confirmed: true,
              confirmationToken: "private",
              message: "Exact  message\nnext line",
            },
          }),
        ),
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      }),
    };
    const shell = createMockShell({
      logger: createSilentLogger("peer-review"),
      agentService,
    });
    const [chat] = createMCPTools(createInterfacePluginContext(shell, "mcp"));
    if (!chat) throw new Error("Expected chat tool");
    const response = await chat.handler(
      { message: "Ask" },
      externalToolContext("operator"),
    );
    const preview = {
      summary: "To: peer.example",
      preview: "Exact  message\nnext line",
    };
    expect(response).toMatchObject({
      ...preview,
      args: { approvalId: "approval:peer-0" },
      additionalConfirmations: [
        { ...preview, args: { approvalId: "approval:peer-1" } },
      ],
    });
    expect(JSON.stringify(response)).not.toContain("private");
  });

  it("maps pending confirmations to MCP confirmation responses", async () => {
    const agentService: AgentService = {
      ...createAgentService(),
      chat: mock(async () => ({
        text: "Here is the note.\n\nConfirmation required.",
        pendingConfirmations: [
          {
            id: "approval-1",
            toolCallId: "call-1",
            toolName: "system_create",
            summary: "Create note?",
            args: { entityType: "base", title: "Note" },
          },
        ],
        usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      })),
    };
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [chatTool] = createMCPTools(context);

    if (!chatTool) {
      throw new Error("Expected chat tool");
    }

    const response = await chatTool.handler(
      { message: "Save note" },
      externalToolContext("operator-1"),
    );

    // The reply the agent wrote reaches the MCP client with the request.
    expect(response).toEqual({
      needsConfirmation: true,
      toolName: "system_create",
      summary: "Create note?",
      text: "Here is the note.\n\nConfirmation required.",
      args: {
        approvalId: "approval-1",
        conversationId: expect.stringMatching(/^conversation-/),
        toolCallId: "call-1",
        originalArgs: { entityType: "base", title: "Note" },
      },
    });
  });

  it("carries each decision and its outcome over the protocol without reporting refused or failed approvals as success", async () => {
    const logger = createSilentLogger("mcp-approvals");
    const harness = createPluginHarness({ logger });
    const shell = harness.getMockShell();
    const service = MCPService.createFresh(shell.getMessageBus(), logger);
    shell.getMCPService = (): MCPService => service;
    const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    const first = {
      id: "first",
      toolName: "system_create",
      summary: "Save?",
      args: {},
    };
    const second = {
      id: "second",
      toolName: "system_update",
      summary: "Edit?",
      preview: "Changes",
      args: {},
    };
    const replies: Record<string, AgentResponse> = {
      expired: { text: "No pending action.", approvalState: "expired", usage },
      waiting: {
        text: "Not authorized.",
        approvalState: "waiting",
        pendingConfirmations: [second],
        usage,
      },
      failed: {
        text: "Action receipt",
        cards: [
          {
            kind: "tool-approval",
            id: "failed",
            toolName: "save",
            summary: "Save?",
            state: "output-error",
            error: "Conflict",
          },
        ],
        usage,
      },
      first: {
        text: "Saved",
        cards: [{ kind: "tool-approval", ...first, state: "output-available" }],
        usage,
      },
      followup: {
        text: "Saved. Another change needs approval.",
        cards: [
          {
            kind: "tool-approval",
            ...first,
            id: "followup",
            state: "output-available",
          },
        ],
        pendingConfirmations: [second],
        usage,
      },
      second: {
        text: "Cancelled",
        cards: [{ kind: "tool-approval", ...second, state: "output-denied" }],
        usage,
      },
    };
    harness.setAgentService({
      ...createAgentService(),
      chat: async () => ({
        text: "Review both",
        pendingConfirmations: [first, second],
        usage,
      }),
      confirmPendingAction: async (_conversation, _confirmed, id) => {
        const reply = replies[id];
        if (!reply) throw new Error("Unexpected decision");
        return reply;
      },
    });
    const plugin = createMcpPlugin().createProtocolPlugin();
    const { tools } = await harness.installPlugin(plugin);
    for (const tool of tools) service.registerTool(plugin.id, tool);
    const server = service.createMcpServer("trusted");
    const [local, remote] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "approval-test", version: "1" });
    await server.connect(remote);
    await client.connect(local);
    try {
      // Exercise the SDK's validation against the advertised response schemas.
      await client.listTools();
      const conversationId = "test-approval";
      const request = await client.callTool({
        name: "chat",
        arguments: { message: "Save and edit", conversationId },
      });
      expect(request.structuredContent).toMatchObject({
        needsConfirmation: true,
        summary: "Save?",
        args: { approvalId: "first", conversationId },
        additionalConfirmations: [
          {
            needsConfirmation: true,
            summary: "Edit?",
            preview: "Changes",
            args: { approvalId: "second", conversationId },
          },
        ],
      });
      const followup = await client.callTool({
        name: "confirm",
        arguments: { conversationId, approvalId: "followup", confirmed: true },
      });
      expect(followup.structuredContent).toMatchObject({
        approvalState: "approved",
        needsConfirmation: true,
        args: { approvalId: "second", conversationId },
      });
      for (const id of ["expired", "waiting", "failed", "second", "first"]) {
        const result = await client.callTool({
          name: "confirm",
          arguments: {
            conversationId,
            approvalId: id,
            confirmed: id !== "second",
          },
        });
        if (id === "first" || id === "second") {
          expect(result.isError).not.toBe(true);
          expect(result.structuredContent).toMatchObject({
            success: true,
            data: {
              conversationId,
              approvalState: id === "first" ? "approved" : "cancelled",
            },
          });
        } else {
          expect(result.isError).toBe(true);
          expect(result.structuredContent).toEqual({
            success: false,
            code: `approval_${id}`,
            error: id === "failed" ? "Conflict" : replies[id]?.text,
          });
        }
      }
    } finally {
      await client.close();
      await server.close();
      await harness.reset();
    }
  });

  it("resolves pending confirmations through the shared agent entrypoint", async () => {
    const agentService = createAgentService();
    const shell = createMockShell({
      logger: createSilentLogger("mcp-tools-test"),
      agentService,
    });
    const context = createInterfacePluginContext(shell, "mcp");
    const [, confirmTool] = createMCPTools(context);

    if (!confirmTool) {
      throw new Error("Expected confirm tool");
    }

    const response = await confirmTool.handler(
      {
        approvalId: "approval-1",
        confirmed: true,
        conversationId: "client-conversation",
      },
      {
        ...externalToolContext("operator-1"),
        conversationId: "session-conversation",
        channelId: "session-1",
        channelName: "MCP Session",
        userPermissionLevel: "admin",
      },
    );

    expect(response).toEqual({
      success: true,
      data: {
        text: "Confirmed",
        conversationId: "client-conversation",
      },
    });
    expect(agentService.confirmPendingAction).toHaveBeenCalledWith(
      expect.stringMatching(/^mcp:[a-f0-9]{16}:client-conversation$/),
      true,
      "approval-1",
      {
        userPermissionLevel: "admin",
        isAnchor: false,
        interfaceType: "mcp",
        channelId: "session-1",
        channelName: "MCP Session",
        actor: {
          identity: {
            kind: "external",
            externalActorId: createExternalActorId("mcp", "operator-1"),
          },
          interfaceType: "mcp",
          role: "user",
        },
      },
    );
  });
});
