import { beforeEach, describe, expect, it } from "bun:test";
import type {
  IConversationService,
  Message,
} from "@brains/conversation-service";
import {
  agentTurnFailedMessage,
  approvedActionFailedMessage,
} from "@brains/contracts";
import { notePeerContent } from "@brains/operation-context";
import {
  MCPService,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { createSilentLogger } from "@brains/test-utils";
import { AgentService } from "../src/agent-service";
import type { BrainAgentResult, ChatContext } from "../src/agent-types";
import { convertToSDKTools, type ToolContextInfo } from "../src/sdk-tools";

// An answer made from records kept for a people group belongs to that group:
// it goes back to the model only for someone in the group, reading alone.

const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
const SECRET = "cut the choir";
const team = { permissionLevel: "trusted", directMessages: true } as const;

const COPIED = "Their budget is 40.";

function readCopyAndFail(): never {
  notePeerContent(["third.example"]);
  throw new Error(`Could not parse: ${COPIED}`);
}

/** Someone Trusted: alone, unless the turn is given an audience. */
function speaker(
  userId: string,
  more: Partial<ChatContext> = { onlyAskerReads: true },
): ChatContext {
  return {
    userPermissionLevel: "trusted",
    interfaceType: "matrix",
    channelId: "room",
    channelName: "room",
    actor: {
      identity: { kind: "user", userId },
      interfaceType: "matrix",
      role: "user",
    },
    ...more,
  };
}

describe("a turn that reads a group's own records", () => {
  let history: Message[];
  let members: Record<string, string[]>;
  let given: string[];
  /** What the model does in its next turn, through the turn's own tools. */
  let next: "read" | "propose" | "fail" | undefined;
  /** The approved edit reads what another brain shared, then breaks off. */
  let editFails: boolean;
  let ran: ToolContext[];
  let service: AgentService;

  beforeEach(() => {
    history = [];
    members = { alice: ["grp_board", "grp_choir"], bob: ["grp_choir"] };
    given = [];
    next = undefined;
    editFails = false;
    ran = [];
    const mcp = MCPService.createFresh(
      createMockMessageBus(),
      createSilentLogger(),
    );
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
      getMessages: async (_id, options) =>
        history.slice(-(options?.limit ?? history.length)),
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
    // Stands for system_get and system_update on a record of the board.
    mcp.registerTool("notes", {
      name: "notes_edit",
      description: "Edit",
      inputSchema: {},
      visibility: "trusted",
      sideEffects: "writes",
      handler: async (_input, context) => {
        ran.push(context);
        context.noteGroupRecords?.(["grp_board"]);
        if (editFails) readCopyAndFail();
        return { success: true, data: { edited: SECRET } };
      },
    });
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
        memberGroupIds: async (actor) =>
          (actor.kind === "user" ? members[actor.userId] : undefined) ?? [],
        agentFactory: () => ({
          generate: async ({
            messages,
            options,
          }): Promise<BrainAgentResult> => {
            given.push(JSON.stringify(messages));
            const doing = next;
            next = undefined;
            if (!doing) return { text: "Hello.", steps: [], usage };
            if (doing === "fail") readCopyAndFail();
            options.groupReads?.add("grp_board");
            if (doing === "read")
              return { text: `The board will ${SECRET}.`, steps: [], usage };
            const call = {
              toolCallId: "call-1",
              toolName: "notes_edit",
            };
            return {
              text: "",
              steps: [
                {
                  toolCalls: [{ ...call, input: {} }],
                  toolResults: [
                    {
                      ...call,
                      output: {
                        needsConfirmation: true,
                        toolName: "notes_edit",
                        summary: `Write that they ${SECRET}?`,
                        args: {},
                      },
                    },
                  ],
                },
              ],
              usage,
            };
          },
        }),
      },
    );
  });

  const ask = (
    context: ChatContext,
    message = "And now?",
  ): ReturnType<AgentService["chat"]> => service.chat(message, "room", context);
  const tagsOf = (message: Message | undefined): unknown =>
    JSON.parse(String(message?.metadata))["groupRecordsOf"];

  async function readAloneByAlice(): Promise<void> {
    next = "read";
    await ask(speaker("alice"), "What will the board do?");
  }

  it("marks the answer as the group's, and nothing else", async () => {
    await ask(speaker("alice"));
    await readAloneByAlice();
    expect(history.map(tagsOf)).toEqual([
      undefined,
      undefined,
      undefined,
      ["grp_board"],
    ]);
  });

  it("goes on with it for a member alone, and passes the mark on", async () => {
    await readAloneByAlice();
    await ask(speaker("alice"));
    expect(given.at(-1)).toContain(SECRET);
    expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
  });

  it("forgets it, with its question, once the asker leaves the group", async () => {
    await readAloneByAlice();
    members["alice"] = ["grp_choir"];
    await ask(speaker("alice"));
    expect(given.at(-1)).not.toContain(SECRET);
    expect(given.at(-1)).not.toContain("What will the board do?");
    expect(tagsOf(history.at(-1))).toBeUndefined();
  });

  it("forgets it in a chat its owner has shared since", async () => {
    await readAloneByAlice();
    for (const who of ["alice", "bob"]) {
      await ask(speaker(who, { audience: { ...team, sharedChat: true } }));
      expect(given.at(-1)).not.toContain(SECRET);
      expect(given.at(-1)).not.toContain("What will the board do?");
    }
  });

  it("forgets it in a private room that has gained people since", async () => {
    await readAloneByAlice();
    for (const audience of [team, { ...team, groupId: "grp_board" }])
      for (const who of ["alice", "bob"]) {
        await ask(speaker(who, { audience }));
        expect(given.at(-1)).not.toContain(SECRET);
        expect(given.at(-1)).not.toContain("What will the board do?");
      }
  });

  it("forgets it where who reads along is not known", async () => {
    await readAloneByAlice();
    await ask(speaker("alice", {}));
    expect(given.at(-1)).not.toContain(SECRET);
  });

  it("goes by the audience when a turn claims both", async () => {
    await readAloneByAlice();
    next = "read";
    await ask(speaker("alice", { onlyAskerReads: true, audience: team }));
    expect(given.at(-1)).not.toContain(SECRET);
    expect(tagsOf(history.at(-1))).toBeUndefined();
  });

  it("is a guest's too, whose account is Public, while they are in the group", async () => {
    members["gail"] = ["grp_board"];
    const guest = (more?: Partial<ChatContext>): ChatContext => ({
      ...speaker("gail", more),
      userPermissionLevel: "public",
    });
    next = "read";
    await ask(guest(), "What will the board do?");
    expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
    await ask(guest());
    expect(given.at(-1)).toContain(SECRET);
    // Where others may read, and once they have left, it is gone.
    await ask(guest({}));
    expect(given.at(-1)).not.toContain(SECRET);
    members["gail"] = [];
    await ask(guest());
    expect(given.at(-1)).not.toContain(SECRET);
    expect(given.at(-1)).not.toContain("What will the board do?");
  });

  it("gives an Admin what they may read by role, still marked", async () => {
    await readAloneByAlice();
    await ask(speaker("ada", { userPermissionLevel: "admin" }));
    expect(given.at(-1)).toContain(SECRET);
    expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
  });

  it("passes on that an earlier answer was made from another brain's copy", async () => {
    const copied = (): unknown[] =>
      history.map(
        ({ metadata }) => JSON.parse(String(metadata))["fromSharedCopy"],
      );
    await ask(speaker("alice"));
    expect(copied()).toEqual([undefined, undefined]);

    history.push({
      id: "copy",
      conversationId: "room",
      role: "assistant",
      content: "Their budget is 40.",
      timestamp: "2026-12-01T00:00:00.000Z",
      metadata: JSON.stringify({
        fromSharedCopy: ["third.example"],
        readSharedCopy: ["third.example"],
      }),
    });
    next = "propose";
    const { pendingConfirmations } = await ask(speaker("alice"), "Edit it");
    const id = pendingConfirmations?.[0]?.id;
    if (!id) throw new Error("Nothing awaits approval");
    await service.confirmPendingAction("room", false, id, speaker("alice"));

    // The question is the asker's own words; the request and its end are not.
    expect(copied().slice(3)).toEqual([
      undefined,
      ["third.example"],
      ["third.example"],
    ]);
  });

  const copyMarksOf = (message: Message | undefined): unknown => {
    const metadata = JSON.parse(String(message?.metadata));
    return [metadata["readSharedCopy"], metadata["fromSharedCopy"]];
  };

  it("leaves nothing of another brain's copy when the turn that read it fails", async () => {
    next = "fail";
    const failed = await ask(speaker("alice"));

    expect(failed.text).toBe(agentTurnFailedMessage);
    // Only the question is kept, so there is no answer to mark, and the next
    // turn is given nothing that came from the copy.
    expect(history.map(({ role }) => role)).toEqual(["user"]);
    await ask(speaker("alice"));
    expect(given.at(-1)).not.toContain(COPIED);
    expect(copyMarksOf(history.at(-1))).toEqual([undefined, undefined]);
  });

  it("marks what an approved action says when it read a copy and broke off", async () => {
    next = "propose";
    const { pendingConfirmations } = await ask(speaker("alice"), "Edit it");
    const id = pendingConfirmations?.[0]?.id;
    if (!id) throw new Error("Nothing awaits approval");
    editFails = true;

    const failed = await service.confirmPendingAction(
      "room",
      true,
      id,
      speaker("alice"),
    );

    expect(failed.text).toContain(approvedActionFailedMessage);
    expect(failed.failureCause).toContain(COPIED);
    expect(history.at(-1)?.content).toBe(failed.text);
    expect(JSON.stringify(history)).not.toContain(COPIED);
    expect(copyMarksOf(history.at(-1))).toEqual([
      ["third.example"],
      ["third.example"],
    ]);
  });

  it("no longer passes it on once the answer itself is out of the history", async () => {
    history.push({
      id: "copy",
      conversationId: "room",
      role: "assistant",
      content: "Their budget is 40.",
      timestamp: "2026-12-01T00:00:00.000Z",
      metadata: JSON.stringify({
        fromSharedCopy: ["third.example"],
        readSharedCopy: ["third.example"],
      }),
    });
    // Two messages a turn, and a turn is given the last fifty.
    await Array.from({ length: 30 }).reduce<Promise<void>>(async (before) => {
      await before;
      await ask(speaker("alice"));
    }, Promise.resolve());

    const marked = history.flatMap(({ metadata }, index) =>
      JSON.parse(String(metadata))["fromSharedCopy"] ? [index] : [],
    );
    // Its own place, then every answer given while it was in the history.
    expect(marked).toEqual([
      0,
      ...Array.from({ length: 25 }, (_, turn) => 2 * turn + 2),
    ]);
  });

  describe("an approval", () => {
    async function request(context = speaker("alice")): Promise<string> {
      next = "propose";
      const asked = await ask(context, "Edit it");
      const [pending] = asked.pendingConfirmations ?? [];
      if (!pending) throw new Error("Nothing awaits approval");
      return pending.id;
    }

    it("reaches the record again, and its request and receipt are the group's", async () => {
      const id = await request();
      expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
      await service.confirmPendingAction("room", true, id, speaker("alice"));
      expect(ran[0]).toMatchObject({
        onlyAskerReads: true,
        readers: { kind: "asker" },
      });
      expect(ran[0]?.noteGroupRecords).toBeDefined();
      expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
    });

    it("marks what it says when it is cancelled", async () => {
      const id = await request();
      await service.confirmPendingAction("room", false, id, speaker("alice"));
      expect(JSON.stringify(history.at(-1)?.metadata)).toContain(SECRET);
      expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
    });

    it("lapses once others may read along, without repeating it", async () => {
      for (const place of [{ audience: team }, {}]) {
        const id = await request();
        const late = await service.confirmPendingAction(
          "room",
          true,
          id,
          speaker("alice", place),
        );
        expect(late.approvalState).toBe("expired");
        expect(JSON.stringify(late)).not.toContain(SECRET);
        expect(tagsOf(history.at(-1))).toEqual(["grp_board"]);
      }
      expect(ran).toEqual([]);
    });

    it("says who reads along where it is confirmed", async () => {
      const context = speaker("alice", { audience: team });
      const id = await request(context);
      await service.confirmPendingAction("room", true, id, context);
      expect(ran[0]?.readers).toEqual({
        kind: "place",
        permissionLevel: team.permissionLevel,
      });
    });

    it("reaches no group's record when it was asked where others may read", async () => {
      const id = await request(speaker("alice", {}));
      await service.confirmPendingAction("room", true, id, speaker("alice"));
      expect(ran).toHaveLength(1);
      expect(ran[0]).not.toHaveProperty("onlyAskerReads");
      expect(ran[0]).not.toHaveProperty("readers");
      expect(ran[0]).not.toHaveProperty("noteGroupRecords");
    });
  });
});

