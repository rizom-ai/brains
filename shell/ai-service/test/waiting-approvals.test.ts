import { beforeEach, describe, expect, it } from "bun:test";
import type {
  IConversationService,
  Message,
} from "@brains/conversation-service";
import { MCPService } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { AgentService } from "../src/agent-service";
import type { BrainAgentResult, ChatContext } from "../src/agent-types";

// Someone writes in a shared conversation while what others asked for waits.

const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
const WAITING =
  "A pending action is awaiting confirmation. Please try again once it has been resolved.";

/** An administrator in the shared room. */
function admin(userId: string): ChatContext {
  return {
    userPermissionLevel: "admin",
    interfaceType: "matrix",
    interfaceId: "matrix",
    channelId: "room",
    channelName: "room",
    actor: {
      identity: { kind: "user", userId },
      interfaceType: "matrix",
      role: "user",
    },
  };
}

describe("a message written while approvals wait", () => {
  let history: Message[];
  let saved: number;
  /** The tools the model calls in its next turn, each asking for approval. */
  let proposes: string[];
  let service: AgentService;

  beforeEach(() => {
    history = [];
    saved = 0;
    proposes = [];
    const mcp = MCPService.createFresh(
      createMockMessageBus(),
      createSilentLogger(),
    );
    mcp.registerTool("notes", {
      name: "notes_save",
      description: "Save",
      inputSchema: {},
      visibility: "trusted",
      sideEffects: "writes",
      handler: async () => {
        saved += 1;
        return { success: true, data: {} };
      },
    });
    const conversations: IConversationService = {
      startConversation: async () => "room",
      addMessage: async ({ conversationId, role, content, metadata }) => {
        history.push({
          id: `m${history.length + 1}`,
          conversationId,
          role,
          content,
          timestamp: "2026-12-01T00:00:00.000Z",
          metadata: JSON.stringify(metadata ?? {}),
        });
      },
      getMessages: async () => history,
      countMessages: async () => history.length,
      getConversation: async () => null,
      listConversations: async () => [],
      searchConversations: async () => [],
      updateConversationMetadata: async () => false,
      forgetMessages: async (): Promise<number> => 0,
      deleteConversation: async () => false,
      deleteExpiredGuestConversations: async () => 0,
      close: () => undefined,
    };
    service = AgentService.createFresh(
      mcp,
      conversations,
      {
        getCharacter: () => ({
          name: "Test Brain",
          role: "Assistant",
          purpose: "Test",
          values: [],
        }),
      },
      { getProfile: () => ({ name: "Anchor", description: "Test" }) },
      createSilentLogger(),
      {
        agentFactory: () => ({
          generate: async (): Promise<BrainAgentResult> => {
            const calls = proposes.map((toolName, index) => ({
              toolCallId: `call-${index}`,
              toolName,
            }));
            proposes = [];
            return {
              text: calls.length ? "" : "An answer.",
              steps: calls.length
                ? [
                    {
                      toolCalls: calls.map((call) => ({ ...call, input: {} })),
                      toolResults: calls.map((call) => ({
                        ...call,
                        output: {
                          needsConfirmation: true,
                          toolName: call.toolName,
                          summary: `Do ${call.toolName}?`,
                          args: {},
                        },
                      })),
                    },
                  ]
                : [],
              usage,
            };
          },
        }),
      },
    );
  });

  const say = (
    userId: string,
    message: string,
  ): ReturnType<AgentService["chat"]> =>
    service.chat(message, "room", admin(userId));

  /** Alice asks for something that waits, and gets the ids of what does. */
  async function aliceAsks(...tools: string[]): Promise<Map<string, string>> {
    proposes = tools;
    const { pendingConfirmations } = await say("alice", "Please do this.");
    return new Map(
      pendingConfirmations?.map(({ toolName, id }) => [toolName, id]),
    );
  }

  it("is told what it waits for when its writer may decide only some of them", async () => {
    const waiting = await aliceAsks("notes_save", "agent_call");

    const told = await say("bob", "What is on today?");
    expect(told).toMatchObject({ text: WAITING, approvalState: "waiting" });
    // The message to the other brain is for Alice alone to see.
    expect(told.pendingConfirmations?.map(({ toolName }) => toolName)).toEqual([
      "notes_save",
    ]);
    expect(history.map(({ content }) => content).join()).not.toContain(
      "cancelled",
    );

    await service.confirmPendingAction(
      "room",
      true,
      waiting.get("notes_save") ?? "",
      admin("alice"),
    );
    expect(saved).toBe(1);
  });

  it("never declines what someone else asked for", async () => {
    const waiting = await aliceAsks("notes_save");

    expect((await say("bob", "What is on today?")).text).toBe(WAITING);
    await service.confirmPendingAction(
      "room",
      true,
      waiting.get("notes_save") ?? "",
      admin("alice"),
    );
    expect(saved).toBe(1);
    expect((await say("bob", "What is on today?")).text).toBe("An answer.");
  });

  it("still leaves the decision to anyone who may make it", async () => {
    await aliceAsks("notes_save");
    expect((await say("bob", "no")).text).toContain("cancelled");
    expect((await say("bob", "What is on today?")).text).toBe("An answer.");
  });

  it("puts aside what its own writer asked for, and is answered", async () => {
    await aliceAsks("notes_save", "agent_call");
    expect((await say("alice", "Something else.")).text).toBe("An answer.");
    expect(saved).toBe(0);
  });
});
