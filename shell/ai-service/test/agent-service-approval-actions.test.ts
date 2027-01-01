import { describe, expect, it, beforeEach, mock } from "bun:test";
import { z } from "@brains/utils/zod";
import type { Tool } from "@brains/mcp-service";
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
    it("should track pending confirmation for approval-gated actions", async () => {
      fixture.proposeDeletion();

      const service = fixture.create();

      // Chat triggers a tool that needs confirmation
      const chatResponse = await service.chat(
        "delete my note",
        "test-conversation",
      );
      expect(chatResponse.pendingConfirmations?.[0]?.toolName).toBe(
        "delete_note",
      );
      const id = approvalIdOf(chatResponse);
      expect(chatResponse.cards?.[0]?.id).toBe(id);

      // Confirm the action
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toBeDefined();
    });

    it("uses stable action labels after confirmed system updates", async () => {
      fixture.result = {
        text: "Confirmation required.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-update-profile",
                toolName: "system_update",
                input: {
                  entityType: "anchor-profile",
                  id: "anchor-profile",
                  fields: { name: "Tess Tickel" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-update-profile",
                toolName: "system_update",
                output: {
                  needsConfirmation: true,
                  toolName: "system_update",
                  summary: 'Update "Alex Chen"?',
                  completionSummary: "Updated anchor profile.",
                  args: {
                    entityType: "anchor-profile",
                    id: "anchor-profile",
                    fields: { name: "Tess Tickel" },
                    confirmed: true,
                    contentHash: "old-profile-hash",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const updateHandler = mock(async () => ({
        success: true as const,
        data: { updated: "anchor-profile" },
      }));
      const updateTool: Tool = {
        name: "system_update",
        description: "Update entity",
        inputSchema: {
          entityType: z.string(),
          id: z.string(),
          fields: z.record(z.string(), z.unknown()).optional(),
          confirmed: z.boolean(),
          contentHash: z.string(),
        },
        visibility: "trusted",
        handler: updateHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "core", tool: updateTool },
      ]);

      const service = fixture.create();

      const request = await service.chat(
        "update my profile",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe("Completed: Updated anchor profile.");
      expect(response.text).not.toContain("Entities affected this turn");
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: "Completed: Updated anchor profile.",
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "anchor-profile",
                entityId: "anchor-profile",
                operation: "updated",
              },
            ],
          }),
        }),
      );
      expect(updateHandler).toHaveBeenCalledWith(
        {
          entityType: "anchor-profile",
          id: "anchor-profile",
          fields: { name: "Tess Tickel" },
          confirmed: true,
          contentHash: "old-profile-hash",
        },
        expect.any(Object),
      );
    });

    it("cancels the second create and executes only the first with its original token", async () => {
      const toolName = "system_create";
      const toolCalls = ["First", "Second"].map((title) => ({
        toolName,
        toolCallId: `create-${title}`,
        input: { entityType: "note", title },
      }));
      const toolResults = toolCalls.map(({ toolCallId, input }) => ({
        toolName,
        toolCallId,
        output: {
          needsConfirmation: true,
          toolName,
          summary: `Create ${input.title}?`,
          args: {
            ...input,
            confirmed: true,
            confirmationToken: `token-${input.title}`,
          },
        },
      }));
      fixture.result.steps = [{ toolCalls, toolResults }];
      const handler = mock(async () => ({ success: true as const }));
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "system",
          tool: {
            name: toolName,
            description: "Create a note",
            inputSchema: { entityType: z.string(), title: z.string() },
            visibility: "trusted" as const,
            handler,
          },
        },
      ]);
      const service = fixture.create();
      const room = "test-conversation";
      const pending = await service.chat(
        "Create both notes",
        room,
        adminConfirmationContext,
      );
      const [first, second] = pending.pendingConfirmations ?? [];
      if (!first || !second)
        throw new Error("Expected two independent approvals");
      const cancelled = await service.confirmPendingAction(
        room,
        false,
        second.id,
        adminConfirmationContext,
      );
      expect(cancelled.text).toBe("Action cancelled: Create Second?");
      expect(handler).not.toHaveBeenCalled();
      await service.confirmPendingAction(
        room,
        true,
        first.id,
        adminConfirmationContext,
      );
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith(
        {
          entityType: "note",
          title: "First",
          confirmed: true,
          confirmationToken: "token-First",
        },
        expect.any(Object),
      );
    });

    it("keeps multiple pending approvals distinct by approval id", async () => {
      fixture.result = {
        text: "Delete and update requested.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-delete",
                toolName: "delete_note",
                input: { noteId: "123" },
              },
              {
                toolCallId: "call-update",
                toolName: "update_note",
                input: { noteId: "456", title: "New title" },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-delete",
                toolName: "delete_note",
                output: {
                  needsConfirmation: true,
                  toolName: "delete_note",
                  summary: "Delete note 'Meeting Notes'?",
                  args: { noteId: "123" },
                },
              },
              {
                toolCallId: "call-update",
                toolName: "update_note",
                output: {
                  needsConfirmation: true,
                  toolName: "update_note",
                  summary: "Update note 'Roadmap'?",
                  args: { noteId: "456", title: "New title" },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const deleteHandler = mock(async () => ({ success: true as const }));
      const updateHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      const updateTool: Tool = {
        name: "update_note",
        description: "Update note",
        inputSchema: { noteId: z.string(), title: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
        { pluginId: "test", tool: updateTool },
      ]);

      const service = fixture.create();

      const pending = await service.chat(
        "delete and update",
        "test-conversation",
      );

      const deleteId = approvalIdOf(pending);
      const updateId = approvalIdOf(pending, 1);
      expect(pending.cards?.map((card) => card.id)).toEqual([
        deleteId,
        updateId,
      ]);

      const updateResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        updateId,
        adminConfirmationContext,
      );
      expect(updateResponse.text).toBe("Completed: Update note 'Roadmap'");
      expect(updateHandler).toHaveBeenCalledWith(
        { noteId: "456", title: "New title" },
        expect.any(Object),
      );
      expect(deleteHandler).not.toHaveBeenCalled();

      const deleteResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        deleteId,
        adminConfirmationContext,
      );
      expect(deleteResponse.text).toBe(
        "Completed: Delete note 'Meeting Notes'",
      );
      expect(deleteHandler).toHaveBeenCalledWith(
        { noteId: "123" },
        expect.any(Object),
      );
    });

    it("should cancel pending confirmation when user declines", async () => {
      fixture.proposeDeletion();

      const service = fixture.create();

      // Chat triggers a tool that needs confirmation
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );

      // Cancel it
      const response = await service.confirmPendingAction(
        "test-conversation",
        false,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toContain("cancelled");
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          content: expect.stringContaining("cancelled"),
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                kind: "tool-approval",
                id,
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("should execute confirmed actions with original permission and routing context", async () => {
      fixture.proposeDeletion();

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock((level: string) =>
        level === "trusted" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = fixture.create();

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "trusted",
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            identity: {
              kind: "user",
              userId: "usr_mira",
              canonicalId: "user:mira",
            },
            interfaceType: "matrix",
            role: "user",
            displayName: "Mira",
          },
        },
      );
      await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        {
          userPermissionLevel: "trusted",
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            identity: {
              kind: "user",
              userId: "usr_mira",
              canonicalId: "user:mira",
            },
            interfaceType: "matrix",
            role: "user",
            displayName: "Mira",
          },
        },
      );

      expect(fixture.mcp.listAgentToolsForPermissionLevel).toHaveBeenCalledWith(
        "trusted",
        undefined,
      );
      expect(deleteHandler).toHaveBeenCalledWith(
        { noteId: "123" },
        expect.objectContaining({
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            kind: "user",
            userId: "usr_mira",
            canonicalId: "user:mira",
          },
          displayName: "Mira",
          userPermissionLevel: "trusted",
        }),
      );
    });

    it("should return error when confirming without pending action", async () => {
      const service = fixture.create();

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        "approval:noop",
        adminConfirmationContext,
      );

      expect(response.text).toContain("No pending");
    });
  });
});
