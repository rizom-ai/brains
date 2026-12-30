import { expectToolError } from "@brains/mcp-service/test";
import { describe, expect, it } from "bun:test";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import type { Message } from "@brains/conversation-service";
import type { ToolContext, ToolResponse } from "@brains/mcp-service";
import { createEntityCreateTool } from "../../src/system/entity-create-tool";
import { createEntityDeleteTool } from "../../src/system/entity-delete-tool";
import { createEntityReadTools } from "../../src/system/entity-read-tools";
import { createCapacityTools } from "../../src/system/capacity-tools";
import { createEntityUpdateTool } from "../../src/system/entity-update-tool";
import { createJobTools } from "../../src/system/job-tools";
import { createStatusTools } from "../../src/system/status-tools";
import { createWorkspaceAgentTools } from "../../src/system/workspace-tools";
import { createMockSystemServices } from "./mock-services";

const now = "2026-06-24T00:00:00.000Z";
const toolContext: ToolContext = {
  interfaceType: "web-chat",
  actor: { kind: "agent", agentId: "brain-agent" },
  conversationId: "conversation-1",
  userPermissionLevel: "admin",
};

function message(
  id: string,
  role: "user" | "assistant",
  content: string,
  metadata: unknown = null,
  conversationId = "conversation-1",
): Message {
  return {
    id,
    conversationId,
    role,
    content,
    metadata:
      metadata === null
        ? null
        : typeof metadata === "string"
          ? metadata
          : JSON.stringify(metadata),
    timestamp: now,
  };
}

function servicesWithMessages(
  messages: Message[],
): ReturnType<typeof createMockSystemServices> {
  const services = createMockSystemServices({
    conversationService: {
      getMessages: async (conversationId: string) =>
        messages.filter((item) => item.conversationId === conversationId),
    },
  });
  services.addEntities([
    {
      id: "existing-note",
      entityType: "note",
      content: "Existing note",
      contentHash: "",
      metadata: { title: "Existing note" },
      created: now,
      updated: now,
    },
  ]);
  return services;
}

function expectConfirmation(
  response: ToolResponse,
): Extract<ToolResponse, { needsConfirmation: true }> {
  if (!("needsConfirmation" in response)) {
    throw new Error(`Expected confirmation, got ${JSON.stringify(response)}`);
  }
  return response;
}

describe("system tool side-effect metadata", () => {
  it("marks entity read tools as side-effect free", () => {
    const tools = createEntityReadTools(createMockSystemServices());

    expect(
      Object.fromEntries(tools.map((tool) => [tool.name, tool.sideEffects])),
    ).toMatchObject({
      system_get: "none",
      system_list: "none",
      system_search: "none",
    });
  });

  it("marks the reads of what the brain does in the background", () => {
    const services = createMockSystemServices();
    const tools = [
      ...createEntityReadTools(services),
      ...createJobTools(services),
      ...createStatusTools(services),
      ...createCapacityTools(services),
      ...createWorkspaceAgentTools(services.studioWorkspaces),
    ];

    expect(
      tools
        .filter(({ changesByItself }) => changesByItself)
        .map(({ name }) => name),
    ).toEqual([
      "system_job_status",
      "system_status",
      "system_capacity",
      "workspace_read",
    ]);
  });

  it("marks entity mutation tools as writes", () => {
    const services = createMockSystemServices();
    const tools = [
      createEntityCreateTool(services),
      createEntityUpdateTool(services),
      createEntityDeleteTool(services),
    ];

    expect(
      Object.fromEntries(tools.map((tool) => [tool.name, tool.sideEffects])),
    ).toMatchObject({
      system_create: "writes",
      system_update: "writes",
      system_delete: "writes",
    });
  });
});

