import { describe, expect, test } from "bun:test";
import {
  McpServer,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import type {
  IMCPTransport,
  MCPProtocolMode,
  ToolConfirmation,
} from "@brains/mcp-service";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import {
  MCPProtocolAgentService,
  type TurnEventBus,
} from "../src/mcp-protocol-agent-service";
import { TestRunner } from "../src/test-runner";

function toolResult(payload: Record<string, unknown>): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
  isError?: boolean;
} {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    ...(payload["success"] === false && { isError: true }),
  };
}

type TurnHandler = (message: { payload: unknown }) => { noop: true };

/** The brain's bus as far as turn events go: who listens, and what a turn says. */
function createTurnBus(): {
  bus: TurnEventBus;
  announce: (conversationId: string, toolResults: unknown[]) => void;
} {
  const handlers: TurnHandler[] = [];
  return {
    bus: {
      subscribe: (type, handler) => {
        if (type === "agent:turn-completed") handlers.push(handler);
        return (): void => {
          handlers.splice(handlers.indexOf(handler), 1);
        };
      },
    },
    announce: (conversationId, toolResults): void => {
      for (const handler of handlers)
        handler({ payload: { conversationId, toolResults } });
    },
  };
}

function createTransport(options: { extraTool?: boolean } = {}): {
  transport: IMCPTransport;
  bus: TurnEventBus;
  protocolModes: MCPProtocolMode[];
  permissions: UserPermissionLevel[];
} {
  const protocolModes: MCPProtocolMode[] = [];
  const permissions: UserPermissionLevel[] = [];
  const turns = createTurnBus();
  const approvals = new Map<string, string>();
  let nextApproval = 0;
  let isAnchor = false;

  const transport: IMCPTransport = {
    getMcpServer: () => createServer(options.extraTool ?? false),
    createMcpServer: (permissionLevel = "admin") => {
      permissions.push(permissionLevel);
      return createServer(options.extraTool ?? false);
    },
    setPermissionLevel: () => undefined,
    setAnchorStatus: (nextIsAnchor) => {
      isAnchor = nextIsAnchor;
    },
    setProtocolMode: (mode) => {
      protocolModes.push(mode);
    },
  };

  function createServer(extraTool: boolean): McpServer {
    const server = new McpServer({ name: "eval-test", version: "1.0.0" });
    server.registerTool(
      "chat",
      {
        inputSchema: {
          message: z.string(),
          conversationId: z.string(),
        },
      },
      ({ message, conversationId }) => {
        if (message === "legacy") {
          return {
            content: toolResult({ success: false, error: DECLINED }).content,
          };
        }
        if (message === "structured only") {
          return {
            content: [],
            structuredContent: {
              success: true,
              data: { text: "Structured answer", conversationId },
            },
          };
        }
        if (message === "invalid") {
          turns.announce(`mcp:caller-scope:${conversationId}`, [
            { toolName: "system_get", data: { id: "discarded" } },
          ]);
          return {
            isError: true,
            content: [
              { type: "text" as const, text: "Input validation error" },
            ],
          };
        }
        if (message === "declined") {
          return toolResult({ success: false, error: DECLINED });
        }
        if (message === "two requests") {
          const request = (approvalId: string): ToolConfirmation => ({
            needsConfirmation: true,
            toolName: "system_create",
            summary: `Save ${approvalId}?`,
            args: {
              approvalId,
              conversationId,
              originalArgs: { title: approvalId },
            },
          });
          return toolResult({
            ...request("one"),
            additionalConfirmations: [request("two")],
          });
        }
        if (message === "write" || message === "write with reply") {
          const approvalId = `approval-${++nextApproval}`;
          approvals.set(conversationId, approvalId);
          return toolResult({
            needsConfirmation: true,
            toolName: "system_create",
            summary: "Save the note?",
            ...(message === "write with reply"
              ? { text: "Here is the note.\n\nConfirmation required." }
              : {}),
            completionSummary: "Saved the note.",
            preview: "MCP Basic Evidence Note",
            args: {
              approvalId,
              toolCallId: "call-1",
              originalArgs: { entityType: "note" },
              conversationId,
            },
          });
        }
        // The brain announces the turn under its own conversation id, then
        // replies with the answer alone.
        turns.announce(`mcp:caller-scope:${conversationId}`, [
          {
            toolName: "system_get",
            args: { entityType: "note", id: "seeded-note" },
            data: { id: "seeded-note" },
          },
        ]);
        turns.announce("mcp:caller-scope:another-conversation", [
          { toolName: "system_delete", data: { id: "unrelated" } },
        ]);
        return toolResult({
          success: true,
          data: {
            text: `${isAnchor ? "anchor" : "member"} response`,
            conversationId,
          },
        });
      },
    );
    server.registerTool(
      "confirm",
      {
        inputSchema: {
          approvalId: z.string(),
          confirmed: z.boolean(),
          conversationId: z.string(),
        },
      },
      ({ conversationId, approvalId, confirmed }) => {
        if (approvalId !== approvals.get(conversationId))
          return toolResult({ success: false, error: "Approval not found" });
        approvals.delete(conversationId);
        if (!confirmed)
          return toolResult({
            success: true,
            data: { text: "Action cancelled", conversationId },
          });
        turns.announce(`mcp:caller-scope:${conversationId}`, [
          { toolName: "system_create", data: { id: "mcp-basic-evidence" } },
        ]);
        return toolResult({
          success: true,
          data: { text: "Completed: saved note", conversationId },
        });
      },
    );
    if (extraTool) {
      server.registerTool(
        "system_search",
        { inputSchema: { query: z.string() } },
        () => toolResult({ text: "raw read" }),
      );
    }
    return server;
  }

  return { transport, bus: turns.bus, protocolModes, permissions };
}

