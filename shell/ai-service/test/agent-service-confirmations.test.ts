import { describe, expect, it, beforeEach, mock } from "bun:test";
import { AgentService } from "../src/agent-service";
import type { AgentResponse } from "../src";
import type { AgentConfig, ChatContext } from "../src/agent-types";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { Tool } from "@brains/mcp-service";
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
    it.each(["web-chat", "mcp", "cli", "slack"])(
      "requires a separate %s decision by the requester per peer message, even if the model repeats ids",
      async (transport) => {
        const toolName = "agent_call";
        const messages = ["First?", "Second?"];
        const agent = "partner.example";
        const handler = mock(async (_input: unknown) => ({
          success: true as const,
          data: {
            state: "completed",
            response: "Saturday.",
            sources: [
              {
                id: "post:rota",
                title: "Rota",
                source: "post",
                url: "https://partner.example/rota",
              },
            ],
          },
          completionDetail: "Saturday.",
        }));
        const tool: Tool = {
          name: toolName,
          description: "Ask",
          inputSchema: { agent: z.string(), message: z.string() },
          visibility: "trusted",
          handler,
        };
        fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
          { pluginId: "test", tool },
        ]);
        const calls = messages.map((message, i) => ({
          toolName,
          toolCallId: `call-${i}`,
          input: { agent, message },
        }));
        fixture.result = {
          text: "Sent!",
          steps: [
            {
              toolCalls: calls,
              toolResults: calls.map(({ toolName, toolCallId, input }) => ({
                toolName,
                toolCallId,
                output: {
                  needsConfirmation: true,
                  toolName,
                  summary: `Send this message to ${agent}?`,
                  preview: input.message,
                  completionSummary: `Reply from ${agent}`,
                  args: {
                    ...input,
                    confirmed: true,
                    confirmationToken: "private",
                  },
                },
              })),
            },
          ],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
        const service = fixture.create();
        const user = (
          userId: string,
          interfaceType = transport,
        ): ChatContext => ({
          interfaceType,
          channelId: "original",
          userPermissionLevel: "admin" as const,
          actor: {
            identity: { kind: "user" as const, userId, canonicalId: userId },
            interfaceType,
            role: "user" as const,
          },
        });
        const owner: ChatContext = {
          ...user("alice"),
          userPermissionLevel: "trusted",
        };
        const room = "test-conversation";
        if (!owner.actor) throw new Error("Missing requester");
        const bot = { ...owner, actor: { ...owner.actor, isBot: true } };
        const blocked = await service.chat("Ask twice", room, bot);
        expect(blocked.text).toContain("Nothing sent");
        expect(blocked.pendingConfirmations ?? []).toHaveLength(0);
        expect(blocked.cards ?? []).toHaveLength(0);
        expect(fixture.generate).toHaveBeenCalledTimes(1);
        fixture.generate.mockClear();
        const first = await service.chat("Ask twice", room, owner);
        expect(first.text).toContain("Nothing sent");
        expect(first.pendingConfirmations).toHaveLength(2);
        expect(JSON.stringify(first)).not.toContain("confirmationToken");
        const [one, two] = first.pendingConfirmations ?? [];
        if (!one || !two) throw new Error("Missing reviews");
        const decide = (
          id: string,
          yes = true,
          caller = owner,
        ): Promise<AgentResponse> =>
          service.confirmPendingAction(room, yes, id, caller);
        await decide(one.id, false);
        await service.chat("yes", room, owner);
        expect(two.id).toStartWith("approval:peer-");
        await decide(two.id, true, bot);
        await decide(two.id, true, {
          ...owner,
          actor: { ...owner.actor, role: "assistant" },
        });
        expect(handler).not.toHaveBeenCalled();
        const denied = await decide(two.id, true, user("bob"));
        expect(denied.pendingConfirmations).toEqual([]);
        expect(
          (await service.chat("yes", room, user("bob"))).pendingConfirmations,
        ).toEqual([]);
        const { channelId: _channel, ...unbound } = owner;
        await decide(two.id, true, unbound);
        await decide(two.id, true, {
          ...owner,
          userPermissionLevel: "public",
        });
        await decide(
          two.id,
          true,
          user("alice", transport === "cli" ? "web-chat" : "cli"),
        );
        await decide(two.id, true, { ...owner, channelId: "elsewhere" });
        await decide(two.id, true, {
          ...owner,
          interfaceId: "another-install",
        });
        await decide(two.id, true, {
          ...owner,
          audience: {
            permissionLevel: "trusted",
            directMessages: false,
            groupId: "different-group",
          },
        });
        expect(handler).not.toHaveBeenCalled();
        const [sent] = await Promise.all([decide(two.id), decide(two.id)]);
        expect(sent.text).toBe("Reply from partner.example\n\nSaturday.");
        expect(sent.cards).toContainEqual(
          expect.objectContaining({
            kind: "sources",
            sources: [expect.objectContaining({ title: "Rota" })],
          }),
        );
        expect(handler).toHaveBeenCalledTimes(1);
        expect(two.args).toEqual({ agent, message: "Second?" });
        expect(handler).toHaveBeenCalledWith(
          {
            agent,
            message: "Second?",
            confirmed: true,
            confirmationToken: "private",
          },
          expect.objectContaining({
            interfaceType: transport,
            peerMessageReview: true,
          }),
        );
        expect(fixture.generate).toHaveBeenCalledTimes(1);
        const fresh = await service.chat("Ask again", room, owner);
        expect(fresh.pendingConfirmations?.[1]?.id).not.toBe(two.id);
        await decide(two.id);
        expect(handler).toHaveBeenCalledTimes(1);
      },
    );

    describe("a reply that asks for confirmation with nothing to approve", () => {
      const usage = { inputTokens: 1, outputTokens: 2, totalTokens: 3 };
      const claim = (
        steps: BrainAgentResult["steps"] = [],
        text = "Confirmation required.",
      ): BrainAgentResult => ({ text, steps, usage });
      const call = (
        toolName: string,
        output: unknown,
      ): BrainAgentResult["steps"][number] => ({
        toolCalls: [{ toolCallId: `call-${toolName}`, toolName, input: {} }],
        toolResults: [{ toolCallId: `call-${toolName}`, toolName, output }],
      });
      const proposal = call("system_update", {
        needsConfirmation: true,
        toolName: "system_update",
        summary: "Update the note?",
        args: { id: "note" },
      });
      const ask = async (
        ...results: BrainAgentResult[]
      ): Promise<AgentResponse> => {
        const remaining = [...results];
        fixture.generate.mockImplementation(
          async () => remaining.shift() ?? claim(),
        );
        const tool = (
          name: string,
          sideEffects: NonNullable<Tool["sideEffects"]>,
        ): { pluginId: string; tool: Tool } => ({
          pluginId: "system",
          tool: {
            name,
            description: name,
            inputSchema: {},
            handler: async () => ({ success: true, data: {} }),
            sideEffects,
          },
        });
        fixture.mcp.listAgentToolsForPermissionLevel = mock(() => [
          tool("system_get", "none"),
          tool("system_update", "writes"),
        ]);
        return fixture
          .create()
          .chat(
            "replace the note",
            "test-conversation",
            adminConfirmationContext,
          );
      };

      it("asks the model again and returns the approval it then requests", async () => {
        const response = await ask(claim(), claim([proposal], ""));

        expect(fixture.generate).toHaveBeenCalledTimes(2);
        expect(response.text).toBe("Confirmation required.");
        expect(response.pendingConfirmations).toHaveLength(1);
        expect(response.usage.totalTokens).toBe(6);
        expect(
          fixture.generate.mock.calls[1]?.[0].messages.at(-1),
        ).toMatchObject({
          role: "user",
        });
      });

      it("asks again after reads and after an update that was refused", async () => {
        const response = await ask(
          claim(
            [
              call("system_get", { success: true, data: {} }),
              call("system_update", { success: false, error: "Not found" }),
            ],
            "Here is the change.\n\nConfirmation required.",
          ),
          claim([proposal], ""),
        );

        expect(fixture.generate).toHaveBeenCalledTimes(2);
        expect(response.pendingConfirmations).toHaveLength(1);
      });

      it("says nothing is waiting when the model still requests no approval", async () => {
        const response = await ask(claim(), claim());

        expect(fixture.generate).toHaveBeenCalledTimes(2);
        expect(response.pendingConfirmations).toBeUndefined();
        expect(response.text).not.toContain("Confirmation required");
        expect(response.text).toContain("Nothing is waiting for your approval");
      });

      it("does not run the turn again once something was written", async () => {
        const response = await ask(
          claim([call("system_update", { success: true, data: {} })]),
        );

        expect(fixture.generate).toHaveBeenCalledTimes(1);
        expect(response.text).not.toContain("Confirmation required");
      });
    });

    describe("a reply that leaves out what was asked for", () => {
      const usage = { inputTokens: 1, outputTokens: 2, totalTokens: 3 };
      const result = (
        text: string,
        steps: BrainAgentResult["steps"] = [],
      ): BrainAgentResult => ({ text, steps, usage });
      const call = (
        toolName: string,
        output: unknown,
      ): BrainAgentResult["steps"][number] => ({
        toolCalls: [
          {
            toolCallId: `call-${toolName}`,
            toolName,
            input: { action: "status" },
          },
        ],
        toolResults: [{ toolCallId: `call-${toolName}`, toolName, output }],
      });
      const status = call("playbook_manage", {
        success: true,
        data: { activeRun: { id: "run", status: "active" } },
      });
      const list = call("action-board_list", {
        success: true,
        data: { cards: ["Posters need a room number"] },
      });
      const blockers = "The posters need a room number.";
      const advice = "Confirm the room first, so the posters can be printed.";
      const ask = async (
        check: NonNullable<AgentConfig["replyDraftCheck"]>,
        ...results: BrainAgentResult[]
      ): Promise<AgentResponse> => {
        const remaining = [...results];
        fixture.generate.mockImplementation(
          async () => remaining.shift() ?? result("Unexpected"),
        );
        return fixture
          .create({ replyDraftCheck: check })
          .chat(
            "Now finish it. What is still blocking us?",
            "test-conversation",
            adminConfirmationContext,
          );
      };

      it("asks once more, without tools, from what the turn already read", async () => {
        const addMessage = mock(fixture.conversations.addMessage);
        fixture.conversations.addMessage = addMessage;
        const check = mock(async () => "No first action is recommended.");
        const response = await ask(
          check,
          result(blockers, [status, list]),
          result(advice),
        );

        expect(response.text).toBe(advice);
        expect(response.usage.totalTokens).toBe(6);
        expect(check).toHaveBeenCalledTimes(1);
        expect(check).toHaveBeenCalledWith(
          expect.objectContaining({
            question: "Now finish it. What is still blocking us?",
            reply: blockers,
            userPermissionLevel: "admin",
          }),
        );
        expect(fixture.generate).toHaveBeenCalledTimes(2);
        const retry = fixture.generate.mock.calls[1]?.[0];
        expect(retry?.options.disableTools).toBe(true);
        const reminder = JSON.stringify(retry?.messages.at(-1));
        expect(reminder).toContain("No first action is recommended.");
        expect(reminder).toContain("Posters need a room number");
        // The saved reply keeps the facts of the turn that did the reading.
        const saved = JSON.stringify(addMessage.mock.calls.at(-1));
        expect(saved).toContain(advice);
        expect(saved).not.toContain(blockers);
        expect(saved).toContain("action-board_list");
      });

      it("sends the draft as written when nothing is missing", async () => {
        const response = await ask(
          async () => undefined,
          result(blockers, [status, list]),
        );
        expect(response.text).toBe(blockers);
        expect(fixture.generate).toHaveBeenCalledTimes(1);
      });

      it("sends the draft when the check fails", async () => {
        const response = await ask(
          async () => {
            throw new Error("judge unavailable");
          },
          result(blockers, [status, list]),
        );
        expect(response.text).toBe(blockers);
        expect(fixture.generate).toHaveBeenCalledTimes(1);
      });

      it("keeps the draft when the second answer is empty", async () => {
        const response = await ask(
          async () => "No first action is recommended.",
          result(blockers, [status, list]),
          result(""),
        );
        expect(response.text).toBe(blockers);
      });

      it("never checks a reply that awaits an approval", async () => {
        const check = mock(async () => "No first action is recommended.");
        const response = await ask(
          check,
          result("", [
            call("system_update", {
              needsConfirmation: true,
              toolName: "system_update",
              summary: "Update the note?",
              args: { id: "note" },
            }),
          ]),
        );
        expect(response.pendingConfirmations).toHaveLength(1);
        expect(check).not.toHaveBeenCalled();
        expect(fixture.generate).toHaveBeenCalledTimes(1);
      });
    });

    it("implicitly declines an authorized pending confirmation before processing a topic change", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");

      const service = fixture.create();

      const pending = await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      expect(pending.text).toBe(
        "Please confirm deleting the note.\n\nConfirmation required.",
      );

      fixture.result = {
        text: "fresh answer",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      };

      const response = await service.chat(
        "actually, tell me something else",
        "test-conversation",
        adminConfirmationContext,
      );

      expect(response.text).toBe("fresh answer");
      expect(response.pendingConfirmations).toBeUndefined();
      expect(fixture.generate).toHaveBeenCalledTimes(2);
      expect(fixture.conversations.addMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id: approvalIdOf(pending),
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("says an approved action's outcome is unknown when recording it fails, and logs why once", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");
      const failure = new Error("SQLITE_FULL at /data/brain.db");
      const logged = createMockLogger();
      const service = AgentService.createFresh(
        fixture.mcp,
        fixture.conversations,
        fixture.character,
        fixture.profile,
        logged,
        { agentFactory: fixture.factory },
      );
      const pending = await service.chat(
        "Delete the note",
        "test-conversation",
        adminConfirmationContext,
      );
      fixture.conversations.addMessage = mock(() => Promise.reject(failure));

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(pending),
        adminConfirmationContext,
      );

      expect(response.text).toBe(
        "Something went wrong while I was doing this, so I cannot say whether it was done. Check before you ask for it again.",
      );
      expect(response.error).toBe(response.text);
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith(
        "Approved action failed",
        expect.objectContaining({
          conversationId: "test-conversation",
          approvalId: approvalIdOf(pending),
          error: failure,
        }),
      );
    });

    it("confirms from an unclassified plain yes sent through chat", async () => {
      fixture.proposeDeletion("Please confirm deleting the note.");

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

      await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      const response = await service.chat(
        "yes",
        "test-conversation",
        adminConfirmationContext,
      );

      expect(response.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
      expect(fixture.generate).toHaveBeenCalledTimes(1);
    });
  });
});
