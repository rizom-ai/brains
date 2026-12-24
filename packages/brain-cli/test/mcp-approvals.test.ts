import { describe, expect, it } from "bun:test";
import { AgentService, createBrainAgentFactory } from "@brains/ai-service";
import { mcpProtocol } from "@brains/mcp";
import { MCPService, toolConfirmationSchema } from "@brains/mcp-service";
import {
  defineServicePlugin,
  defineTool,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { Client, type CallToolResult } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { MockLanguageModelV3 } from "ai/test";

// Script only the provider. The SDK runs three calls, including a retry of
// Alpha with a fresh confirmation token, through the real service tool gate.
function proposalModel(): MockLanguageModelV3 {
  return new MockLanguageModelV3({
    doGenerate: {
      content: ["Alpha", "Beta", "Alpha"].map((title, index) => ({
        type: "tool-call" as const,
        toolCallId: `create-${index}`,
        toolName: "notes_create",
        input: JSON.stringify({ title }),
      })),
      finishReason: { unified: "tool-calls", raw: "tool-calls" },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    },
  });
}

const handle = z.object({
  approvalId: z.string().min(1),
  conversationId: z.string().min(1),
});

function decide(
  client: Client,
  approval: z.infer<typeof handle>,
  confirmed: boolean,
): Promise<CallToolResult> {
  return client.callTool({
    name: "confirm",
    arguments: { ...approval, confirmed },
  });
}

async function withNoteClients(
  run: (client: Client, downgraded: Client, saved: string[]) => Promise<void>,
): Promise<void> {
  const saved: string[] = [];
  const note = z.object({ title: z.string() });
  const notes = defineServicePlugin(
    { id: "notes", config: z.object({}) },
    {
      tools: () => [
        defineTool({
          name: "create",
          description: "Create a note",
          permission: "trusted",
          input: note,
          output: note,
          confirmation: ({ title }) => `Create ${title}?`,
          execute: ({ input }) => {
            saved.push(input.title);
            return input;
          },
        }),
      ],
    },
  );
  const logger = createSilentLogger("mcp-approvals");
  const harness = createPluginHarness({ logger });
  const shell = harness.getMockShell();
  const messageBus = shell.getMessageBus();
  const service = MCPService.createFresh(messageBus, logger);
  shell.getMCPService = (): MCPService => service;
  const agent = AgentService.createFresh(
    service,
    shell.getConversationService(),
    { getCharacter: () => shell.getIdentity() },
    { getProfile: () => shell.getProfile() },
    logger,
    {
      agentFactory: createBrainAgentFactory({
        model: proposalModel(),
        messageBus,
      }),
    },
  );
  harness.setAgentService(agent);
  const connections: Array<() => Promise<void>> = [];
  async function connect(level: "trusted" | "public"): Promise<Client> {
    const server = service.createMcpServer(level);
    const client = new Client({ name: "approval-test", version: "1" });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    connections.push(async () => {
      await client.close();
      await server.close();
    });
    await server.connect(remote);
    await client.connect(local);
    // Discover the output schemas so the SDK validates the actual replies.
    expect((await client.listTools()).tools.map((t) => t.name).sort()).toEqual([
      "chat",
      "confirm",
    ]);
    return client;
  }
  try {
    for (const [definition, name] of [
      [notes, "@fixture/notes"],
      [mcpProtocol, "@brains/mcp"],
    ] as const) {
      const [plugin] = instantiatePluginPackageDefinition(
        definition,
        {},
        { name, version: "0.0.0-test" },
        { pluginId: definition.id },
      );
      if (!plugin) throw new Error(`Missing ${name} plugin`);
      const { tools } = await harness.installPlugin(plugin);
      for (const tool of tools) service.registerTool(plugin.id, tool);
    }
    // Both connections have the same in-memory subject, but different roles.
    await run(await connect("trusted"), await connect("public"), saved);
  } finally {
    await Promise.all(connections.map((close) => close()));
    await agent.shutdown();
    await harness.reset();
  }
}

describe("MCP approvals through the agent", () => {
  it.each([false, true])(
    "cancels Beta before deciding Alpha (approved: %s) without replaying the retry",
    async (approveAlpha) => {
      await withNoteClients(async (client, downgraded, saved) => {
        const reply = await client.callTool({
          name: "chat",
          arguments: { message: "Create Alpha and Beta" },
        });
        const first = toolConfirmationSchema.parse(reply.structuredContent);
        expect(first.summary).toBe("Create Alpha?");
        expect(first.additionalConfirmations).toHaveLength(1);
        const second = first.additionalConfirmations?.[0];
        expect(second?.summary).toBe("Create Beta?");
        const alpha = handle.parse(first.args);
        const beta = handle.parse(second?.args);
        expect(beta.conversationId).toBe(alpha.conversationId);
        expect(beta.approvalId).not.toBe(alpha.approvalId);
        expect(saved).toEqual([]);

        // Losing the role must neither disclose nor consume pending requests.
        const denied = await decide(downgraded, beta, true);
        expect(denied.isError).toBe(true);
        expect(denied.structuredContent).toEqual({
          success: false,
          code: "approval_waiting",
          error: "You are not authorized to confirm this pending action.",
        });
        expect(
          (await decide(client, beta, false)).structuredContent,
        ).toMatchObject({
          success: true,
          data: {
            approvalState: "cancelled",
            conversationId: beta.conversationId,
          },
        });
        // A stale decision cannot be redirected to the remaining sibling.
        const stale = await decide(client, beta, true);
        expect(stale.isError).toBe(true);
        expect(stale.structuredContent).toMatchObject({
          success: false,
          code: "approval_expired",
        });
        expect(saved).toEqual([]);
        expect(
          (await decide(client, alpha, approveAlpha)).structuredContent,
        ).toMatchObject({
          success: true,
          data: {
            approvalState: approveAlpha ? "approved" : "cancelled",
            conversationId: alpha.conversationId,
          },
        });
        expect(saved).toEqual(approveAlpha ? ["Alpha"] : []);
      });
    },
  );
});
