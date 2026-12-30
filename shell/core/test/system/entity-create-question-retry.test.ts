import { z } from "@brains/utils/zod";
import { describe, expect, test } from "bun:test";
import {
  expectConfirmationArgs,
  expectToolError,
} from "@brains/mcp-service/test";
import type { ToolContext } from "@brains/mcp-service";
import type { Message } from "@brains/conversation-service";
import type {
  CreateCheck,
  CreateCheckResult,
  CreateInput,
  CreateInterceptionResult,
  CreateQuestion,
} from "@brains/entity-service";
import { createEntityCreateTool } from "../../src/system/entity-create-tool";
import { createMockSystemServices } from "./mock-services";
import { PendingCreateTexts } from "../../src/system/pending-create-text";

const context: ToolContext = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "owner" },
  conversationId: "conversation-owned",
  userPermissionLevel: "admin",
};

const prefix = "Save this as a project.\n\n";
const pasted =
  '# River Atlas\n\nWe mapped the river by canoe, one bend a week.\n\nThe town\'s map is "ours" now.';

/** Another project's text, less than half as long. */
const otherText = "Lamps along the quay, by night.";
const otherDocument = `---\ntitle: Harbor Lights\nstatus: draft\n---\n\n${otherText}\n`;

function message(content: string, id: string): Message {
  return {
    id,
    conversationId: "conversation-owned",
    role: "user",
    content,
    timestamp: new Date(0).toISOString(),
    metadata: null,
  };
}

interface Fixture {
  messages: Message[];
  saved: CreateInput[];
  checked: CreateInput[];
  tool: ReturnType<typeof createEntityCreateTool>;
}

/**
 * A project type that, before its save is confirmed, asks for the year the
 * way the portfolio plugin does and fills in the title and a description;
 * its interceptor records what it is finally given to save.
 */
function fixture(
  asks: CreateQuestion = "fields",
  check?: CreateCheck,
): Fixture {
  const messages = [message(`${prefix}${pasted}`, "pasted")];
  const saved: CreateInput[] = [];
  const checked: CreateInput[] = [];
  const services = createMockSystemServices({
    conversationService: {
      getMessages: async (id) =>
        messages.filter((entry) => entry.conversationId === id),
    },
  });
  // The fields a project's frontmatter declares, as the portfolio's does.
  services.registerEntityTypes(["project", "note"], {
    project: z.object({
      title: z.string(),
      status: z.enum(["draft", "published"]),
      publishedAt: z.string().optional(),
      description: z.string().optional(),
      year: z.number().int().optional(),
      coverImageId: z.string().optional(),
      ogImageId: z.string().optional(),
      url: z.string().optional(),
    }),
  });
  services.entityRegistry.registerCreateCheck(
    "project",
    check ??
      (async (input: CreateInput): Promise<CreateCheckResult> => {
        checked.push(input);
        if (input.fields?.["year"] === undefined) {
          return {
            kind: "question",
            asks,
            question: "Which year did this project begin?",
            answerWith: "Pass the answer as fields { year }.",
          };
        }
        return {
          kind: "ready",
          title: input.title ?? "River Atlas",
          fields: { description: "A town map made by canoe." },
        };
      }),
  );
  services.entityRegistry.registerCreateInterceptor(
    "project",
    async (input: CreateInput): Promise<CreateInterceptionResult> => {
      saved.push(input);
      return {
        kind: "handled",
        result: {
          success: true,
          data: { entityId: "river-atlas", status: "created" },
        },
      };
    },
  );
  return {
    messages,
    saved,
    checked,
    tool: createEntityCreateTool(services),
  };
}

async function confirm(
  tool: ReturnType<typeof createEntityCreateTool>,
  input: Record<string, unknown>,
): Promise<unknown> {
  const args = expectConfirmationArgs(await tool.handler(input, context));
  return tool.handler(args, context);
}

/** The first save: asked about before any approval is requested. */
async function askedOnce(setup: Fixture): Promise<string> {
  const result = await setup.tool.handler(
    {
      entityType: "project",
      source: { kind: "user-message", startAfter: prefix },
    },
    context,
  );
  setup.messages.push(message("It began in 2019.", "answer"));
  return expectToolError(result).error;
}

function savedContent(setup: Fixture): Array<string | undefined> {
  return setup.saved.map((input) => input.content);
}

