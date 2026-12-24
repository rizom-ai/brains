import { beforeEach, describe, expect, it, mock } from "bun:test";
import type {
  IConversationService,
  Message,
} from "@brains/conversation-service";
import {
  MCPService,
  PRIVATE_ELSEWHERE_ERROR,
  type Tool,
  type ToolContext,
} from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { createSilentLogger } from "@brains/test-utils";
import type { UserPermissionLevel } from "@brains/templates";
import type { ModelMessage } from "ai";
import { AgentService } from "../src/agent-service";
import type {
  BrainAgentConfig,
  BrainAgentResult,
  BrainCallOptions,
  ChatContext,
} from "../src/agent-types";
import { buildAgentInstructions } from "../src/brain-instructions";
import { convertToSDKTools } from "../src/sdk-tools";

// In a shared place the brain shows what everyone there may see, whoever
// asks; the asker's own rights only decide what they may do.

const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
const identity = {
  name: "Test Brain",
  role: "Assistant",
  purpose: "Test",
  values: ["accuracy"],
};
const teamChannel = {
  permissionLevel: "trusted",
  directMessages: true,
} as const;
const publicChannel = {
  permissionLevel: "public",
  directMessages: true,
} as const;

function speaker(
  userPermissionLevel: UserPermissionLevel,
  audience?: ChatContext["audience"],
): ChatContext {
  return {
    userPermissionLevel,
    interfaceType: "discord",
    channelId: "discord:guild:general",
    channelName: "general",
    actor: {
      identity: { kind: "user", userId: `usr_${userPermissionLevel}` },
      interfaceType: "discord",
      role: "user",
    },
    ...(audience && { audience }),
  };
}

function storedMessage(
  id: string,
  role: "user" | "assistant",
  content: string,
  userPermissionLevel: UserPermissionLevel,
): Message {
  return {
    id,
    conversationId: "general",
    role,
    content,
    timestamp: "2026-12-01T00:00:00.000Z",
    metadata: JSON.stringify({ userPermissionLevel }),
  };
}

function tool(
  name: string,
  options: Pick<Tool, "handler"> & Partial<Tool>,
): Tool {
  return { name, description: name, inputSchema: {}, ...options };
}

