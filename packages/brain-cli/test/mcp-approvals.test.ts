import { describe, expect, it, setSystemTime } from "bun:test";
import { join } from "node:path";
import { createA2AInterface, type A2AInterfaceDeps } from "@brains/a2a";
import {
  createFakePeerFetch,
  readSeedPeers,
  SEED_PEER_ADDRESS,
} from "@brains/ai-evaluation";
import { AgentService, createBrainAgentFactory } from "@brains/ai-service";
import { mcpProtocol } from "@brains/mcp";
import {
  MCPService,
  toolConfirmationSchema,
  type ToolVisibility,
} from "@brains/mcp-service";
import {
  defineServicePlugin,
  defineTool,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { requestedUrl } from "@brains/utils/safe-public-fetch";
import { z } from "@brains/utils/zod";
import { Client, type CallToolResult } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { MockLanguageModelV3 } from "ai/test";

// Each turn starts numbering calls at zero, as a provider may do.
function proposals(
  ...titles: string[]
): Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>> {
  return {
    content: titles.map((title, index) => ({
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
  };
}

const handle = z.object({
  approvalId: z.string().min(1),
  conversationId: z.string().min(1),
});

type Handle = z.infer<typeof handle>;

function decide(
  client: Client,
  approval: Handle,
  confirmed: boolean,
): Promise<CallToolResult> {
  return client.callTool({
    name: "confirm",
    arguments: { ...approval, confirmed },
  });
}

interface ApprovalFixture {
  client: Client;
  connect: (userId: string, level: ToolVisibility) => Promise<Client>;
  saved: string[];
  model: MockLanguageModelV3;
}

async function withApprovalClient(
  turns: ReturnType<typeof proposals>[],
  run: (fixture: ApprovalFixture) => Promise<void>,
  peer?: A2AInterfaceDeps,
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
  const conversations = shell.getConversationService();
  const messages: Awaited<ReturnType<typeof conversations.getMessages>> = [];
  conversations.addMessage = async ({
    conversationId,
    role,
    content,
    metadata,
  }): Promise<void> => {
    messages.push({
      id: `msg-${messages.length}`,
      conversationId,
      role,
      content,
      timestamp: new Date().toISOString(),
      metadata: metadata ? JSON.stringify(metadata) : null,
    });
  };
  conversations.getMessages = async (id): Promise<typeof messages> =>
    messages.filter((message) => message.conversationId === id);
  const model = new MockLanguageModelV3({ doGenerate: turns });
  const agent = AgentService.createFresh(
    service,
    conversations,
    { getCharacter: () => shell.getIdentity() },
    { getProfile: () => shell.getProfile() },
    logger,
    {
      pendingApprovalTtlMs: 60_000,
      agentFactory: createBrainAgentFactory({ model, messageBus }),
    },
  );
  harness.setAgentService(agent);
  const connections: Array<() => Promise<void>> = [];
  async function connect(
    userId: string,
    level: ToolVisibility,
  ): Promise<Client> {
    const server = service.createMcpServer(level);
    const client = new Client({ name: "approval-test", version: "1" });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    // Supply the verified identity as transport context, not tool arguments.
    const send = local.send.bind(local);
    local.send = (message, options): Promise<void> =>
      send(message, {
        ...options,
        authInfo: {
          clientId: "approval-test",
          token: "test",
          scopes: ["mcp"],
          extra: { actor: { kind: "user", userId } },
        },
      });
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
      ...(peer ? [[createA2AInterface(peer), "@brains/a2a"] as const] : []),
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
    const client = await connect("alice", "trusted");
    await run({ client, connect, saved, model });
  } finally {
    await Promise.all(connections.map((close) => close()));
    await agent.shutdown();
    await harness.reset();
  }
}

async function withPendingNotes(
  run: (
    fixture: ApprovalFixture & { alpha: Handle; beta: Handle },
  ) => Promise<void>,
): Promise<void> {
  // The first turn retries Alpha with a fresh gate token.
  await withApprovalClient(
    [proposals("Alpha", "Beta", "Alpha"), proposals("Gamma")],
    async ({ client, connect, saved, model }) => {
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
      await run({ client, connect, alpha, beta, saved, model });
    },
  );
}

describe("MCP approvals through the agent", () => {
  it("contacts only the reviewed fake peer after its requester approves once", async () => {
    const agent = "yeehaa.example";
    const message = "First  line.\nWhat about ecosystem architecture?";
    const proposal = proposals();
    proposal.content = [
      {
        type: "tool-call",
        toolCallId: "ask",
        toolName: "agent_call",
        input: JSON.stringify({ agent, message }),
      },
    ];
    const answer = createFakePeerFetch(
      readSeedPeers(join(import.meta.dir, "../eval-content/core")),
      async () => {
        throw new Error("No external requests in this test");
      },
    );
    const requests: string[] = [];
    await withApprovalClient(
      [proposal],
      async ({ client, connect }) => {
        const reply = await client.callTool({
          name: "chat",
          arguments: { message: `Ask ${agent}: ${message}` },
        });
        expect(requests).toEqual([]);
        const review = toolConfirmationSchema.parse(reply.structuredContent);
        expect(review.summary).toBe(`To: ${agent}`);
        expect(review.preview).toBe(message);
        expect(JSON.stringify(reply)).not.toContain("confirmationToken");
        const approval = handle.parse(review.args);
        const other = await connect("bob", "admin");
        const denied = await decide(other, approval, true);
        expect(denied.isError).toBe(true);
        expect(denied.structuredContent).toEqual({
          success: false,
          code: "approval_expired",
          error: "No pending action to confirm.",
        });
        expect(JSON.stringify(denied)).not.toMatch(
          /First\s+line|ecosystem architecture|yeehaa\.example|preview|originalArgs|confirmationToken/,
        );
        expect(requests).toEqual([]);
        const result = await decide(client, approval, true);
        expect(result.structuredContent).toMatchObject({
          success: true,
          data: { approvalState: "approved" },
        });
        expect(JSON.stringify(result.structuredContent)).toContain(
          "the eval's stand-in for yeehaa.example",
        );
        expect((await decide(client, approval, true)).isError).toBe(true);
        expect(requests).toEqual([
          `GET https://${agent}/.well-known/agent-card.json`,
          `POST https://${agent}/a2a`,
        ]);
      },
      {
        resolveHostname: async () => [SEED_PEER_ADDRESS],
        fetch: async (url, init) => {
          requests.push(`${init?.method ?? "GET"} ${requestedUrl(url, init)}`);
          if (init?.method === "POST")
            expect(String(init.body)).toContain(JSON.stringify(message));
          return answer(url, init);
        },
      },
    );
  });

  it.each([false, true])(
    "cancels Beta before deciding Alpha (approved: %s) without replaying the retry",
    async (approveAlpha) => {
      await withPendingNotes(
        async ({ client, connect, alpha, beta, saved }) => {
          // Losing the role must neither disclose nor consume pending requests.
          const downgraded = await connect("alice", "public");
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
        },
      );
    },
  );

  it.each(["trusted", "admin"] as const)(
    "isolates the same conversation handle from another %s caller",
    async (level) => {
      await withPendingNotes(
        async ({ client, connect, alpha, saved, model }) => {
          const other = await connect("bob", level);
          const denied = await decide(other, alpha, true);
          expect(denied.isError).toBe(true);
          expect(denied.structuredContent).toEqual({
            success: false,
            code: "approval_expired",
            error: "No pending action to confirm.",
          });
          // A fresh turn using the same handle must not replace Alice's pending actions.
          const reply = await other.callTool({
            name: "chat",
            arguments: {
              message: "Create Gamma",
              conversationId: alpha.conversationId,
            },
          });
          expect(reply.structuredContent).toMatchObject({
            needsConfirmation: true,
            summary: "Create Gamma?",
          });
          const prompt = JSON.stringify(model.doGenerateCalls[1]?.prompt);
          expect(prompt).toContain("Create Gamma");
          expect(prompt).not.toContain("Create Alpha and Beta");
          expect(saved).toEqual([]);
          expect(
            (await decide(client, alpha, true)).structuredContent,
          ).toMatchObject({ data: { approvalState: "approved" } });
          expect(saved).toEqual(["Alpha"]);
        },
      );
    },
  );

  it("does not extend Alpha's lifetime when Beta is cancelled", async () => {
    await withPendingNotes(async ({ client, alpha, beta, saved }) => {
      const start = Date.now();
      try {
        setSystemTime(start + 45_000);
        expect(
          (await decide(client, beta, false)).structuredContent,
        ).toMatchObject({ data: { approvalState: "cancelled" } });
        setSystemTime(start + 61_000);
        const late = await decide(client, alpha, true);
        expect(late.isError).toBe(true);
        expect(late.structuredContent).toMatchObject({
          success: false,
          code: "approval_expired",
        });
        expect(saved).toEqual([]);
      } finally {
        setSystemTime();
      }
    });
  });

  it.each([
    [true, true],
    [true, false],
    [false, true],
  ] as const)(
    "accepts only one concurrent decision for Alpha (%s vs %s) without affecting Beta",
    async (a, b) => {
      await withPendingNotes(
        async ({ client, connect, alpha, beta, saved }) => {
          const second = await connect("alice", "trusted");
          const [first, other, sibling] = await Promise.all([
            decide(client, alpha, a),
            decide(second, alpha, b),
            decide(second, beta, false),
          ]);
          // Either connection may win. Only that decision may affect storage.
          const [winner, loser, approved] = first.isError
            ? ([other, first, b] as const)
            : ([first, other, a] as const);
          expect(winner.structuredContent).toMatchObject({
            success: true,
            data: { approvalState: approved ? "approved" : "cancelled" },
          });
          expect(loser.isError).toBe(true);
          expect(loser.structuredContent).toMatchObject({
            success: false,
            code: "approval_expired",
          });
          expect(sibling.structuredContent).toMatchObject({
            data: { approvalState: "cancelled" },
          });
          expect(saved).toEqual(approved ? ["Alpha"] : []);
        },
      );
    },
  );

  it("does not apply an old decision when the provider reuses a call ID in a later turn", async () => {
    await withPendingNotes(async ({ client, alpha, beta, saved, model }) => {
      await decide(client, beta, false);
      await decide(client, alpha, false);
      const next = await client.callTool({
        name: "chat",
        arguments: {
          message: "Create Gamma",
          conversationId: alpha.conversationId,
        },
      });
      const gamma = handle.parse(
        toolConfirmationSchema.parse(next.structuredContent).args,
      );
      for (const confirmed of [true, false]) {
        const replay = await decide(client, alpha, confirmed);
        expect(saved).toEqual([]);
        expect(replay.isError).toBe(true);
        expect(replay.structuredContent).toMatchObject({
          success: false,
          code: "approval_expired",
        });
      }
      expect(gamma.approvalId).not.toBe(alpha.approvalId);
      // Positive control: unlike Bob's turn, Alice's next turn has her history.
      expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain(
        "Create Alpha and Beta",
      );
      expect(
        (await decide(client, gamma, true)).structuredContent,
      ).toMatchObject({ data: { approvalState: "approved" } });
      expect(saved).toEqual(["Gamma"]);
    });
  });
});