describe("a pasted page's section", () => {
  const agent = { ...context, toolCallId: "create" };
  const title = "River Atlas";
  const save = "Save this page.\n\n";
  const source = { kind: "user-message", startAfter: save };
  function page(
    instruction = save,
    suffix = "",
    onlySection?: string,
  ): Pick<Fixture, "messages" | "tool" | "saved"> {
    const saved: CreateInput[] = [];
    const messages = [message(`${instruction}${pasted}${suffix}`, "page")];
    const services = createMockSystemServices({
      conversationService: { getMessages: async () => messages },
    });
    services.registerEntityTypes(["doc"], {
      doc: z.object({
        title: z.string(),
        section: z.string(),
        order: z.number(),
      }),
    });
    services.entityRegistry.registerCreateCheck(
      "doc",
      async (input): Promise<CreateCheckResult> =>
        input.fields?.["section"] === undefined && !onlySection
          ? {
              kind: "question",
              asks: "fields",
              question: "Which section?",
              answerWith: "Pass the section.",
            }
          : {
              kind: "ready",
              title,
              fields: { section: input.fields?.["section"] ?? onlySection },
            },
    );
    services.entityRegistry.registerCreateInterceptor(
      "doc",
      async (input): Promise<CreateInterceptionResult> => {
        saved.push(input);
        return {
          kind: "handled",
          result: {
            success: true,
            data: { entityId: "river-atlas", status: "created" },
          },
        };
      },
    );
    return { messages, saved, tool: createEntityCreateTool(services) };
  }

  test.each(["", "  ", title, "Maps", "canoe", "pag"])(
    "asks rather than proposing an unstated section %j, then accepts an answer",
    async (section) => {
      const { messages, tool } = page();
      const input = { entityType: "doc", title, fields: { section }, source };
      const result = await tool.handler(input, agent);
      expect(expectToolError(result).error).toContain("Which section?");
      messages.push(message("River Atlas", "answer"));
      const reply = await tool.handler(
        {
          ...input,
          fields: { section: title },
          source: { ...source, messageId: "page" },
        },
        agent,
      );
      expect(expectConfirmationArgs(reply)).toMatchObject({
        fields: { section: title },
        source: { messageId: "page" },
      });
    },
  );

  test("allows a section named before or after the pasted page, even if it repeats the heading", async () => {
    for (const [before, after] of [
      [`Save in ${title}.\n\n`, ""],
      [save, `\n\nFile under ${title}.`],
    ] as const) {
      const { tool } = page(before, after);
      const result = await tool.handler(
        {
          entityType: "doc",
          title,
          fields: { section: title },
          source: {
            ...source,
            startAfter: before,
            ...(after && { endBefore: after }),
          },
        },
        agent,
      );
      expect(expectConfirmationArgs(result)).toMatchObject({
        fields: { section: title },
      });
    }
  });

  test("a section is not a prefix ending before a combining mark", async () => {
    const instruction = "कला\n\n";
    const { tool } = page(instruction);
    const result = await tool.handler(
      {
        entityType: "doc",
        title,
        fields: { section: "कल" },
        source: { ...source, startAfter: instruction },
      },
      agent,
    );
    expect(expectToolError(result).error).toContain("Which section?");
  });

  test("an implicit retry keeps the original text through approval", async () => {
    const { messages, tool, saved } = page();
    const input = {
      entityType: "doc",
      title,
      fields: { section: "Maps" },
      source,
    };
    expect(expectToolError(await tool.handler(input, agent)).error).toContain(
      "Which section?",
    );
    messages.push(message("Navigation", "answer"));
    const reply = await tool.handler(
      {
        ...input,
        source: { kind: "user-message" },
        fields: { section: "Navigation" },
      },
      agent,
    );
    const args = expectConfirmationArgs(reply);
    expect(args).toMatchObject({
      fields: { section: "Navigation" },
      source: { messageId: "page" },
    });
    await tool.handler(args, context);
    expect(saved).toMatchObject([
      { content: pasted, fields: { section: "Navigation" } },
    ]);
  });

  test("the only section, not a guess, goes into the approval and the save", async () => {
    const { tool, saved } = page(save, "", "Guide");
    const reply = await tool.handler(
      { entityType: "doc", title, fields: { section: "Maps" }, source },
      agent,
    );
    const args = expectConfirmationArgs(reply);
    expect(args).toMatchObject({ fields: { section: "Guide" } });
    await tool.handler(args, context);
    expect(saved).toMatchObject([
      { content: pasted, fields: { section: "Guide" } },
    ]);
  });

  test("a direct client can set its own section", async () => {
    const { tool } = page();
    const result = await tool.handler(
      { entityType: "doc", title, fields: { section: "Maps" }, source },
      context,
    );
    expect(expectConfirmationArgs(result)).toMatchObject({
      fields: { section: "Maps" },
    });
  });
});

