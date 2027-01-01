import { describe, expect, it, beforeEach, mock } from "bun:test";
import { AgentService } from "../src/agent-service";
import { AIProviderDeclinedError } from "../src/errors";
import type { AgentResponse } from "../src";
import { createMockLogger } from "@brains/test-utils";
import {
  approvedActionFailedMessage,
  parseAgentResponse,
  StaysHereRefusal,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { MCPService, type Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import type { BrainAgentResult } from "../src/agent-types";
import {
  AgentFixture,
  adminConfirmationContext,
  approvalIdOf,
} from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
  });
  describe("confirmation flow", () => {
    const confirmSaveNote = async (
      followUp:
        | ((params: { abortSignal?: AbortSignal }) => Promise<BrainAgentResult>)
        | undefined,
      signal?: AbortSignal,
      save: () => Promise<{ success: true }> = async () => ({ success: true }),
    ): Promise<{
      id: string;
      response: Promise<AgentResponse>;
      service: AgentService;
      saveHandler: ReturnType<typeof mock>;
    }> => {
      fixture.generate.mockImplementationOnce(async () => ({
        text: "Confirmation required.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-save-note",
                toolName: "save_note",
                input: { title: "Roadmap" },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-save-note",
                toolName: "save_note",
                output: {
                  needsConfirmation: true,
                  toolName: "save_note",
                  summary: "Save note 'Roadmap'?",
                  completionSummary: 'Saved note "Roadmap".',
                  args: { title: "Roadmap" },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      }));
      if (followUp) fixture.generate.mockImplementationOnce(followUp);

      const saveHandler = mock(save);
      const saveTool: Tool = {
        name: "save_note",
        description: "Save note",
        inputSchema: { title: z.string() },
        visibility: "trusted",
        handler: saveHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: saveTool },
      ]);

      const service = fixture.create({
        agentContextProvider: mock(async () => [
          {
            id: "memory",
            source: "conversation-memory",
            content: "Library meeting",
          },
          ...(followUp
            ? [
                {
                  id: "guide",
                  source: "active-playbook",
                  content: "Offer a draft or an outline.",
                },
              ]
            : []),
        ]),
      });

      const id = approvalIdOf(
        await service.chat("save my note", "test-conversation"),
      );
      return {
        id,
        service,
        response: service.confirmPendingAction(
          "test-conversation",
          true,
          id,
          { userPermissionLevel: "admin", interfaceType: "evaluation" },
          signal,
        ),
        saveHandler,
      };
    };

    it("leaves the receipt alone when only conversation memory comes back", async () => {
      const { response, saveHandler } = await confirmSaveNote(undefined);
      expect((await response).text).toBe('Completed: Saved note "Roadmap".');
      expect(saveHandler).toHaveBeenCalledTimes(1);
      expect(fixture.generate).toHaveBeenCalledTimes(1);
    });

    for (const [label, followUpError] of [
      ["fails", new Error("Provider unavailable")],
      ["is declined by the provider", new AIProviderDeclinedError("refusal")],
    ] as const) {
      it(`reports the confirmed action's success when its follow-up reply ${label}`, async () => {
        const {
          id,
          response: pending,
          saveHandler,
        } = await confirmSaveNote(async () => {
          throw followUpError;
        });
        const response = await pending;

        expect(fixture.generate).toHaveBeenCalledTimes(2);
        expect(saveHandler).toHaveBeenCalledTimes(1);
        expect(response.text).toBe('Completed: Saved note "Roadmap".');
        expect(response.error).toBeUndefined();
        expect(response.cards).toEqual([
          expect.objectContaining({
            kind: "tool-approval",
            id,
            state: "output-available",
          }),
        ]);
        expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: 'Completed: Saved note "Roadmap".',
          }),
        );
      });
    }

    for (const state of ["output-available", "output-error"] as const) {
      it(`records ${state} when the caller leaves during the confirmed action`, async () => {
        const controller = new AbortController();
        const disconnected = new Error("caller disconnected");
        const { id, response, service, saveHandler } = await confirmSaveNote(
          undefined,
          controller.signal,
          async () => {
            controller.abort(disconnected);
            if (state === "output-error") throw new Error("Storage is full");
            return { success: true };
          },
        );
        expect(await response.catch((error: unknown) => error)).toBe(
          disconnected,
        );
        // The client returns immediately; the serialized turn still has to drain.
        await service
          .getConversationActors()
          .enqueue("test-conversation", async () => undefined);
        expect(saveHandler).toHaveBeenCalledTimes(1);
        expect(fixture.generate).toHaveBeenCalledTimes(1);
        expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: expect.stringContaining(
              state === "output-error"
                ? approvedActionFailedMessage
                : 'Saved note "Roadmap".',
            ),
            metadata: expect.objectContaining({
              cards: [
                expect.objectContaining({
                  id,
                  state,
                }),
              ],
            }),
          }),
        );
      });
    }

    it("still stops a confirmed action's turn stopped during its follow-up reply", async () => {
      const controller = new AbortController();
      const stopReason = new Error("caller disconnected");
      const { id, response, service } = await confirmSaveNote(
        async (params) => {
          controller.abort(stopReason);
          throw params.abortSignal?.reason;
        },
        controller.signal,
      );

      let receivedError: unknown;
      try {
        await response;
      } catch (error) {
        receivedError = error;
      }
      expect(receivedError).toBe(stopReason);
      await service
        .getConversationActors()
        .enqueue("test-conversation", async () => undefined);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: 'Completed: Saved note "Roadmap".',
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-available",
              }),
            ],
          }),
        }),
      );
    });

    it("surfaces and saves the confirmed action failure result", async () => {
      fixture.proposeDeletion("Deleted.");

      const deleteHandler = mock(async () => ({
        success: false as const,
        error: "Entity not found: note/woodchuck-note",
      }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = fixture.create();

      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toBe(
        "Failed: Delete note 'Meeting Notes'\n\nEntity not found: note/woodchuck-note",
      );
      expect(response.text).not.toContain("Result:");
      expect(response.text).not.toContain('"success": false');
      expect(response.toolResults).toEqual([
        {
          toolName: "delete_note",
          args: { noteId: "123" },
          error: { message: "Entity not found: note/woodchuck-note" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note 'Meeting Notes'?",
          state: "output-error",
          output: {
            success: false,
            error: "Entity not found: note/woodchuck-note",
          },
          error: "Entity not found: note/woodchuck-note",
        },
      ]);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });

    it("gives the words of a refusal to take a public entry off the site", async () => {
      fixture.proposeDeletion("Deleted.");
      const logged = createMockLogger();
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "test",
          tool: {
            name: "delete_note",
            description: "Delete note",
            inputSchema: { noteId: z.string() },
            visibility: "trusted" as const,
            handler: mock(async () => {
              throw StaysHereRefusal.of({ entityType: "note", id: "page" }, [
                "third.example",
              ]);
            }),
          },
        },
      ]);
      const service = AgentService.createFresh(
        fixture.mcp,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        logged,
        { agentFactory: fixture.factory },
      );
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toContain("Nothing was saved");
      expect(response.text).toContain("third.example");
      expect(response.text).not.toContain(approvedActionFailedMessage);
      expect(logged.error).not.toHaveBeenCalled();
    });

    it("saves a terminal approval card when the confirmed tool throws, and logs why once", async () => {
      fixture.proposeDeletion("Deleted.");
      const failure = new Error("Database unavailable at /srv/private.db");
      const logged = createMockLogger();
      const addMessage = mock(fixture.conversations.addMessage);
      fixture.conversations.addMessage = addMessage;

      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: mock(async () => {
          throw failure;
        }),
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        fixture.mcp,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        logged,
        { agentFactory: fixture.factory },
      );

      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.cards).toContainEqual(
        expect.objectContaining({
          kind: "tool-approval",
          id,
          state: "output-error",
          error: approvedActionFailedMessage,
        }),
      );
      expect(response.failureCause).toBe(failure.message);
      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "Database",
      );
      expect(JSON.stringify(addMessage.mock.calls)).not.toContain("Database");
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith("Approved action failed", {
        conversationId: "test-conversation",
        interfaceType: adminConfirmationContext.interfaceType,
        approvalId: id,
        toolName: "delete_note",
        error: failure,
      });
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-error",
              }),
            ],
          }),
        }),
      );
    });

    it("logs why an approved action failed where the place may not hear it", async () => {
      fixture.proposeDeletion("Deleted.");
      const failure = new Error("Database unavailable at /srv/private.db");
      const logged = createMockLogger();
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "test",
          tool: {
            name: "delete_note",
            description: "Delete note",
            inputSchema: { noteId: z.string() },
            visibility: "admin" as const,
            handler: mock(async () => {
              throw failure;
            }),
          },
        },
      ]);
      const service = AgentService.createFresh(
        fixture.mcp,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        logged,
        { agentFactory: fixture.factory },
      );
      const inTeamRoom = {
        ...adminConfirmationContext,
        audience: {
          permissionLevel: "trusted" as const,
          directMessages: true,
        },
      };
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation", inTeamRoom),
      );

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        inTeamRoom,
      );

      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "Database",
      );
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith(
        "Approved action failed",
        expect.objectContaining({ error: failure }),
      );
    });

    it("coerces non-compliant confirmed action results from registered tools", async () => {
      fixture.proposeDeletion("Deleted.");

      const realMCPService = MCPService.createFresh(
        createMockMessageBus(),
        fixture.logger,
      );
      const deleteHandler = mock(async () => JSON.parse('{"success":false}'));
      realMCPService.registerTool("test", {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      });

      const service = AgentService.createFresh(
        realMCPService,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        fixture.logger,
        { agentFactory: fixture.factory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "trusted",
        },
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).not.toContain('"success": false');
      expect(response.text).toContain(
        "Tool delete_note returned an invalid response shape",
      );
      expect(response.cards?.[0]).toEqual(
        expect.objectContaining({
          state: "output-error",
          error: "Tool delete_note returned an invalid response shape",
        }),
      );
    });
  });
});
