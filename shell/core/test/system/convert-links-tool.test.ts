import { beforeEach, describe, expect, it } from "bun:test";
import { baseEntitySchema, type BaseEntity } from "@brains/entity-service";
import type { Tool, ToolContext } from "@brains/mcp-service";
import { toolResponseSchema } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const as = (
  userPermissionLevel: ToolContext["userPermissionLevel"],
): ToolContext => ({
  interfaceType: "test",
  actor: { kind: "user", userId: "user-1" },
  ...(userPermissionLevel && { userPermissionLevel }),
});

const entry = (
  entityType: string,
  id: string,
  title: string,
  content: string,
): BaseEntity => ({
  id,
  entityType,
  content,
  contentHash: `hash-${id}`,
  visibility: "restricted",
  metadata: { title },
  created: "2026-11-01T00:00:00.000Z",
  updated: "2026-11-01T00:00:00.000Z",
});

/**
 * Entries read back as their type, as a real registry reads them. A FAQ's
 * sources are stored as `- [title](reference)` items: one in another form
 * does not read back, as the FAQ's own reader refuses it.
 */
const readable = (
  services: ReturnType<typeof createMockSystemServices>,
): ReturnType<typeof createMockSystemServices> => {
  services.entityRegistry.validateEntity = (_type, entity): BaseEntity =>
    baseEntitySchema.parse(entity);
  // A type writes its fields as a header over the body.
  services.entityService.serializeEntity = (entity): string =>
    `---\ntitle: ${String(entity.metadata["title"])}\n---\n${entity.content}`;
  const deserialize = services.entityService.deserializeEntity;
  services.entityService.deserializeEntity = (
    markdown,
    entityType,
  ): Partial<BaseEntity> => {
    if (entityType === "faq" && /^- \[\[/m.test(markdown))
      throw new Error("sources[0].id: Too small");
    return deserialize(markdown, entityType);
  };
  return services;
};

describe("converting a brain's links to the one form", () => {
  let services: ReturnType<typeof createMockSystemServices>;
  let tool: Tool;
  const content = async (id: string): Promise<string | undefined> =>
    (
      await services.entityService.getEntity({
        entityType: id === "notes" ? "post" : "note",
        id,
        visibilityScope: "restricted",
      })
    )?.content;

  beforeEach(() => {
    services = readable(createMockSystemServices());
    services.addEntities([
      entry("post", "notes", "Notes from the rhizome", "The notes."),
      entry("note", "plan", "A plan", "See [[notes]] and [[gone]]."),
      entry("note", "done", "Done", "Already [[post/notes|the notes]]."),
    ]);
    const found = createSystemTools(services).find(
      (candidate) => candidate.name === "system_convert-links",
    );
    if (!found) throw new Error("system_convert-links not found");
    tool = found;
  });

  it("is a direct tool only, never one the agent carries", () => {
    expect(tool.agentTool).toBe(false);
  });

  it("is for the brain's admin", async () => {
    const response = toolResponseSchema.parse(
      await tool.handler({}, as("trusted")),
    );
    expect("success" in response && response.success).toBe(false);
    expect(await content("plan")).toBe("See [[notes]] and [[gone]].");
  });

  it("first reports what it would change and cannot place, and changes nothing", async () => {
    const response = toolResponseSchema.parse(
      await tool.handler({}, as("admin")),
    );
    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    expect(response.summary).toBe(
      "Convert 1 link in 1 entry to [[type/id|words]]? 1 link cannot be placed and stays as it is.",
    );
    expect(response.preview).toContain(
      "note/plan: [[notes]] → [[post/notes|Notes from the rhizome]]",
    );
    expect(response.preview).toContain("note/plan: [[gone]] names no entry");
    expect(response.preview).not.toContain("note/done");
    expect(await content("plan")).toBe("See [[notes]] and [[gone]].");

    const confirmed = await tool.handler(
      z.record(z.string(), z.unknown()).parse(response.args),
      as("admin"),
    );
    expect(toolResponseSchema.parse(confirmed)).toEqual({
      success: true,
      data: {
        entries: 1,
        links: 1,
        changedMeanwhile: [],
        refused: [],
        unplaced: 1,
      },
    });
    expect(await content("plan")).toBe(
      "See [[post/notes|Notes from the rhizome]] and [[gone]].",
    );
  });

  it("says so when every link is already in the one form", async () => {
    services.addEntities([
      entry("note", "plan", "A plan", "See [[post/notes|the notes]]."),
    ]);
    expect(
      toolResponseSchema.parse(await tool.handler({}, as("admin"))),
    ).toEqual({
      success: true,
      data: {
        entries: 0,
        links: 0,
        changedMeanwhile: [],
        refused: [],
        unplaced: 0,
      },
    });
  });

  it("leaves a link with a stray percent sign and converts the others", async () => {
    services = readable(
      createMockSystemServices({
        pageUrlOf: (each) =>
          each.entityType === "post"
            ? `https://brain.test/posts/${each.id}`
            : undefined,
      }),
    );
    services.addEntities([
      entry("post", "notes", "Notes from the rhizome", "The notes."),
      entry(
        "note",
        "links",
        "Links",
        "[all of it](/posts/100%), [the notes](/posts/notes#90%)",
      ),
    ]);
    const convert = createSystemTools(services).find(
      (candidate) => candidate.name === "system_convert-links",
    );
    if (!convert) throw new Error("system_convert-links not found");

    const response = toolResponseSchema.parse(
      await convert.handler({}, as("admin")),
    );

    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    expect(response.summary).toContain("Convert 1 link in 1 entry");
  });

  it("writes Markdown links to this brain's entries in the one form, by address or by page", async () => {
    services = readable(
      createMockSystemServices({
        pageUrlOf: (each) =>
          each.entityType === "post"
            ? `https://brain.test/posts/${each.id}`
            : undefined,
      }),
    );
    services.addEntities([
      entry("post", "notes", "Notes from the rhizome", "The notes."),
      entry(
        "note",
        "links",
        "Links",
        "[the notes](post:notes), [again](https://brain.test/posts/notes/), [rules](/posts/notes#Rules), [elsewhere](https://example.test/posts/notes), [about](/about), [gone](post:gone)",
      ),
    ]);
    const convert = createSystemTools(services).find(
      (candidate) => candidate.name === "system_convert-links",
    );
    if (!convert) throw new Error("system_convert-links not found");
    const response = toolResponseSchema.parse(
      await convert.handler({}, as("admin")),
    );
    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    expect(response.summary).toBe(
      "Convert 3 links in 1 entry to [[type/id|words]]? 1 link cannot be placed and stays as it is.",
    );
    expect(response.preview).toContain(
      "note/links: [gone](post:gone) names no entry",
    );

    await convert.handler(
      z.record(z.string(), z.unknown()).parse(response.args),
      as("admin"),
    );
    expect(
      (
        await services.entityService.getEntity({
          entityType: "note",
          id: "links",
          visibilityScope: "restricted",
        })
      )?.content,
    ).toBe(
      "[[post/notes|the notes]], [[post/notes|again]], [[post/notes#Rules|rules]], [elsewhere](https://example.test/posts/notes), [about](/about), [gone](post:gone)",
    );
  });

  it("keeps the links an entry's own format stores, such as a FAQ's sources", async () => {
    services.addEntities([
      entry(
        "faq",
        "why",
        "Why?",
        "Because of [the plan](note:plan).\n\n## Sources\n\n- [Notes from the rhizome](post:notes)",
      ),
    ]);
    const response = toolResponseSchema.parse(
      await tool.handler({}, as("admin")),
    );
    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    expect(response.preview).toContain(
      "faq/why: [the plan](note:plan) → [[note/plan|the plan]]",
    );
    expect(response.preview).not.toContain("faq/why: [Notes from the rhizome]");

    await tool.handler(
      z.record(z.string(), z.unknown()).parse(response.args),
      as("admin"),
    );
    expect(
      (
        await services.entityService.getEntity({
          entityType: "faq",
          id: "why",
          visibilityScope: "restricted",
        })
      )?.content,
    ).toBe(
      "Because of [[note/plan|the plan]].\n\n## Sources\n\n- [Notes from the rhizome](post:notes)",
    );
  });

  it("converts an entry whose body reads back only under its header, such as a post", async () => {
    // As a declared type lists it: the body alone, its fields in metadata,
    // and a reader that needs the header the type writes for it.
    const deserialize = services.entityService.deserializeEntity;
    services.entityService.deserializeEntity = (
      markdown,
      entityType,
    ): Partial<BaseEntity> => {
      if (entityType === "essay" && !markdown.startsWith("---\n"))
        throw new Error("title: Invalid input: expected string");
      return deserialize(markdown, entityType);
    };
    const adapterOf = services.entityRegistry.getAdapter.bind(
      services.entityRegistry,
    );
    Object.assign(services.entityRegistry, {
      getAdapter: (type: string) =>
        type === "essay"
          ? { ...adapterOf(type), metadataFromFrontmatter: true }
          : adapterOf(type),
    });
    services.addEntities([entry("essay", "foam", "Foam", "See [[notes]].")]);
    const response = toolResponseSchema.parse(
      await tool.handler({}, as("admin")),
    );
    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    expect(response.preview).toContain(
      "essay/foam: [[notes]] → [[post/notes|Notes from the rhizome]]",
    );
    expect(response.preview).not.toContain("would no longer read as a essay");
  });

  // A body states no header: an untitled entry is named by its id, whatever
  // its body opens with.
  it.each([
    ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nPart one.\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
    ["an empty block", "---\n---\nAfter the empty block."],
  ])(
    "names an untitled entry read as its body that opens with %s by its id",
    async (_case, body) => {
      const adapterOf = services.entityRegistry.getAdapter.bind(
        services.entityRegistry,
      );
      Object.assign(services.entityRegistry, {
        getAdapter: (type: string) =>
          type === "essay"
            ? { ...adapterOf(type), metadataFromFrontmatter: true }
            : adapterOf(type),
      });
      services.addEntities([
        { ...entry("essay", "untitled", "", body), metadata: {} },
        entry("note", "plan", "A plan", "See [[Smuggled]] and [[untitled]]."),
      ]);
      const response = toolResponseSchema.parse(
        await tool.handler({}, as("admin")),
      );
      if (!("needsConfirmation" in response))
        throw new Error(`Expected a report, got ${JSON.stringify(response)}`);

      expect(response.preview).toContain(
        "note/plan: [[Smuggled]] names no entry",
      );
      expect(response.preview).toContain(
        "note/plan: [[untitled]] → [[essay/untitled|untitled]]",
      );
    },
  );

  // Whether an entry still reads as its type is asked of the document its
  // write frames: its body, whatever it opens with, is never read for a header.
  it.each([
    ["no block", "See [[notes]]."],
    ["a block of key: value lines", "---\nkey: value\n---\nSee [[notes]]."],
    [
      "a block naming a title and a status",
      "---\ntitle: Smuggled\nstatus: published\n---\nSee [[notes]].",
    ],
    [
      "a horizontal rule and a later rule",
      "---\n\nSee [[notes]].\n\n---\n\nPart two.",
    ],
    ["a ---js line", "---js\nconsole.log(1)\n---\nSee [[notes]]."],
    ["an empty block", "---\n---\nSee [[notes]]."],
  ])(
    "converts an entry read as its body that opens with %s",
    async (_case, body) => {
      // As the registry validates it: the content's header is read for the
      // fields it projects into metadata.
      services.entityRegistry.validateEntity = (type, entity): BaseEntity => {
        const parsed = baseEntitySchema.parse(entity);
        return {
          ...parsed,
          metadata: services.entityRegistry.projectMetadata(
            type,
            parsed.content,
            parsed.metadata,
          ),
        };
      };
      const adapterOf = services.entityRegistry.getAdapter.bind(
        services.entityRegistry,
      );
      Object.assign(services.entityRegistry, {
        getAdapter: (type: string) =>
          type === "essay"
            ? { ...adapterOf(type), metadataFromFrontmatter: true }
            : adapterOf(type),
      });
      services.addEntities([entry("essay", "foam", "Foam", body)]);
      const response = toolResponseSchema.parse(
        await tool.handler({}, as("admin")),
      );
      if (!("needsConfirmation" in response))
        throw new Error(`Expected a report, got ${JSON.stringify(response)}`);

      expect(response.preview).toContain(
        "essay/foam: [[notes]] → [[post/notes|Notes from the rhizome]]",
      );
      expect(response.preview).not.toContain("would no longer read");
    },
  );

  it("names an entry that refuses its rewrite, and writes the others", async () => {
    const update = services.entityService.updateEntity.bind(
      services.entityService,
    );
    services.entityService.updateEntity = async (
      request,
    ): ReturnType<typeof update> => {
      if (request.entity.id === "plan") throw new Error("refused");
      return update(request);
    };
    services.addEntities([entry("note", "other", "Other", "See [[notes]].")]);
    const response = toolResponseSchema.parse(
      await tool.handler({}, as("admin")),
    );
    if (!("needsConfirmation" in response))
      throw new Error(`Expected a report, got ${JSON.stringify(response)}`);
    const written = toolResponseSchema.parse(
      await tool.handler(
        z.record(z.string(), z.unknown()).parse(response.args),
        as("admin"),
      ),
    );
    expect(written).toMatchObject({
      success: true,
      message: "1 entry refused the rewrite and kept its links: note/plan.",
      data: {
        entries: 1,
        refused: [{ entry: "note/plan", reason: "refused" }],
      },
    });
    expect(await content("other")).toBe(
      "See [[post/notes|Notes from the rhizome]].",
    );
  });
});