describe("system_create when the type needs an answer first", () => {
  test("asks before requesting approval, and saves nothing", async () => {
    const setup = fixture();
    const result = await setup.tool.handler(
      {
        entityType: "project",
        source: { kind: "user-message", startAfter: prefix },
      },
      context,
    );

    expect(result).not.toHaveProperty("needsConfirmation");
    const { error } = expectToolError(result);
    expect(error).toContain('"Which year did this project begin?"');
    expect(error).toContain("no approval was requested");
    expect(error).toContain("Pass the answer as fields { year }.");
    expect(savedContent(setup)).toEqual([]);
  });

  test("tells the model the source to save again with", async () => {
    const setup = fixture();
    const error = await askedOnce(setup);
    expect(error).toContain('"messageId":"pasted"');
  });

  test("requests one approval after the answer, previewing what the type filled in", async () => {
    const setup = fixture();
    await askedOnce(setup);

    const pending = await setup.tool.handler(
      {
        entityType: "project",
        source: { kind: "user-message" },
        fields: { year: 2019 },
      },
      context,
    );
    expect(pending).toMatchObject({
      needsConfirmation: true,
      summary: 'Create "River Atlas"?',
    });
    expect(pending).toHaveProperty(
      "preview",
      expect.stringContaining("year: 2019"),
    );
    expect(pending).toHaveProperty(
      "preview",
      expect.stringContaining("description: A town map made by canoe."),
    );

    const saved = await setup.tool.handler(
      expectConfirmationArgs(pending),
      context,
    );
    expect(saved).toMatchObject({ success: true });
    expect(setup.saved).toHaveLength(1);
    expect(setup.saved[0]).toMatchObject({
      title: "River Atlas",
      content: pasted,
      fields: { year: 2019, description: "A town map made by canoe." },
    });
  });

  test("does not check the approved save again", async () => {
    const setup = fixture();
    await askedOnce(setup);
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message" },
      fields: { year: 2019 },
    });
    expect(setup.checked).toHaveLength(2);
  });

  test("keeps the fields the user stated over the ones the type fills in", async () => {
    const setup = fixture();
    await askedOnce(setup);
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message" },
      fields: { year: 2019, description: "Mine." },
    });
    expect(setup.saved[0]?.fields).toEqual({
      year: 2019,
      description: "Mine.",
    });
  });

  test("refuses before approval when the type finds the text unusable", async () => {
    const setup = fixture("fields", async () => ({
      kind: "error",
      error: "Invalid project fields (year: Expected a number).",
    }));
    const result = await setup.tool.handler(
      {
        entityType: "project",
        source: { kind: "user-message", startAfter: prefix },
      },
      context,
    );
    expect(expectToolError(result).error).toBe(
      "Invalid project fields (year: Expected a number).",
    );
  });

  test("saves the original bytes when the model resends the text itself", async () => {
    const setup = fixture();
    await askedOnce(setup);

    const retyped = pasted.replace('"ours"', "“ours”").trimEnd() + "\n";
    const pending = await setup.tool.handler(
      {
        entityType: "project",
        title: "River Atlas",
        source: { kind: "text", content: retyped },
        fields: { year: 2019 },
      },
      context,
    );
    expect(expectConfirmationArgs(pending)).toMatchObject({
      source: { kind: "user-message", messageId: "pasted" },
      fields: { year: 2019 },
    });
    await setup.tool.handler(expectConfirmationArgs(pending), context);
    expect(savedContent(setup)).toEqual([pasted]);
  });

  test("saves the original text when the model points at the latest message, the user's answer", async () => {
    const setup = fixture();
    await askedOnce(setup);

    await confirm(setup.tool, {
      entityType: "project",
      title: "River Atlas",
      source: { kind: "user-message" },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([pasted]);
  });

  test("saves the original text when the model's boundaries only fit the original message", async () => {
    const setup = fixture();
    await askedOnce(setup);

    await confirm(setup.tool, {
      entityType: "project",
      title: "River Atlas",
      source: { kind: "user-message", startAfter: prefix },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([pasted]);
  });

  test("a new question cannot replace the text of an earlier approval", async () => {
    const setup = fixture();
    const approved = expectConfirmationArgs(
      await setup.tool.handler(
        {
          entityType: "project",
          title: "Town map",
          source: { kind: "text", content: "The text shown for approval." },
          fields: { year: 2018 },
        },
        context,
      ),
    );
    await askedOnce(setup);
    await setup.tool.handler(approved, context);
    expect(savedContent(setup)).toEqual(["The text shown for approval."]);
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message" },
      fields: { year: 2019 },
    });
    expect(setup.saved[1]?.content).toBe(pasted);
  });

  test("a retry belongs to the original actor and audience, not just the conversation", async () => {
    const setup = fixture();
    await askedOnce(setup);
    for (const caller of [
      { ...context, actor: { kind: "user" as const, userId: "another" } },
      { ...context, userPermissionLevel: "trusted" as const },
      { ...context, readerGroupId: "new-group" },
      { ...context, interfaceType: "matrix" },
    ]) {
      const own = await setup.tool.handler(
        {
          entityType: "project",
          title: "Separate work",
          source: { kind: "text", content: "Another project." },
          fields: { year: 2020 },
        },
        caller,
      );
      expect(expectConfirmationArgs(own)).toMatchObject({
        source: { kind: "text", content: "Another project." },
      });
      await setup.tool.handler(expectConfirmationArgs(own), caller);
    }
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message" },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([
      ...Array<string>(4).fill("Another project."),
      pasted,
    ]);
  });

  test("keeps the title separated from the pasted body across a field question", async () => {
    const setup = fixture();
    const startAfter = `${prefix}# River Atlas\n\n`;
    const first = await setup.tool.handler(
      {
        entityType: "project",
        title: "Canoe survey",
        source: { kind: "user-message", startAfter },
      },
      context,
    );
    expect(expectToolError(first).error).toContain("Which year");
    setup.messages.push(message("2019", "answer"));
    for (const source of [
      { kind: "user-message" },
      { kind: "user-message", messageId: "pasted", startAfter },
    ]) {
      const retry = await setup.tool.handler(
        { entityType: "project", source, fields: { year: 2019 } },
        context,
      );
      expect(expectConfirmationArgs(retry)).toMatchObject({
        title: "Canoe survey",
      });
    }
    await confirm(setup.tool, {
      entityType: "project",
      title: "My new title",
      source: { kind: "user-message" },
      fields: { year: 2019 },
    });
    expect(setup.saved[0]?.title).toBe("My new title");
  });

  test("keeps a resend that only adds slide separators after a slide-break question", async () => {
    const setup = fixture("slide-breaks");
    await askedOnce(setup);

    const withSlides = pasted.replace(
      "\n\nThe town's",
      "\n\n---\n\nThe town's",
    );
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "text", content: withSlides },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([withSlides]);
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "text", content: "The next project." },
      fields: { year: 2020 },
    });
    expect(setup.saved[1]?.content).toBe("The next project.");
  });

  test("saves new text the user pastes in reply as pasted", async () => {
    const setup = fixture();
    await askedOnce(setup);
    const replacement =
      "# River Atlas, second edition\n\nWe mapped the river again in 2021, this time with the whole town and three schools.";
    setup.messages.push(message(replacement, "replacement"));

    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message" },
      fields: { year: 2021 },
    });
    expect(savedContent(setup)).toEqual([replacement]);
  });

  test.each([
    ["text", { kind: "text", content: otherText }],
    ["document", { kind: "document", document: otherDocument }],
  ])(
    "saves another text the model passes as %s, not the one it asked about",
    async (_kind, source) => {
      const setup = fixture();
      await askedOnce(setup);

      const pending = await setup.tool.handler(
        {
          entityType: "project",
          title: "Harbor Lights",
          source,
          fields: { year: 2022 },
        },
        context,
      );
      const args = expectConfirmationArgs(pending);
      expect(args).toMatchObject({ title: "Harbor Lights", source });
      await setup.tool.handler(args, context);
      expect(setup.saved).toHaveLength(1);
      expect(setup.saved[0]?.content).not.toContain("canoe");
    },
  );

  test("saves a shorter text selected from the latest message, not the one it asked about", async () => {
    const setup = fixture();
    await askedOnce(setup);
    const instruction = "Leave that one. Save this project instead: ";
    setup.messages.push(message(`${instruction}${otherText}`, "other"));

    await confirm(setup.tool, {
      entityType: "project",
      title: "Harbor Lights",
      source: { kind: "user-message", startAfter: instruction },
      fields: { year: 2022 },
    });
    expect(savedContent(setup)).toEqual([otherText]);
  });

  test("does not take a long text for an answer, however long the one it asked about was", async () => {
    const setup = fixture();
    const long = `${pasted}\n\n${"The river moved again this spring. ".repeat(60)}`;
    setup.messages.splice(0, 1, message(`${prefix}${long}`, "pasted"));
    await askedOnce(setup);
    const other = `# Harbor Lights\n\n${"Every lamp on the quay was drawn by hand. ".repeat(15)}`;
    setup.messages.push(message(other, "other"));

    await confirm(setup.tool, {
      entityType: "project",
      title: "Harbor Lights",
      source: { kind: "user-message" },
      fields: { year: 2022 },
    });
    expect(savedContent(setup)).toEqual([other]);
  });

  test("says that boundaries fit no message rather than save the text it asked about", async () => {
    const setup = fixture();
    await askedOnce(setup);
    setup.messages.push(message(`Save this too:\n${otherText}`, "other"));

    const result = await setup.tool.handler(
      {
        entityType: "project",
        title: "Harbor Lights",
        source: { kind: "user-message", startAfter: "Save this as well:" },
        fields: { year: 2022 },
      },
      context,
    );
    expect(expectToolError(result).error).toContain("does not occur");
  });

  test.each([
    [
      "shortened",
      "# River Atlas\n\nWe mapped the river by canoe, one bend a week.",
    ],
    [
      "retyped with a few words changed",
      pasted.replace("one bend a week", "a bend each week"),
    ],
    [
      "retyped without its Markdown",
      "River Atlas. We mapped the river by canoe, one bend a week. The town’s map is “ours” now.",
    ],
  ])("saves the original for a copy that is %s", async (_how, copy) => {
    const setup = fixture();
    await askedOnce(setup);

    await confirm(setup.tool, {
      entityType: "project",
      title: "River Atlas",
      source: { kind: "text", content: copy },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([pasted]);
  });

  test("saves the original for a copy given as a whole document", async () => {
    const setup = fixture();
    await askedOnce(setup);

    await confirm(setup.tool, {
      entityType: "project",
      source: {
        kind: "document",
        document: `---\ntitle: River Atlas\nstatus: published\ndescription: Something the model wrote itself.\n---\n\n${pasted}`,
      },
      fields: { year: 2019 },
    });
    expect(savedContent(setup)).toEqual([pasted]);
  });

  test("leaves creates of other types alone", async () => {
    const setup = fixture();
    await askedOnce(setup);
    const pending = await setup.tool.handler(
      {
        entityType: "note",
        title: "Aside",
        source: { kind: "text", content: "A note of my own." },
      },
      context,
    );
    expect(expectConfirmationArgs(pending)).toMatchObject({
      source: { kind: "text", content: "A note of my own." },
    });
  });

  test("forgets the original once it is saved", async () => {
    const setup = fixture();
    await askedOnce(setup);
    await confirm(setup.tool, {
      entityType: "project",
      source: { kind: "user-message", messageId: "pasted", startAfter: prefix },
      fields: { year: 2019 },
    });
    const pending = await setup.tool.handler(
      {
        entityType: "project",
        title: "Another",
        source: { kind: "text", content: "# Another\n\nShort." },
        fields: { year: 2020 },
      },
      context,
    );
    expect(expectConfirmationArgs(pending)).toMatchObject({
      source: { kind: "text", content: "# Another\n\nShort." },
    });
  });
});

describe("PendingCreateTexts", () => {
  test("forgets a pinned text after half an hour", () => {
    let now = 0;
    const pending = new PendingCreateTexts(() => now);
    const source = { kind: "text" as const, content: pasted };
    const retyped = pasted.replace("town's", "town’s");
    pending.pin("conversation\u0000project", {
      source,
      content: pasted,
      question: "fields",
    });
    const retry = {
      source: { kind: "text" as const, content: retyped },
      content: retyped,
      resolvedMessageId: undefined,
    };
    expect(pending.resolve("conversation\u0000project", retry)).toEqual({
      kind: "pinned",
      source,
      content: pasted,
    });
    now = 31 * 60 * 1000;
    expect(pending.resolve("conversation\u0000project", retry)).toEqual({
      kind: "as-given",
    });
  });
});