describe("a turn in a shared place", () => {
  let history: Message[];
  let saved: Parameters<IConversationService["addMessage"]>[0][];
  let answers: BrainAgentResult[];
  let calls: { messages: ModelMessage[]; options: BrainCallOptions }[];
  let configured: BrainAgentConfig[];
  let contextLevels: unknown[];
  let mcp: MCPService;
  let service: AgentService;

  beforeEach(() => {
    history = [];
    saved = [];
    answers = [];
    calls = [];
    configured = [];
    contextLevels = [];
    mcp = MCPService.createFresh(createMockMessageBus(), createSilentLogger());
    const conversations: IConversationService = {
      startConversation: async () => "general",
      addMessage: async (request) => {
        saved.push(request);
      },
      getMessages: async () => history,
      countMessages: async () => 0,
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
      { getCharacter: () => identity },
      { getProfile: () => ({ name: "Anchor", description: "Test" }) },
      createSilentLogger(),
      {
        agentFactory: (config) => {
          configured.push(config);
          return {
            generate: async ({
              messages,
              options,
            }): Promise<BrainAgentResult> => {
              calls.push({ messages, options });
              return answers.shift() ?? { text: "Answer.", steps: [], usage };
            },
          };
        },
        agentContextProvider: async (request) => {
          contextLevels.push(request.userPermissionLevel);
          return [];
        },
      },
    );
  });

  function lastOptions(): BrainCallOptions {
    const last = calls.at(-1);
    if (!last) throw new Error("The model was not called");
    return last.options;
  }

  it("answers, remembers and recalls at the lower of the asker's level and the place's", async () => {
    const cases = [
      ["admin", publicChannel, "public"],
      ["admin", teamChannel, "trusted"],
      ["trusted", publicChannel, "public"],
      ["public", teamChannel, "public"],
      ["admin", undefined, "admin"],
    ] as const;
    for (const [asker, audience, shown] of cases) {
      saved = [];
      await service.chat("Plans?", `c-${shown}`, speaker(asker, audience));
      expect(lastOptions().userPermissionLevel).toBe(shown);
      expect(contextLevels.at(-1)).toBe(shown);
      expect(
        saved.map(({ metadata }) => metadata?.["userPermissionLevel"]),
      ).toEqual([shown, shown]);
    }
  });

  it("does not replay what was answered while the place was held to a higher level", async () => {
    history = [
      storedMessage("1", "user", "What is the budget?", "trusted"),
      storedMessage("2", "assistant", "The shared budget is 5.", "trusted"),
      storedMessage("3", "assistant", "Our site is up.", "public"),
    ];
    await service.chat("And now?", "general", speaker("admin", teamChannel));
    expect(JSON.stringify(calls.at(-1)?.messages)).toContain("budget is 5");

    // Someone the brain does not know was invited.
    await service.chat("And now?", "general", speaker("admin", publicChannel));
    const replayed = JSON.stringify(calls.at(-1)?.messages);
    expect(replayed).toContain("Our site is up");
    expect(replayed).not.toContain("budget");
  });

  it("replays a chat its owner shared, without what stays with them", async () => {
    const answered = (
      id: string,
      content: string,
      answerLevel: string,
    ): Message => ({
      ...storedMessage(id, "assistant", content, "admin"),
      metadata: JSON.stringify({ userPermissionLevel: "admin", answerLevel }),
    });
    history = [
      storedMessage("1", "user", "How do we write?", "admin"),
      answered("2", "In short sentences.", "trusted"),
      storedMessage("3", "user", "What does it cost?", "admin"),
      answered("4", "The printer asked 900.", "admin"),
    ];
    await service.chat(
      "And now?",
      "general",
      speaker("trusted", { ...teamChannel, sharedChat: true }),
    );
    const replayed = JSON.stringify(calls.at(-1)?.messages);
    expect(replayed).toContain("short sentences");
    expect(replayed).toContain("How do we write?");
    expect(replayed).not.toContain("cost");
    expect(replayed).not.toContain("900");

    // A room they were let into later is no chat its owner shared.
    await service.chat("And now?", "general", speaker("trusted", teamChannel));
    expect(JSON.stringify(calls.at(-1)?.messages)).not.toContain("short");
  });

  it("notes on a private answer whether the team could read what it came from", async () => {
    await service.chat("Plans?", "general", speaker("admin", undefined));
    expect(saved[1]?.metadata?.["answerLevel"]).toBe("trusted");
    saved = [];
    await service.chat("Plans?", "general", speaker("trusted", undefined));
    expect(saved[1]?.metadata).not.toHaveProperty("answerLevel");
  });

  it("reads with the group whose place it is, and remembers that it did", async () => {
    const groups: unknown[] = [];
    mcp.registerTool(
      "system",
      tool("system_look", {
        handler: async (_input, context) => {
          groups.push(context.readerGroupId);
          return { success: true, data: {} };
        },
        visibility: "public",
        sideEffects: "none",
      }),
    );
    const groupRoom = { ...teamChannel, groupId: "grp_board" };
    await service.chat("Plans?", "general", speaker("admin", groupRoom));
    expect(lastOptions().sharedPlace?.groupId).toBe("grp_board");
    expect(saved.map(({ metadata }) => metadata?.["groupId"])).toEqual([
      "grp_board",
      "grp_board",
    ]);
    saved = [];
    await service.chat("Plans?", "general", speaker("admin", teamChannel));
    expect(lastOptions().sharedPlace).not.toHaveProperty("groupId");
    expect(saved[0]?.metadata).not.toHaveProperty("groupId");
  });

  it("offers reads at the place's level and the asker's own actions", async () => {
    const handler: Tool["handler"] = async () => ({ success: true, data: {} });
    mcp.registerTool(
      "mail",
      tool("mail_list", { handler, visibility: "admin", sideEffects: "none" }),
    );
    mcp.registerTool(
      "site",
      tool("site_rebuild", {
        handler,
        visibility: "admin",
        sideEffects: "external",
      }),
    );
    await service.chat("Rebuild", "general", speaker("admin", teamChannel));
    const { userPermissionLevel, sharedPlace } = lastOptions();
    expect(
      configured[0]
        ?.getToolsForPermission(
          userPermissionLevel,
          sharedPlace?.actorPermissionLevel,
        )
        .map(({ name }) => name),
    ).toEqual(["site_rebuild"]);
  });

  describe("an approval", () => {
    let ran: ToolContext[];

    beforeEach(() => {
      ran = [];
      mcp.registerTool(
        "notes",
        tool("notes_file", {
          visibility: "trusted",
          sideEffects: "writes",
          handler: async (_input, context) => {
            ran.push(context);
            return { success: true, data: { filed: true } };
          },
        }),
      );
      answers.push({
        text: "",
        steps: [
          {
            toolCalls: [
              { toolCallId: "call-1", toolName: "notes_file", input: {} },
            ],
            toolResults: [
              {
                toolCallId: "call-1",
                toolName: "notes_file",
                output: {
                  needsConfirmation: true,
                  toolName: "notes_file",
                  summary: "File the shared budget?",
                  args: {},
                },
              },
            ],
          },
        ],
        usage,
      });
    });

    async function request(): Promise<string> {
      const asked = await service.chat(
        "File it",
        "general",
        speaker("admin", teamChannel),
      );
      const [pending] = asked.pendingConfirmations ?? [];
      if (!pending) throw new Error("Nothing awaits approval");
      return pending.id;
    }

    it("runs as the asker and shows the result at the place's level", async () => {
      const id = await request();
      await service.confirmPendingAction(
        "general",
        true,
        id,
        speaker("admin", teamChannel),
      );
      expect(ran).toHaveLength(1);
      expect(ran[0]).toMatchObject({
        userPermissionLevel: "trusted",
        actorPermissionLevel: "admin",
      });
    });

    it("is held to the requester's own level: a trusted reader cannot approve it", async () => {
      const id = await request();
      const refused = await service.confirmPendingAction(
        "general",
        true,
        id,
        speaker("trusted", teamChannel),
      );
      expect(refused.text).toContain("not authorized");
      expect(refused.approvalState).toBe("waiting");
      expect(ran).toEqual([]);
    });

    it("lapses when the place is held to a lower level since, and does not repeat it", async () => {
      const id = await request();
      const late = await service.confirmPendingAction(
        "general",
        true,
        id,
        speaker("admin", publicChannel),
      );
      expect(late.text).toContain("expired");
      expect(late.approvalState).toBe("expired");
      expect(JSON.stringify(late)).not.toContain("budget");
      expect(ran).toEqual([]);

      const next = await service.chat(
        "yes",
        "general",
        speaker("public", publicChannel),
      );
      expect(JSON.stringify(next)).not.toContain("budget");
    });

    it("is not ended by a stranger who may see less than the place", async () => {
      const id = await request();
      await service.chat("yes", "general", speaker("public", teamChannel));
      await service.confirmPendingAction(
        "general",
        true,
        id,
        speaker("admin", teamChannel),
      );
      expect(ran).toHaveLength(1);
    });
  });
});

