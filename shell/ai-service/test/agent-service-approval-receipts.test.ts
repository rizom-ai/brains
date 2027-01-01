import { describe, expect, it, beforeEach, mock } from "bun:test";
import { z } from "@brains/utils/zod";
import type { Tool } from "@brains/mcp-service";
import type { BrainCallOptions } from "../src/brain-agent";
import type { ModelMessage } from "ai";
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
    // The agent's text stays in the reply, with the request below it, so an
    // answer written alongside a proposed save is not lost.
    it("keeps the agent's text and asks for confirmation below it", async () => {
      fixture.proposeDeletion("Here is the cleanup plan.");

      const service = fixture.create();

      const response = await service.chat(
        "delete my note",
        "test-conversation",
      );

      const id = approvalIdOf(response);
      expect(id).toStartWith("approval:");
      expect(response.pendingConfirmations).toEqual([
        {
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          summary: "Delete note 'Meeting Notes'?",
          args: { noteId: "123" },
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
          state: "approval-requested",
        },
      ]);
      expect(response.text).toBe(
        "Here is the cleanup plan.\n\nConfirmation required.",
      );
      expect(response.toolResults).toEqual([]);
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          content: "Here is the cleanup plan.\n\nConfirmation required.",
        }),
      );
    });

    it("saves and returns the confirmed action success result", async () => {
      fixture.proposeDeletion("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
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

      expect(response.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(response.text).not.toContain("Result:");
      expect(response.text).not.toContain('"success": true');
      expect(response.toolResults).toEqual([
        {
          toolName: "delete_note",
          args: { noteId: "123" },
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
          state: "output-available",
          output: { success: true },
        },
      ]);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });

    it("stores confirmed update entity ids in conversation memory", async () => {
      fixture.result = {
        text: "Please confirm title update.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-1",
                toolName: "system_update",
                input: {
                  entityType: "note",
                  id: "rizom-brains-provenance-token-concept-note",
                  fields: { title: "Rizom Brains and Provenance" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-1",
                toolName: "system_update",
                output: {
                  needsConfirmation: true,
                  toolName: "system_update",
                  summary: 'Update "Untitled"?',
                  args: {
                    entityType: "note",
                    id: "rizom-brains-provenance-token-concept-note",
                    fields: { title: "Rizom Brains and Provenance" },
                    confirmed: true,
                    contentHash: "hash-1",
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
        data: { updated: "rizom-brains-provenance-token-concept-note" },
      }));
      const updateTool: Tool = {
        name: "system_update",
        description: "Update entity",
        inputSchema: { entityType: z.string(), id: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: updateTool },
      ]);

      const service = fixture.create();

      const request = await service.chat(
        "give it a title",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).toBe('Completed: Update "Untitled"');
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "note",
                entityId: "rizom-brains-provenance-token-concept-note",
                operation: "updated",
              },
            ],
          }),
        }),
      );
    });

    it("includes attachment cards from confirmed create results", async () => {
      fixture.result = {
        text: "Please confirm image generation.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-1",
                toolName: "system_create",
                input: {
                  entityType: "image",
                  prompt: "Generate a mossy robot",
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-1",
                toolName: "system_create",
                output: {
                  needsConfirmation: true,
                  toolName: "system_create",
                  summary: "Generate image?",
                  args: {
                    entityType: "image",
                    prompt: "Generate a mossy robot",
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "mossy-robot",
          status: "generating",
          jobId: "job-1",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=mossy-robot",
            downloadUrl:
              "/api/chat/attachments/image?id=mossy-robot&download=1",
            filename: "mossy-robot.png",
            source: {
              entityType: "image",
              entityId: "mossy-robot",
              attachmentType: "generated",
            },
          },
        },
      }));
      const createTool: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);

      const service = fixture.create();

      const id = approvalIdOf(
        await service.chat("generate an image", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "system_create",
          input: { entityType: "image", prompt: "Generate a mossy robot" },
          summary: "Generate image?",
          state: "output-available",
          output: expect.objectContaining({ success: true }),
        },
        {
          kind: "attachment",
          id: "attachment:mossy-robot",
          jobId: "job-1",
          title: "mossy-robot.png",
          description:
            "image generation has been queued. This artifact will open once the job completes.",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=mossy-robot",
            downloadUrl:
              "/api/chat/attachments/image?id=mossy-robot&download=1",
            filename: "mossy-robot.png",
            source: {
              entityType: "image",
              entityId: "mossy-robot",
              attachmentType: "generated",
            },
          },
        },
      ]);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "image",
                entityId: "mossy-robot",
                operation: "created",
                status: "generating",
              },
            ],
          }),
        }),
      );
    });

    it("adds a fallback follow-up for confirmed async generation when no agent context is available", async () => {
      fixture.result = {
        text: "Please confirm post generation.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-generate-post",
                toolName: "system_generate",
                input: {
                  operation: {
                    kind: "prompt",
                    entityType: "post",
                    prompt: "Generate a post outline",
                  },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-generate-post",
                toolName: "system_generate",
                output: {
                  needsConfirmation: true,
                  toolName: "system_generate",
                  summary: "Generate post outline?",
                  args: {
                    operation: {
                      kind: "prompt",
                      entityType: "post",
                      prompt: "Generate a post outline",
                    },
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "post-outline",
          status: "generating",
          jobId: "job-1",
        },
      }));
      const createTool: Tool = {
        name: "system_generate",
        description: "Generate entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);
      const service = fixture.create();

      const request = await service.chat(
        "generate a post outline",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toContain("Completed: Generate post outline");
      expect(response.text).toContain("The draft is generating now.");
      expect(response.text).toContain("ready");
    });

    it("says a confirmed save is saved, not that a draft is generating", async () => {
      fixture.result = {
        text: "Please confirm the note.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-save-note",
                toolName: "system_create",
                input: {
                  entityType: "link",
                  source: { kind: "url", url: "https://example.com" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-save-note",
                toolName: "system_create",
                output: {
                  needsConfirmation: true,
                  toolName: "system_create",
                  summary: "Create link?",
                  completionSummary: "Saved link.",
                  args: {
                    entityType: "link",
                    source: { kind: "url", url: "https://example.com" },
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "example-com",
          status: "generating",
          jobId: "job-1",
        },
      }));
      const createTool: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);
      const service = fixture.create();

      const request = await service.chat(
        "save https://example.com",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe(
        "Completed: Saved link.\n\nIt is saved; its content is still being processed and will be ready shortly.",
      );
    });

    it("removes confirmation punctuation from completed action text", async () => {
      fixture.proposeDeletion("Done.", 'Create "download"?');
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "notes", tool: deleteTool },
      ]);
      const service = fixture.create();

      const request = await service.chat("save image", "test-conversation");
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).toBe('Completed: Create "download"');
    });

    it("does not repeat destructive preview text after confirmation", async () => {
      fixture.proposeDeletion(
        "Deleted.",
        "Delete note 'Meeting Notes'?",
        "Sensitive content that should only appear before approval.",
      );

      const deleteHandler = mock(async () => ({ success: true as const }));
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

      const pending = await service.chat("delete my note", "test-conversation");
      expect(pending.pendingConfirmations?.[0]?.summary).toBe(
        "Delete note 'Meeting Notes'?",
      );
      expect(pending.pendingConfirmations?.[0]?.preview).toBe(
        "Sensitive content that should only appear before approval.",
      );

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(pending),
        adminConfirmationContext,
      );

      expect(response.text).toContain("Completed: Delete note 'Meeting Notes'");
      expect(response.text).not.toContain("Sensitive content");
      const resolvedCard = response.cards?.[0];
      expect(resolvedCard?.kind).toBe("tool-approval");
      if (resolvedCard?.kind !== "tool-approval") {
        throw new Error("Expected tool approval card");
      }
      expect(resolvedCard.summary).toBe("Delete note 'Meeting Notes'?");
      expect(resolvedCard.preview).toBeUndefined();
    });

    for (const scenario of [
      "answered",
      "partial",
      "stale",
      "other caller",
      "wrong item",
    ]) {
      it(`binds confirmation evidence to one successful action and its request: ${scenario}`, async () => {
        const question =
          "Give Mina until Friday and explain what changes for registration.";
        const toolName = "action-board_act";
        const action = "update";
        const items = [{ id: "room", revision: "rev" }];
        if (scenario === "partial")
          items.push({ id: "second", revision: "rev2" });
        const call = {
          toolName,
          toolCallId: "change",
          input: { action, items },
        };
        fixture.generate.mockResolvedValueOnce({
          text: "",
          usage: fixture.result.usage,
          steps: [
            {
              toolCalls: [call],
              toolResults: [
                {
                  ...call,
                  output: {
                    needsConfirmation: true,
                    toolName,
                    summary: "Change deadline?",
                    args: {
                      action,
                      items,
                      confirmed: true,
                      confirmationToken: "private-token",
                    },
                  },
                },
              ],
            },
          ],
        });
        const answer = "Registration still needs venue confirmation.";
        fixture.generate.mockResolvedValue({
          text: answer,
          steps: [],
          usage: fixture.result.usage,
        });
        const handler = mock(async () => ({
          success: true as const,
          data: {
            done: scenario === "stale" ? 0 : 1,
            skipped: 0,
            failed: scenario === "stale" || scenario === "partial" ? 1 : 0,
            results: items.map((_, index) =>
              scenario === "stale" || index
                ? { item: index + 1, status: "failed", message: "Changed" }
                : { item: 1, status: "done" },
            ),
          },
        }));
        fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
          {
            pluginId: "action-board",
            tool: {
              name: toolName,
              description: "Change",
              inputSchema: {},
              handler,
            },
          },
        ]);
        const agentContextProvider = mock(async () => [
          {
            source: "confirmation-evidence",
            id: scenario === "wrong item" ? "other" : "room",
            content: "Waiting for venue confirmation",
          },
        ]);
        const service = fixture.create({ agentContextProvider });
        const user = {
          userPermissionLevel: "admin" as const,
          interfaceType: "evaluation",
        };
        const proposal = await service.chat(
          question,
          "test-conversation",
          user,
        );
        const response = await service.confirmPendingAction(
          "test-conversation",
          true,
          approvalIdOf(proposal),
          {
            ...user,
            ...(scenario === "other caller"
              ? {
                  actor: {
                    identity: { kind: "user" as const, userId: "other" },
                    interfaceType: "evaluation",
                    role: "user" as const,
                  },
                }
              : {}),
          },
        );
        expect(handler).toHaveBeenCalledTimes(1);
        expect(response.toolResults).toHaveLength(1);
        if (scenario !== "answered") {
          expect(fixture.generate).toHaveBeenCalledTimes(1);
          expect(response.confirmationFollowUp).toBeUndefined();
          if (scenario !== "wrong item")
            expect(
              JSON.stringify(agentContextProvider.mock.calls.slice(1)),
            ).not.toContain(question);
          return;
        }
        expect(agentContextProvider).toHaveBeenLastCalledWith(
          expect.objectContaining({
            phase: "confirmation",
            message: question,
            confirmedAction: { toolName, action, itemId: "room" },
          }),
        );
        const followUp = fixture.generate.mock.calls[1]?.[0];
        expect(followUp?.options.disableTools).toBe(true);
        expect(followUp?.messages).toHaveLength(1);
        const prompt = JSON.stringify(followUp?.messages);
        expect(prompt).toContain(question);
        expect(prompt).toContain("Waiting for venue confirmation");
        expect(prompt).not.toContain("private-token");
        expect(response.confirmationFollowUp).toBe(answer);
        expect(response.text).toBe(`Completed: Change deadline\n\n${answer}`);
        expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: response.text,
          }),
        );
      });
    }

    it("runs a follow-up assistant turn after a successful confirmed action", async () => {
      fixture.generate.mockImplementationOnce(
        async (_params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
        }) => ({
          text: "Confirmation required.",
          steps: [
            {
              toolCalls: [
                {
                  toolCallId: "call-update-note",
                  toolName: "update_note",
                  input: { noteId: "123", title: "New title" },
                },
              ],
              toolResults: [
                {
                  toolCallId: "call-update-note",
                  toolName: "update_note",
                  output: {
                    needsConfirmation: true,
                    toolName: "update_note",
                    summary: "Update note 'Roadmap'?",
                    completionSummary: "Updated note.",
                    args: { noteId: "123", title: "New title" },
                  },
                },
              ],
            },
          ],
          usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
        }),
      );
      fixture.generate.mockImplementationOnce(
        async (params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
        }) => {
          expect(params.options.disableTools).toBe(true);
          expect(params.messages.at(-1)).toEqual({
            role: "user",
            content: expect.stringContaining("Completed: Updated note."),
          });
          return {
            text: "Would you like an outline or a short draft?",
            steps: [],
            usage: { inputTokens: 20, outputTokens: 30, totalTokens: 50 },
          };
        },
      );

      const updateHandler = mock(async () => ({ success: true as const }));
      const updateTool: Tool = {
        name: "update_note",
        description: "Update note",
        inputSchema: { noteId: z.string(), title: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: updateTool },
      ]);

      const agentContextProvider = mock(async () => [
        {
          id: "guide",
          source: "active-playbook",
          content: "Offer an outline or a draft.",
        },
      ]);
      const service = fixture.create({
        agentContextProvider,
      });

      const id = approvalIdOf(
        await service.chat("update my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(fixture.generate).toHaveBeenCalledTimes(2);
      expect(agentContextProvider).toHaveBeenLastCalledWith(
        expect.objectContaining({
          phase: "confirmation",
          conversationId: "test-conversation",
        }),
      );
      expect(response.text).toBe(
        "Completed: Updated note.\n\nWould you like an outline or a short draft?",
      );
      expect(response.toolResults).toEqual([
        {
          toolName: "update_note",
          args: { noteId: "123", title: "New title" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-update-note",
          toolName: "update_note",
          input: { noteId: "123", title: "New title" },
          summary: "Update note 'Roadmap'?",
          completionSummary: "Updated note.",
          state: "output-available",
          output: { success: true },
        },
      ]);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });
  });
});
