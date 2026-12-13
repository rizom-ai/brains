import { describe, expect, it } from "bun:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { MCPService } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import type { StudioWorkspaceActor } from "@brains/plugins";
import {
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";

import { createUnifiedInboxPlugin } from "./unified-inbox-plugin";

const textToolResponseSchema = z.object({
  content: z
    .array(z.object({ type: z.literal("text"), text: z.string() }))
    .min(1),
});

const admin: StudioWorkspaceActor = {
  interfaceType: "agent",
  userId: "admin-user",
  actor: { kind: "user", userId: "admin-user" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

describe("unified inbox headless reader", () => {
  it("serves the agent its Inbox workspace without HTTP, Studio, or Dashboard plugins", async () => {
    const harness = createPluginHarness({
      logContext: "unified-inbox-headless-test",
    });
    const shell = harness.getMockShell();
    const { registered } = recordStudioWorkspaces(shell, { host: false });
    shell.getInboxRegistry().registerSource("mail-plugin", {
      sourceId: "mail-items",
      displayName: "Email Triage",
      list: async () => [
        {
          id: "mail-high",
          title: "Attention mail-high",
          receivedAt: "2026-08-04T10:00:00.000Z",
          urgency: "high",
          actions: [{ id: "dismiss", label: "Dismiss" }],
        },
      ],
      act: async () => undefined,
    });
    const plugin = createUnifiedInboxPlugin();
    const capabilities = await harness.installPlugin(plugin);
    await harness.finalizeRegistration();
    await plugin.ready?.();

    expect(shell.servesHttp()).toBe(false);
    expect(shell.hasPlugin("studio")).toBe(false);
    expect(shell.hasPlugin("dashboard")).toBe(false);
    expect(capabilities.tools.map(({ name }) => name)).toEqual(["inbox_list"]);
    expect(plugin.getWebRoutes?.()).toEqual([]);
    expect(shell.getDataSourceRegistry().has("unified-inbox:inbox")).toBe(
      false,
    );
    expect((await shell.getAppInfo()).interactions).not.toContainEqual(
      expect.objectContaining({ id: "unified-inbox" }),
    );
    expect(registered.map(({ id }) => id)).toEqual(["unified-inbox:inbox"]);

    const registry = shell.getStudioWorkspaceRegistry();
    expect(registry.workspaceUrlOf("unified-inbox:inbox")).toBeUndefined();
    const agent = registry.get("unified-inbox:inbox")?.agent;
    if (!agent) throw new Error("The Inbox has no agent surface");
    expect(await agent.dataProvider(admin, {})).toMatchObject({
      snapshot: {
        total: 1,
        entries: [{ item: { title: "Attention mail-high" } }],
      },
    });
  });

  it("answers over the MCP protocol without browser plugins or sources", async () => {
    const harness = createPluginHarness({
      logContext: "unified-inbox-headless-test",
    });
    const plugin = createUnifiedInboxPlugin();
    const capabilities = await harness.installPlugin(plugin);
    await harness.finalizeRegistration();
    await plugin.ready?.();

    const shell = harness.getMockShell();
    expect(shell.servesHttp()).toBe(false);
    expect(shell.hasPlugin("studio")).toBe(false);
    expect(shell.hasPlugin("dashboard")).toBe(false);

    const mcpService = MCPService.createFresh(
      shell.getMessageBus(),
      shell.getLogger(),
    );
    mcpService.setProtocolMode("debug");
    for (const tool of capabilities.tools) {
      mcpService.registerTool(plugin.id, tool);
    }

    const client = new Client({
      name: "unified-inbox-headless-test",
      version: "1.0.0",
    });
    const mcpServer = mcpService.createMcpServer("admin");
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await mcpServer.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name)).toContain("inbox_list");

      const response = textToolResponseSchema.parse(
        await client.callTool({
          name: "inbox_list",
          arguments: {},
        }),
      );
      const content = response.content[0];
      if (content?.type !== "text") {
        throw new Error("Expected inbox_list text response");
      }
      expect(JSON.parse(content.text)).toEqual({
        success: true,
        data: { entries: [], errors: [], total: 0 },
      });
    } finally {
      await client.close();
      await mcpServer.close();
    }
  });
});