describe("tools called in a shared place", () => {
  async function execute(
    called: Tool,
    levels: {
      userPermissionLevel: UserPermissionLevel;
      actorPermissionLevel?: UserPermissionLevel;
    },
  ): Promise<unknown> {
    const sdk = convertToSDKTools(
      [called],
      {
        conversationId: "general",
        interfaceType: "discord",
        channelId: "discord:guild:general",
        actor: { kind: "user", userId: "usr_admin" },
        ...levels,
      },
      { emit: () => undefined },
    )[called.name];
    if (!sdk?.execute) throw new Error("No tool");
    return sdk.execute({}, { toolCallId: "call-1", messages: [], context: {} });
  }

  it("runs a plugin's own admin tool as the asker without showing its answer", async () => {
    const handler = mock(async (_input: unknown, _context: ToolContext) => ({
      success: true as const,
      data: { inbox: "secret" },
    }));
    const result = await execute(
      tool("mail_sync", {
        handler,
        visibility: "admin",
        sideEffects: "external",
      }),
      { userPermissionLevel: "trusted", actorPermissionLevel: "admin" },
    );
    expect(handler.mock.calls[0]?.[1].userPermissionLevel).toBe("admin");
    expect(result).toMatchObject({ success: true });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("refuses its approval there, and gives it in private", async () => {
    const send = tool("mail_send", {
      visibility: "admin",
      sideEffects: "external",
      handler: async () => ({
        needsConfirmation: true,
        toolName: "mail_send",
        summary: "Send secret?",
        args: {},
      }),
    });
    expect(
      await execute(send, {
        userPermissionLevel: "public",
        actorPermissionLevel: "admin",
      }),
    ).toEqual({ success: false, error: PRIVATE_ELSEWHERE_ERROR });
    expect(await execute(send, { userPermissionLevel: "admin" })).toMatchObject(
      { needsConfirmation: true, summary: "Send secret?" },
    );
  });
});

describe("what the brain says about a shared place", () => {
  const offer =
    "Here I keep to what everyone in this conversation may see. You can also ask me in a direct message.";
  const instructions = (
    userPermissionLevel: UserPermissionLevel,
    sharedPlace?: BrainCallOptions["sharedPlace"],
  ): string =>
    buildAgentInstructions(
      { identity },
      { userPermissionLevel, ...(sharedPlace && { sharedPlace }) },
    );

  it("gives someone who may see more one sentence to hear, and their own level", () => {
    const text = instructions("trusted", {
      actorPermissionLevel: "admin",
      directMessages: true,
    });
    expect(text).toContain(offer);
    expect(text).toContain("permission level is **Admin**");
    expect(text).not.toContain("reading restricted/private content");
    expect(text).toContain(
      "Private account details and access logs are not saved content",
    );
    expect(instructions("admin")).not.toContain(
      "Private account details and access logs",
    );
  });

  it("names a private chat where there are no direct messages", () => {
    expect(
      instructions("trusted", {
        actorPermissionLevel: "admin",
        directMessages: false,
      }),
    ).toContain("You can also ask me in a private chat.");
  });

  it("answers whether there is anything hidden in one sentence, at every level", () => {
    const here =
      "I only see what everyone in this conversation may see, so I can't say whether there is anything else.";
    const alone =
      "I only see what you may see, so I can't say whether there is anything else.";
    const team = {
      actorPermissionLevel: "trusted",
      directMessages: true,
    } as const;
    const admin = {
      actorPermissionLevel: "admin",
      directMessages: true,
    } as const;

    expect(instructions("trusted", team)).toContain(`"${here}"`);
    expect(instructions("public", team)).toContain(
      `"${here} You can also ask me in a direct message."`,
    );
    expect(instructions("trusted", admin)).toContain(
      `"${here} You can also ask me in a direct message."`,
    );
    for (const level of ["public", "trusted"] as const)
      expect(instructions(level)).toContain(`"${alone}"`);
    // A search that mentions something private is still a search.
    expect(instructions("public")).toContain("look it up as always");
    // An admin in private sees everything, so may be told.
    expect(instructions("admin")).not.toContain("I can't say whether");
  });

  it("never denies what was said before others could read along", () => {
    const earlier =
      "Others can read along here, so I don't use what was said here in private before.";
    for (const actorPermissionLevel of ["trusted", "admin"] as const)
      expect(
        instructions("trusted", { actorPermissionLevel, directMessages: true }),
      ).toContain(earlier);
    expect(instructions("trusted")).not.toContain(earlier);
  });

  it("says nothing to someone who sees as much as the place, or asks in private", () => {
    for (const text of [
      instructions("trusted", {
        actorPermissionLevel: "trusted",
        directMessages: true,
      }),
      instructions("admin"),
    ])
      expect(text).not.toContain(offer);
  });
});