/** Answers each request the way a stateless HTTP MCP endpoint does. */
function serveOverHttp(
  transport: IMCPTransport,
  authorizations: Array<string | null> = [],
): (url: string | URL, init?: RequestInit) => Promise<Response> {
  return async (url, init) => {
    const request = new Request(url, init);
    authorizations.push(request.headers.get("authorization"));
    const server = transport.getMcpServer();
    const http = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(http);
    return http.handleRequest(request);
  };
}

const DECLINED =
  "The AI provider declined this request. Try rephrasing your message.";

describe("MCPProtocolAgentService", () => {
  test("reads a failed chat call as a turn that ended in an error", async () => {
    const { transport, bus } = createTransport();
    const service = await MCPProtocolAgentService.connect(transport, bus);

    try {
      const response = await service.chat("declined", "conversation-1", {
        userPermissionLevel: "public",
      });

      expect(response.text).toBe(DECLINED);
      expect(response.error).toBe(DECLINED);
    } finally {
      await service.close();
    }
  });

  test("scores a declined turn once and continues with the next turn", async () => {
    const { transport, bus } = createTransport();
    const service = await MCPProtocolAgentService.connect(transport, bus);
    try {
      const result = await TestRunner.createFresh(service).runTest({
        id: "mcp-recovery",
        name: "Recover after a declined turn",
        type: "multi_turn",
        turns: [
          { userMessage: "declined" },
          {
            userMessage: "read",
            successCriteria: {
              expectedTools: [{ toolName: "system_get", shouldBeCalled: true }],
            },
          },
        ],
        successCriteria: {},
      });
      expect(result.passed).toBe(false);
      expect(result.failures).toEqual([
        expect.objectContaining({
          criterion: "providerDeclined",
          actual: DECLINED,
        }),
      ]);
      expect(result.turnResults[1]?.assistantResponse).toBe("member response");
    } finally {
      await service.close();
    }
  });

  test("reads structured and legacy replies without treating protocol errors as agent turns", async () => {
    const { transport, bus } = createTransport();
    const service = await MCPProtocolAgentService.connect(transport, bus);
    try {
      expect((await service.chat("legacy", "c")).error).toBe(DECLINED);
      await expect(service.chat("invalid", "c")).rejects.toThrow(
        "Input validation error",
      );
      const next = await service.chat("structured only", "c");
      expect(next.text).toBe("Structured answer");
      expect(next.toolResults).toBeUndefined();
    } finally {
      await service.close();
    }
  });

  test("can request and approve a fresh action after a failed confirmation and cancellation over HTTP", async () => {
    const { transport } = createTransport();
    const service = await MCPProtocolAgentService.connectRemote({
      url: "http://brain.test",
      fetch: serveOverHttp(transport),
    });
    const context = { userPermissionLevel: "admin" as const };
    try {
      const failed = await service.confirmPendingAction(
        "c",
        true,
        "expired",
        context,
      );
      expect(failed.error).toBe("Approval not found");
      expect(failed.pendingConfirmations).toBeUndefined();
      for (const approved of [false, true]) {
        const request = await service.chat("write", "c", context);
        const approval = request.pendingConfirmations?.[0];
        if (!approval) throw new Error("No approval requested");
        const answer = await service.confirmPendingAction(
          "c",
          approved,
          approval.id,
          context,
        );
        expect(answer.text).toBe(
          approved ? "Completed: saved note" : "Action cancelled",
        );
        expect(answer.error).toBeUndefined();
      }
    } finally {
      await service.close();
    }
  });

  test("refuses a turn with attachments, which basic MCP chat cannot carry", async () => {
    const { transport, bus } = createTransport();
    const service = await MCPProtocolAgentService.connect(transport, bus);

    try {
      const refused = service.chat("describe that picture", "conversation-1", {
        userPermissionLevel: "admin",
        attachments: [
          {
            kind: "file",
            filename: "robot.png",
            mediaType: "image/png",
            data: new Uint8Array([1, 2, 3]),
          },
        ],
      });
      expect(
        await refused.then(
          () => null,
          (error: unknown) => error,
        ),
      ).toEqual(
        new Error(
          "Basic MCP chat carries no attachments: robot.png cannot reach the brain through it",
        ),
      );
    } finally {
      await service.close();
    }
  });

  test("routes chat and confirmation through the basic protocol", async () => {
    const { transport, bus, protocolModes, permissions } = createTransport();
    const service = await MCPProtocolAgentService.connect(transport, bus);

    try {
      expect(protocolModes).toEqual(["basic"]);
      expect(permissions).toEqual(["public", "trusted", "admin"]);
      expect(service.toolCallsObservable).toBe(true);

      // The reply carries the answer; the tool results are the ones the brain
      // announced for this conversation's turn, and no other.
      const read = await service.chat("read", "conversation-1", {
        userPermissionLevel: "public",
      });
      expect(read.text).toBe("member response");
      expect(read.toolResults).toEqual([
        {
          toolName: "system_get",
          args: { entityType: "note", id: "seeded-note" },
          data: { id: "seeded-note" },
        },
      ]);

      const multiple = await service.chat("two requests", "conversation-1");
      expect(multiple.pendingConfirmations).toMatchObject([
        { id: "one", summary: "Save one?", args: { title: "one" } },
        { id: "two", summary: "Save two?", args: { title: "two" } },
      ]);

      const pending = await service.chat("write", "conversation-1", {
        userPermissionLevel: "admin",
        isAnchor: true,
      });
      expect(pending.pendingConfirmations).toEqual([
        {
          id: "approval-1",
          toolCallId: "call-1",
          toolName: "system_create",
          summary: "Save the note?",
          completionSummary: "Saved the note.",
          preview: "MCP Basic Evidence Note",
          args: { entityType: "note" },
        },
      ]);
      expect(pending.text).toBe("Save the note?");

      // What the agent wrote is the reply the MCP client sees.
      const withReply = await service.chat(
        "write with reply",
        "conversation-1",
        { userPermissionLevel: "admin", isAnchor: true },
      );
      expect(withReply.text).toBe(
        "Here is the note.\n\nConfirmation required.",
      );

      const confirmed = await service.confirmPendingAction(
        "conversation-1",
        true,
        "approval-2",
        { userPermissionLevel: "admin", isAnchor: true },
      );
      expect(confirmed.text).toBe("Completed: saved note");
      expect(confirmed.toolResults?.[0]).toMatchObject({
        toolName: "system_create",
        data: { id: "mcp-basic-evidence" },
      });
    } finally {
      await service.close();
    }
  });

  test("routes chat and confirmation to a running brain over HTTP", async () => {
    const { transport } = createTransport();
    const authorizations: Array<string | null> = [];
    const service = await MCPProtocolAgentService.connectRemote({
      url: "http://brain.test",
      token: "dev-token",
      fetch: serveOverHttp(transport, authorizations),
    });

    try {
      // A remote client sees what any MCP client sees: the answer, not the
      // turn's tool calls.
      expect(service.toolCallsObservable).toBe(false);
      const read = await service.chat("read", "conversation-1", {
        userPermissionLevel: "admin",
      });
      expect(read.text).toBe("member response");
      expect(read.toolResults).toBeUndefined();
      await service.chat("write", "conversation-1", {
        userPermissionLevel: "admin",
      });
      const confirmed = await service.confirmPendingAction(
        "conversation-1",
        true,
        "approval-1",
        { userPermissionLevel: "admin" },
      );
      expect(confirmed.text).toBe("Completed: saved note");
      expect(authorizations.length).toBeGreaterThan(0);
      expect(new Set(authorizations)).toEqual(new Set(["Bearer dev-token"]));
    } finally {
      await service.close();
    }
  });

  test("refuses a case whose caller the remote token cannot be", async () => {
    const { transport } = createTransport();
    const service = await MCPProtocolAgentService.connectRemote({
      url: "http://brain.test",
      token: "dev-token",
      fetch: serveOverHttp(transport),
    });

    try {
      await expect(
        service.chat("read", "conversation-1", {
          userPermissionLevel: "trusted",
        }),
      ).rejects.toThrow(
        "A remote MCP eval runs as the token's caller, a non-Anchor Admin; this case needs a trusted caller",
      );
      await expect(
        service.chat("read", "conversation-1", {
          userPermissionLevel: "admin",
          isAnchor: true,
        }),
      ).rejects.toThrow("this case needs an admin Anchor caller");
    } finally {
      await service.close();
    }
  });

  test("rejects a basic protocol surface containing raw tools", async () => {
    const { transport, bus } = createTransport({ extraTool: true });
    await expect(
      MCPProtocolAgentService.connect(transport, bus),
    ).rejects.toThrow(
      "Basic MCP protocol must expose exactly chat and confirm at public; received: chat, confirm, system_search",
    );
  });
});
