import { describe, expect, it, beforeEach, mock } from "bun:test";
import type { AgentService } from "../src/agent-service";
import type { AgentResponse } from "../src";
import { waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { Tool } from "@brains/mcp-service";
import {
  AgentFixture,
  IDLE_ACTOR_TTL_MS,
  adminConfirmationContext,
  pastIdleActorTtl,
  getConversationActorCount,
  approvalIdOf,
} from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
  });
  describe("confirmation flow", () => {
    it("routes the turn and its confirmed tool to the installed interface they came through", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");

      const deleteHandler = mock(
        async (_input: unknown, _context: unknown) => ({
          success: true as const,
        }),
      );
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
      const context = {
        ...adminConfirmationContext,
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      };

      await service.chat("delete my note", "test-conversation", context);
      await service.chat("yes", "test-conversation", context);

      expect(fixture.generate.mock.calls[0]?.[0].options).toMatchObject({
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      });
      expect(deleteHandler.mock.calls[0]?.[1]).toMatchObject({
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      });
    });

    it("hands the confirmed tool whether its caller is the anchor", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");

      const deleteHandler = mock(
        async (_input: unknown, _context: unknown) => ({
          success: true as const,
        }),
      );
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
      const context = { ...adminConfirmationContext, isAnchor: true };

      await service.chat("delete my note", "test-conversation", context);
      await service.chat("yes", "test-conversation", context);

      expect(deleteHandler.mock.calls[0]?.[1]).toMatchObject({
        isAnchor: true,
      });
    });

    it("leaves pending confirmation untouched and rejects unauthorized bystander messages", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");

      const service = fixture.create();

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      fixture.result = {
        text: "answer for bob",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      };
      // Bob is not authorized to resolve the Admin's pending confirmation, so
      // his message is rejected promptly rather than held in the serialized
      // queue — no generation runs for him and the pending action is intact.
      const bobResponse = await service.chat(
        "tell me something else",
        "test-conversation",
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(bobResponse.approvalState).toBe("waiting");
      expect(bobResponse.text).toBe(
        "A pending action is awaiting confirmation. Please try again once it has been resolved.",
      );
      expect(bobResponse.pendingConfirmations?.map(({ id }) => id)).toEqual([
        approvalIdOf(request),
      ]);
      expect(fixture.generate).toHaveBeenCalledTimes(1);

      const cancelResponse = await service.confirmPendingAction(
        "test-conversation",
        false,
        approvalIdOf(request),
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(cancelResponse.text).toContain("cancelled");
      expect(fixture.generate).toHaveBeenCalledTimes(1);
    });

    it("declines for an authorized queued message when the previous turn asks for confirmation", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      fixture.generate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
          return {
            text: "Confirmation required.",
            steps: [
              {
                toolCalls: [
                  {
                    toolCallId: "call-1",
                    toolName: "delete_note",
                    input: { noteId: "123" },
                  },
                ],
                toolResults: [
                  {
                    toolCallId: "call-1",
                    toolName: "delete_note",
                    output: {
                      needsConfirmation: true,
                      toolName: "delete_note",
                      summary: "Delete note 'Meeting Notes'?",
                      args: { noteId: "123" },
                    },
                  },
                ],
              },
            ],
            usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
          };
        }
        return {
          text: "queued answer",
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = fixture.create();

      const first = service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      await waitUntil(
        () => fixture.generate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat(
        "new topic instead",
        "test-conversation",
        adminConfirmationContext,
      );

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe("Confirmation required.");
      expect(secondResponse.text).toBe("queued answer");
      expect(secondResponse.pendingConfirmations).toBeUndefined();
      expect(fixture.generate).toHaveBeenCalledTimes(2);
    });

    for (const choice of [
      "guide",
      "save-only",
      "cancel",
      "other-type",
      "two-guides",
    ] as const) {
      it(`binds only the offered guide decision to the confirmed write: ${choice}`, async () => {
        const args = { entityType: choice === "other-type" ? "post" : "note" };
        const toolName = "system_create";
        const call = { toolCallId: "repeated", toolName };
        fixture.result = {
          text: "Confirmation required.",
          steps: [
            {
              toolCalls: [{ ...call, input: args }],
              toolResults: [
                {
                  ...call,
                  output: {
                    needsConfirmation: true,
                    toolName,
                    summary: "Save this?",
                    args,
                  },
                },
              ],
            },
          ],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
        const handler = mock(async () => ({ success: true as const }));
        fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
          {
            pluginId: "test",
            tool: {
              name: toolName,
              description: "Save",
              inputSchema: { entityType: z.string() },
              visibility: "trusted" as const,
              handler,
            },
          },
        ]);
        const service = fixture.create({
          agentContextProvider: async ({ phase }) =>
            phase
              ? [
                  {
                    id: "visit-1",
                    source: "playbook-receipt",
                    content: "The handoff is still open.",
                  },
                ]
              : [
                  // A paused review beside the guide offers no save.
                  {
                    id: "review",
                    source: "active-playbook",
                    content: "An unfinished review.",
                  },
                  ...(choice === "two-guides"
                    ? [
                        {
                          id: "second",
                          source: "active-playbook",
                          content: "Capture an idea.",
                          writeApproval: {
                            step: "visit-2",
                            label: "Save for “Capture”",
                            targets: [
                              {
                                toolName: "system_create" as const,
                                entityType: "note",
                              },
                            ],
                          },
                        },
                      ]
                    : []),
                  {
                    id: "run",
                    source: "active-playbook",
                    content: "Make a handoff.",
                    writeApproval: {
                      step: "visit-1",
                      label: "Save for “Meeting handoff”",
                      targets: [
                        { toolName: "system_create", entityType: "note" },
                      ],
                    },
                  },
                ],
        });
        const proposal = await service.chat(
          "Save this",
          "approval-choice",
          adminConfirmationContext,
        );
        const pending = proposal.pendingConfirmations?.[0];
        if (!pending) throw new Error("No pending save");
        expect(handler).not.toHaveBeenCalled();
        const applies = choice !== "other-type" && choice !== "two-guides";
        expect(pending.playbookLabel).toBe(
          applies ? "Save for “Meeting handoff”" : undefined,
        );
        if (applies) {
          expect(pending.id).not.toBe("approval:repeated");
          expect(proposal.cards?.[0]).toMatchObject({
            id: pending.id,
            playbookLabel: pending.playbookLabel,
          });
        }
        const result = await service.confirmPendingAction(
          "approval-choice",
          choice !== "cancel",
          pending.id,
          { ...adminConfirmationContext, forPlaybook: choice !== "save-only" },
        );
        if (choice === "cancel" || !applies)
          expect(handler).not.toHaveBeenCalled();
        else {
          expect(handler).toHaveBeenCalledTimes(1);
          expect(handler).toHaveBeenCalledWith(
            args,
            choice === "guide"
              ? expect.objectContaining({ playbookStep: "visit-1" })
              : expect.not.objectContaining({
                  playbookStep: expect.anything(),
                }),
          );
          expect(result.text.includes("still open")).toBe(choice === "guide");
          expect(result.confirmationFollowUp).toBe(
            choice === "guide" ? "The handoff is still open." : undefined,
          );
        }
        expect(fixture.generate).toHaveBeenCalledTimes(1);
      });
    }

    it("does not execute the destructive handler before explicit confirmation", async () => {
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

      await service.chat("delete my note", "test-conversation");

      expect(deleteHandler).not.toHaveBeenCalled();
    });

    const requestShortApproval = async (
      idleTtlMs?: number,
    ): Promise<{
      id: string;
      service: AgentService;
      handler: ReturnType<typeof mock>;
    }> => {
      fixture.proposeDeletion();
      const handler = mock(async () => ({ success: true as const }));
      const tool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool },
      ]);
      const service = fixture.create({
        pendingApprovalTtlMs: IDLE_ACTOR_TTL_MS,
        ...(idleTtlMs !== undefined
          ? { conversationActorIdleTtlMs: idleTtlMs }
          : {}),
      });
      const request = await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      return { service, handler, id: approvalIdOf(request) };
    };

    for (const route of ["button", "yes"] as const) {
      it(`refuses an expired approval via ${route} without executing or asking the model`, async () => {
        const { service, handler, id } = await requestShortApproval();
        await pastIdleActorTtl();
        const response =
          route === "button"
            ? await service.confirmPendingAction(
                "test-conversation",
                true,
                id,
                adminConfirmationContext,
              )
            : await service.chat(
                "yes",
                "test-conversation",
                adminConfirmationContext,
              );
        expect(handler).not.toHaveBeenCalled();
        expect(fixture.generate).toHaveBeenCalledTimes(1);
        expect(response.text).toContain("expired");
        expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            metadata: expect.objectContaining({
              cards: [
                expect.objectContaining({
                  id,
                  state: "output-denied",
                }),
              ],
            }),
          }),
        );
        expect(
          service
            .getConversationActors()
            .peek("test-conversation")
            ?.getSnapshot()
            .matches("idle"),
        ).toBe(true);
      });
    }

    it("records expiry at the approval deadline, before normal actor eviction", async () => {
      const addMessage = mock(fixture.conversations.addMessage);
      fixture.conversations.addMessage = addMessage;
      const { service, handler } = await requestShortApproval();
      await waitUntil(
        () =>
          addMessage.mock.calls.some(([message]) =>
            message.content.includes("expired"),
          ),
        "the deadline to close the card without waiting for a reply or idle eviction",
      );
      expect(getConversationActorCount(service)).toBe(1);
      const response = await service.chat(
        "yes",
        "test-conversation",
        adminConfirmationContext,
      );
      expect(response.text).toContain("expired");
      expect(handler).not.toHaveBeenCalled();
      expect(fixture.generate).toHaveBeenCalledTimes(1);
      expect(
        addMessage.mock.calls.filter(([message]) =>
          message.content.includes("expired"),
        ),
      ).toHaveLength(1);
    });

    it("releases an abandoned approval even when the idle timeout comes first", async () => {
      const { service, handler, id } = await requestShortApproval(1);
      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the abandoned approval to expire and its actor to be evicted",
      );
      expect(handler).not.toHaveBeenCalled();
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          content: expect.stringContaining("expired"),
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("rejects confirmation when the explicit approval id does not match", async () => {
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

      await service.chat("delete my note", "test-conversation");
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        "approval:wrong-call",
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe(
        "No pending action matches approval id 'approval:wrong-call'.",
      );
      expect(deleteHandler).not.toHaveBeenCalled();
    });

    it("fails closed when confirmation caller context is missing", async () => {
      fixture.proposeDeletion("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = fixture.create();

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "external", externalActorId: "eval-admin-alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );
      // Deliberately under-arity: the point is what happens when a caller
      // omits the context the signature requires, which a direct call cannot
      // express. The annotation states the expected result rather than
      // asserting it onto Reflect.apply's `any`.
      const response: AgentResponse = await Reflect.apply(
        service.confirmPendingAction,
        service,
        ["test-conversation", true, approvalIdOf(request)],
      );

      expect(response.text).toBe("Confirmation requires caller context.");
      expect(deleteHandler).not.toHaveBeenCalled();
    });

    it("rejects confirmation from a different non-admin actor in a shared conversation", async () => {
      fixture.proposeDeletion("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock((level) =>
        level === "admin" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = fixture.create();

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      const id = approvalIdOf(request);
      const publicResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(publicResponse.text).toBe(
        "You are not authorized to confirm this pending action.",
      );
      expect(
        publicResponse.pendingConfirmations?.map((item) => item.id),
      ).toEqual([id]);
      expect(deleteHandler).not.toHaveBeenCalled();

      const adminResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(adminResponse.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
    });

    it("returns promptly for a bystander message during a pending confirmation without stalling the queue", async () => {
      fixture.proposeDeletion("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      fixture.mcp.listAgentToolsForPermissionLevel = mock((level) =>
        level === "admin" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = fixture.create();

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      // A public bystander sends an arbitrary (non-yes/no) message while a
      // confirmation is pending. It must not block the serialized queue while
      // waiting for the Admin to resolve the pending action.
      const bystander = service.chat(
        "what's the weather?",
        "test-conversation",
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      // A deadline guard rather than a wait: the race below fails loudly with
      // this message if the queue stalls, instead of hanging until the runner
      // times out with no explanation.
      const timeout = Bun.sleep(1000).then((): never => {
        throw new Error("bystander chat stalled the queue");
      });

      const bystanderResponse = await Promise.race([bystander, timeout]);

      // The bystander gets an informative response and the confirmation is
      // left intact for the authorized actor.
      expect(bystanderResponse.text).toBe(
        "A pending action is awaiting confirmation. Please try again once it has been resolved.",
      );
      expect(
        bystanderResponse.pendingConfirmations?.map(({ id }) => id),
      ).toEqual([approvalIdOf(request)]);
      const denied = await service.chat("yes", "test-conversation", {
        userPermissionLevel: "public",
        interfaceType: "evaluation",
      });
      expect(denied.approvalState).toBe("waiting");
      expect(deleteHandler).not.toHaveBeenCalled();

      // The Admin can still confirm afterward through the serialized queue.
      const adminResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(adminResponse.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
    });
  });
});
