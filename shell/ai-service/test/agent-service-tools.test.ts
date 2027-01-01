import { describe, expect, it, beforeEach, mock } from "bun:test";
import { AgentService } from "../src/agent-service";
import { AIProviderDeclinedError } from "../src/errors";
import { createMockLogger, waitUntil } from "@brains/test-utils";
import { agentTurnFailedMessage, parseAgentResponse } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { MCPService, type Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import type { Message } from "@brains/conversation-service";
import { AgentFixture, expectNoSystemMessages } from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
  });
  describe("tools integration", () => {
    it("should create agent with MCP tools", async () => {
      const searchTool: Tool = {
        name: "search",
        description: "Search for content",
        inputSchema: { query: z.string() },
        handler: mock(async () => ({
          success: true as const,
          data: { results: [] },
          message: "No results",
        })),
      };

      fixture.mcp.listTools = mock(() => [
        { pluginId: "test-plugin", tool: searchTool },
      ]);
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test-plugin", tool: searchTool },
      ]);

      const service = fixture.create();

      await service.chat("Search for something", "test-conversation");

      // Verify agentFactory was called with tools
      const createCallArgs = fixture.factory.mock.calls[0]?.[0];
      const tools = createCallArgs?.tools ?? [];
      expect(tools.length).toBe(1);
      expect(tools[0]?.name).toBe("search");
    });

    it("does not pass direct-MCP-only tools to the agent factory", async () => {
      const realMCPService = MCPService.createFresh(
        createMockMessageBus(),
        fixture.logger,
      );
      realMCPService.registerTool("system", {
        name: "system_search",
        description: "Search for content",
        inputSchema: { query: z.string() },
        visibility: "public",
        handler: mock(async () => ({ success: true as const, data: [] })),
      });
      realMCPService.registerTool("mcp", {
        name: "chat",
        description: "Protocol chat adapter",
        inputSchema: { message: z.string() },
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: mock(async () => ({ success: true as const, data: "ok" })),
      });

      const service = AgentService.createFresh(
        realMCPService,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        fixture.logger,
        { agentFactory: fixture.factory },
      );

      await service.chat("Search for something", "test-conversation");

      const createCallArgs = fixture.factory.mock.calls[0]?.[0];
      expect(createCallArgs?.tools.map((tool) => tool.name)).toEqual([
        "system_search",
      ]);
    });
  });

  describe("permission-based tool filtering", () => {
    it("should filter tools based on userPermissionLevel", async () => {
      const publicTool: Tool = {
        name: "public_search",
        description: "Public search tool",
        inputSchema: { query: z.string() },
        visibility: "public",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };

      const adminTool: Tool = {
        name: "admin_delete",
        description: "Admin delete tool",
        inputSchema: { id: z.string() },
        visibility: "admin",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };

      // Mock listAgentToolsForPermissionLevel to return filtered tools
      fixture.mcp.listAgentToolsForPermissionLevel = mock((level: string) => {
        if (level === "public") {
          return [{ pluginId: "test", tool: publicTool }];
        }
        return [
          { pluginId: "test", tool: publicTool },
          { pluginId: "test", tool: adminTool },
        ];
      });

      const service = fixture.create();

      // Chat as public user
      await service.chat("Search for something", "test-conversation", {
        userPermissionLevel: "public",
      });

      // Verify options passed to agent.generate
      expect(fixture.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });

    it("should default to public permission level if not specified", async () => {
      const service = fixture.create();

      await service.chat("Hello", "test-conversation");

      expect(fixture.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });
  });

  describe("agent context retrieval", () => {
    it("passes retrieved context through agent instructions with provenance", async () => {
      const agentContextProvider = mock(async () => [
        {
          id: "summary-1",
          source: "conversation-memory",
          title: "summary from #relay-team",
          content: "The team decided to use explicit memory retrieval.",
          provenance: {
            entityType: "summary",
            conversationId: "relay-conv",
            spaceId: "mcp:relay-team",
          },
        },
      ]);
      const service = fixture.create({ agentContextProvider });

      await service.chat("What did we decide?", "relay-conv", {
        interfaceType: "mcp",
        channelId: "relay-team",
        channelName: "Relay Team",
        userPermissionLevel: "trusted",
      });

      expect(agentContextProvider).toHaveBeenCalledWith({
        conversationId: "relay-conv",
        message: "What did we decide?",
        interfaceType: "mcp",
        channelId: "relay-team",
        channelName: "Relay Team",
        userPermissionLevel: "trusted",
      });

      const generateInput = fixture.generate.mock.calls[0]?.[0];
      const messages = generateInput?.messages ?? [];
      expectNoSystemMessages(messages);
      expect(generateInput?.options.agentContextInstructions).toContain(
        "The team decided to use explicit memory retrieval.",
      );
      expect(generateInput?.options.agentContextInstructions).toContain(
        "conversationId=relay-conv",
      );
      expect(generateInput?.options.agentContextInstructions).toContain(
        "spaceId=mcp:relay-team",
      );
    });

    it("returns retrieved context as source citation cards", async () => {
      const agentContextProvider = mock(async () => [
        {
          id: "summary-1",
          source: "conversation-memory",
          title: "summary from #relay-team",
          content: "The team decided to use explicit memory retrieval.",
          provenance: {
            entityType: "summary",
            entityId: "summary-1",
            conversationId: "relay-conv",
          },
        },
      ]);
      const service = fixture.create({ agentContextProvider });

      const response = await service.chat("What did we decide?", "relay-conv");

      expect(response.cards).toEqual([
        {
          kind: "sources",
          id: "sources:agent-context",
          title: "Retrieved context",
          sources: [
            {
              id: "summary-1",
              title: "summary from #relay-team",
              source: "conversation-memory",
              entityType: "summary",
              entityId: "summary-1",
              excerpt: "The team decided to use explicit memory retrieval.",
              provenance: {
                entityType: "summary",
                entityId: "summary-1",
                conversationId: "relay-conv",
              },
            },
          ],
        },
      ]);
    });

    it("tells the agent when the context provider returns no relevant memory", async () => {
      const agentContextProvider = mock(async () => []);
      const service = fixture.create({ agentContextProvider });

      await service.chat("What memory is available?", "empty-context", {
        interfaceType: "mcp",
        channelId: "empty-space",
        userPermissionLevel: "trusted",
      });

      const generateInput = fixture.generate.mock.calls[0]?.[0];
      const messages = generateInput?.messages ?? [];
      expectNoSystemMessages(messages);
      expect(generateInput?.options.agentContextInstructions).toContain(
        "No relevant conversation memory was retrieved for this turn.",
      );
    });
  });

  describe("error handling", () => {
    it("should handle agent errors gracefully", async () => {
      fixture.generate.mockImplementationOnce(() =>
        Promise.reject(new Error("Agent error")),
      );

      const service = fixture.create();

      const response = await service.chat("Hello", "test-conversation");
      expect(response.text).toBe(agentTurnFailedMessage);
      expect(response.error).toBe(agentTurnFailedMessage);
    });

    it.each(["public", "trusted", "admin"] as const)(
      "tells a %s sender in a room only that the turn failed, and logs why once",
      async (userPermissionLevel) => {
        const failure = new Error(
          "Failed after 3 attempts. Last error: Rate limit reached for gpt-x in organization org-SECRET123",
        );
        fixture.generate.mockImplementationOnce(() => Promise.reject(failure));
        const logged = createMockLogger();
        const service = AgentService.createFresh(
          fixture.mcp,
          fixture.conversations,
          fixture.character,
          fixture.profile,
          logged,
          { agentFactory: fixture.factory },
        );

        const response = await service.chat("Hello", "matrix:room1", {
          interfaceType: "matrix",
          channelId: "room1",
          userPermissionLevel,
          source: { messageId: "message-1" },
        });

        expect(response.text).toBe(agentTurnFailedMessage);
        // The cause is beside the answer for operator tools such as the
        // evaluations; what every interface reads of it has no such field.
        expect(response.failureCause).toBe(failure.message);
        expect(JSON.stringify(parseAgentResponse(response))).not.toMatch(
          /org-SECRET|gpt-x|Rate/,
        );
        expect(logged.error).toHaveBeenCalledTimes(1);
        expect(logged.error).toHaveBeenCalledWith("Agent turn failed", {
          conversationId: "matrix:room1",
          interfaceType: "matrix",
          messageId: "message-1",
          error: failure,
        });
      },
    );

    it("keeps failed-turn uploads available to the next agent call", async () => {
      const storedMessages: Message[] = [];
      fixture.conversations.addMessage = mock(async (request) => {
        storedMessages.push({
          id: `msg-${storedMessages.length + 1}`,
          conversationId: request.conversationId,
          role: request.role,
          content: request.content,
          timestamp: new Date().toISOString(),
          metadata: request.metadata ? JSON.stringify(request.metadata) : null,
        });
      });
      fixture.conversations.getMessages = mock(async () => storedMessages);
      fixture.generate.mockImplementationOnce(() =>
        Promise.reject(new Error("Agent error")),
      );
      const pdfBytes = new Uint8Array([37, 80, 68, 70]);
      const uploadAttachmentResolver = mock(async () => ({
        kind: "file" as const,
        filename: "brief.pdf",
        mediaType: "application/pdf",
        data: pdfBytes,
        sizeBytes: pdfBytes.byteLength,
        source: { kind: "upload" as const, id: "upload-pdf" },
      }));
      const service = fixture.create({ uploadAttachmentResolver });

      const failedResponse = await service.chat(
        "Summarize this PDF",
        "test-conversation",
        {
          attachments: [
            {
              kind: "file",
              filename: "brief.pdf",
              mediaType: "application/pdf",
              data: pdfBytes,
              sizeBytes: pdfBytes.byteLength,
              source: { kind: "upload", id: "upload-pdf" },
            },
          ],
        },
      );
      await service.chat("try again", "test-conversation");

      expect(failedResponse.text).toBe(agentTurnFailedMessage);
      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-pdf",
      });
      const retryGenerateInput = fixture.generate.mock.calls[1]?.[0];
      expect(retryGenerateInput?.messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- brief.pdf; upload id: "upload-pdf"; mediaType: application/pdf',
            ),
          },
          {
            type: "file",
            data: pdfBytes,
            mediaType: "application/pdf",
            filename: "brief.pdf",
          },
        ],
      });
    });

    it("keeps agent diagnostics out of both fields of a failed peer turn", async () => {
      fixture.generate.mockImplementation(async () => {
        throw new Error("private runtime details");
      });
      const service = fixture.create();
      const response = await service.chat("hello", "peer-failure", {
        interfaceType: "a2a",
      });
      expect(response.text).toContain("could not answer");
      expect(response.error).toBe(response.text);
      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "private runtime details",
      );
    });

    it("tells the user plainly when the AI provider declined the turn", async () => {
      fixture.generate.mockImplementation(async () => {
        throw new AIProviderDeclinedError(new Error("flagged"));
      });
      const service = fixture.create();

      const response = await service.chat("hello", "test-conversation");

      const declined =
        "The AI provider declined this request. Try rephrasing your message.";
      expect(response.text).toBe(declined);
      expect(response.error).toBe(declined);
    });

    it("reports a refusal after a tool ran as an error, not as an answer", async () => {
      const declined =
        "The AI provider declined this request. Try rephrasing your message.";
      fixture.generate.mockImplementation(async () => ({
        text: declined,
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        declined: true as const,
      }));
      const service = fixture.create();

      const response = await service.chat("hello", "test-conversation");

      expect(response.text).toBe(declined);
      expect(response.error).toBe(declined);
    });

    it("drains queued messages after a turn errors", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      fixture.generate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
          throw new Error("Agent error");
        }
        return {
          text: `response-${turn}`,
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = fixture.create();

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => fixture.generate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe(agentTurnFailedMessage);
      expect(secondResponse.text).toBe("response-2");
      expect(fixture.generate).toHaveBeenCalledTimes(2);
    });

    it("should handle empty response from agent", async () => {
      fixture.result = {
        text: "",
        steps: [],
        usage: { inputTokens: 10, outputTokens: 0, totalTokens: 10 },
      };

      const service = fixture.create();

      const response = await service.chat("Hello", "test-conversation");
      expect(response.text).toBe("");
    });
  });
});