describe("system_create conversation-message sources", () => {
  it("defaults to the latest savable assistant message and skips internal/non-savable turns", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "Stored assistant answer."),
      message("approval", "assistant", "Confirmation required.", {
        cards: [{ kind: "tool-approval" }],
      }),
      message("upload-intent", "assistant", "I got `brief.pdf`.", {
        cards: [{ kind: "actions", id: "actions:upload-intent" }],
      }),
      message("entity-memory", "assistant", "Updated the note.", {
        entityMemoryRefs: [{ entityId: "note-1" }],
      }),
      message("user-1", "user", "save that"),
    ]);
    const tool = createEntityCreateTool(services);

    const initial = await tool.handler(
      {
        entityType: "note",
        title: "Saved answer",
        source: { kind: "prior-response" },
      },
      toolContext,
    );

    const confirmation = expectConfirmation(initial);
    expect(confirmation.preview).toContain(
      "Content preview: Stored assistant answer.",
    );
    expect(confirmation.args).toMatchObject({
      entityType: "note",
      title: "Saved answer",
      source: { kind: "prior-response", messageId: "assistant-1" },
      confirmed: true,
    });
    expect(confirmation.args).not.toHaveProperty("from");
    expect(confirmation.args).not.toHaveProperty("content");

    const confirmed = await tool.handler(confirmation.args, toolContext);
    expect(confirmed).toMatchObject({ success: true });
    // The answer is saved as written, under the title the user approved.
    expect(
      parseMarkdown(services.getEntities().get("saved-answer")?.content ?? ""),
    ).toEqual({
      frontmatter: { title: "Saved answer" },
      content: "Stored assistant answer.",
    });
  });

  it("saves no answer from when the conversation was held to a higher level", async () => {
    const services = servicesWithMessages([
      message("open", "assistant", "What everyone may know.", {
        userPermissionLevel: "public",
      }),
      message("team", "assistant", "What only the team may know.", {
        userPermissionLevel: "trusted",
      }),
    ]);
    const tool = createEntityCreateTool(services);
    const inPublic: ToolContext = {
      ...toolContext,
      userPermissionLevel: "public",
      actorPermissionLevel: "admin",
    };
    const save = {
      entityType: "note",
      title: "Saved answer",
      source: { kind: "prior-response" },
    };

    const latest = await tool.handler(save, inPublic);
    expect(expectConfirmation(latest).preview).toContain(
      "What everyone may know.",
    );
    const named = await tool.handler(
      { ...save, source: { kind: "prior-response", messageId: "team" } },
      inPublic,
    );
    expect(JSON.stringify(named)).not.toContain("only the team");
    expect(named).toMatchObject({ success: false });
  });

  it("saves no answer from when the conversation was a group's", async () => {
    const tool = createEntityCreateTool(
      servicesWithMessages([
        message("board", "assistant", "What only the board may know.", {
          userPermissionLevel: "trusted",
          groupId: "grp_board",
        }),
      ]),
    );
    const save = {
      entityType: "note",
      title: "Saved answer",
      source: { kind: "prior-response" },
    };
    const team: ToolContext = {
      ...toolContext,
      userPermissionLevel: "trusted",
      actorPermissionLevel: "admin",
    };
    expect(await tool.handler(save, team)).toMatchObject({ success: false });
    const asBoard = await tool.handler(save, {
      ...team,
      readerGroupId: "grp_board",
    });
    expect(expectConfirmation(asBoard).preview).toContain("only the board");
  });

  it("never saves an answer made from a group's own records", async () => {
    const services = servicesWithMessages([
      message("q1", "user", "What will the board cut?", {
        userPermissionLevel: "trusted",
      }),
      message("a1", "assistant", "The board will cut the choir.", {
        userPermissionLevel: "trusted",
        groupRecordsOf: ["grp_board"],
      }),
    ]);
    let groups = ["grp_board"];
    services.memberGroupIds = async (): Promise<string[]> => groups;
    const tool = createEntityCreateTool(services);
    const save = (
      source: Record<string, unknown>,
      context: Partial<ToolContext>,
    ): Promise<ToolResponse> =>
      tool.handler(
        { entityType: "note", title: "Saved answer", source },
        { ...toolContext, userPermissionLevel: "trusted", ...context },
      );
    const answer = { kind: "prior-response" };
    const question = { kind: "user-message", messageId: "q1" };
    const alone = { onlyAskerReads: true } as const;

    for (const context of [
      alone,
      { userPermissionLevel: "admin" },
    ] satisfies Partial<ToolContext>[])
      expect(await save(answer, context)).toMatchObject({
        success: false,
        error: expect.stringContaining("Write it for the group in Studio"),
      });
    // What they asked is their own to save, while they are in the group.
    expect(expectConfirmation(await save(question, alone)).preview).toContain(
      "What will the board cut?",
    );

    // Where others may read along, or once they left, neither is there.
    const elsewhere = [answer, question].map((source) => save(source, {}));
    groups = [];
    const left = [answer, question].map((source) => save(source, alone));
    for (const refused of await Promise.all([...elsewhere, ...left]))
      expect(refused).toMatchObject({
        success: false,
        error: expect.stringContaining("not accessible"),
      });
  });

  it("saves an earlier answer named by its opening words", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "The ferry leaves\nat 19:15."),
      message("assistant-2", "assistant", "The canoe course is on Friday."),
    ]);
    const tool = createEntityCreateTool(services);
    const save = (startsWith: string): Promise<ToolResponse> =>
      tool.handler(
        {
          entityType: "note",
          title: "Ferry",
          source: { kind: "prior-response", startsWith },
        },
        toolContext,
      );

    const asked = await save("The ferry leaves at");
    expect(expectConfirmation(asked).args).toMatchObject({
      source: { kind: "prior-response", messageId: "assistant-1" },
    });
    // Never the latest instead of the one it meant.
    expect(await save("The bus leaves")).toMatchObject({ success: false });
  });

  it("resolves an explicit message id from the current conversation", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "First answer."),
      message("assistant-2", "assistant", "Second answer."),
    ]);
    const tool = createEntityCreateTool(services);

    const initial = await tool.handler(
      {
        entityType: "note",
        title: "First answer note",
        source: { kind: "prior-response", messageId: "assistant-1" },
      },
      toolContext,
    );

    expect(expectConfirmation(initial).args).toMatchObject({
      source: { kind: "prior-response", messageId: "assistant-1" },
    });
  });

  it("rejects unknown or foreign conversation message ids", async () => {
    const services = servicesWithMessages([
      message(
        "foreign-message",
        "assistant",
        "Wrong conversation.",
        null,
        "conversation-2",
      ),
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Nope",
        source: { kind: "prior-response", messageId: "foreign-message" },
      },
      toolContext,
    );

    expect(response).toEqual({
      success: false,
      error:
        "Conversation message is not accessible in this conversation or does not exist.",
    });
  });

  it("rejects placeholder prior-response message ids instead of normalizing them", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "Stored summary to save."),
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Saved summary",
        source: { kind: "prior-response", messageId: ":latest" },
      },
      toolContext,
    );

    expect(response).toEqual({
      success: false,
      error:
        "Conversation message is not accessible in this conversation or does not exist.",
    });
  });

  it("rejects canonical source combined with any flat source field", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "Stored summary to save."),
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Ambiguous source",
        source: { kind: "prior-response" },
        content: "Model supplied paraphrase.",
      },
      toolContext,
    );

    expect(response).toMatchObject({ success: false });
    expect(expectToolError(response).error).toContain("Unrecognized key");
  });

  it("resolves canonical prior-response source refs", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "Stored preferred source answer."),
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Preferred prior response",
        source: { kind: "prior-response" },
      },
      toolContext,
    );

    const confirmation = expectConfirmation(response);
    expect(confirmation.args).toMatchObject({
      entityType: "note",
      title: "Preferred prior response",
      source: { kind: "prior-response", messageId: "assistant-1" },
      confirmed: true,
    });
    expect(confirmation.args).not.toHaveProperty("from");
    expect(confirmation.args).not.toHaveProperty("content");
  });

  it("rejects canonical source combined with transitional flat source fields", async () => {
    const services = servicesWithMessages([
      message("assistant-1", "assistant", "Stored answer."),
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Ambiguous source",
        source: { kind: "prior-response" },
        content: "Conflicting content.",
      },
      toolContext,
    );

    expect(response).toMatchObject({ success: false });
    expect(expectToolError(response).error).toContain("Unrecognized key");
  });

  it("does not inspect conversation messages for direct content creates", async () => {
    let getMessagesCalls = 0;
    const services = createMockSystemServices({
      conversationService: {
        getMessages: async () => {
          getMessagesCalls += 1;
          return [];
        },
      },
    });
    services.addEntities([
      {
        id: "existing-note",
        entityType: "note",
        content: "Existing note",
        contentHash: "",
        metadata: { title: "Existing note" },
        created: now,
        updated: now,
      },
    ]);
    const tool = createEntityCreateTool(services);

    const response = await tool.handler(
      {
        entityType: "note",
        title: "Direct note",
        source: { kind: "text", content: "Direct current-user text." },
      },
      toolContext,
    );

    expect(response).toMatchObject({ needsConfirmation: true });
    expect(getMessagesCalls).toBe(0);
  });

  it("freezes stored message content for confirmation", async () => {
    const messages = [
      message("assistant-1", "assistant", "Original stored answer."),
    ];
    const services = servicesWithMessages(messages);
    const tool = createEntityCreateTool(services);

    const initial = await tool.handler(
      {
        entityType: "note",
        title: "Frozen answer",
        source: { kind: "prior-response" },
      },
      toolContext,
    );
    const confirmation = expectConfirmation(initial);
    expect(confirmation.args).toMatchObject({
      source: { kind: "prior-response", messageId: "assistant-1" },
    });
    expect(confirmation.args).not.toHaveProperty("from");
    expect(confirmation.args).not.toHaveProperty("content");

    messages.push(
      message("assistant-2", "assistant", "Newer drifting answer."),
    );
    const confirmed = await tool.handler(confirmation.args, toolContext);

    expect(confirmed).toMatchObject({ success: true });
    expect(
      parseMarkdown(services.getEntities().get("frozen-answer")?.content ?? "")
        .content,
    ).toBe("Original stored answer.");
  });
});