describe("a tool's context", () => {
  async function seenWith(
    groupReads: Set<string> | undefined,
    place: Partial<ToolContextInfo> = {},
  ): Promise<ToolContext | undefined> {
    let seen: ToolContext | undefined;
    const sdk = convertToSDKTools(
      [
        {
          name: "look",
          description: "look",
          inputSchema: {},
          visibility: "public",
          sideEffects: "none",
          handler: async (_input, context): Promise<ToolResponse> => {
            seen = context;
            context.noteGroupRecords?.(["grp_board"]);
            return { success: true, data: {} };
          },
        },
      ],
      {
        conversationId: "room",
        interfaceType: "matrix",
        actor: { kind: "user", userId: "alice" },
        userPermissionLevel: "trusted",
        groupReads,
        ...place,
      },
      { emit: () => undefined },
    )["look"];
    if (!sdk?.execute) throw new Error("No tool");
    await sdk.execute({}, { toolCallId: "1", messages: [], context: {} });
    return seen;
  }

  it("says the asker reads alone only when the turn does", async () => {
    const reads = new Set<string>();
    expect(await seenWith(reads)).toMatchObject({ onlyAskerReads: true });
    expect([...reads]).toEqual(["grp_board"]);
    const unknown = await seenWith(undefined);
    expect(unknown).not.toHaveProperty("onlyAskerReads");
    expect(unknown).not.toHaveProperty("noteGroupRecords");
  });

  it("says who reads the answer, for the jobs it starts", async () => {
    expect((await seenWith(new Set()))?.readers).toEqual({ kind: "asker" });
    expect(await seenWith(undefined)).not.toHaveProperty("readers");
    const shared = await seenWith(undefined, {
      actorPermissionLevel: "admin",
      readerGroupId: "grp_board",
    });
    expect(shared?.readers).toEqual({
      kind: "place",
      permissionLevel: "trusted",
      groupId: "grp_board",
    });
  });
});
