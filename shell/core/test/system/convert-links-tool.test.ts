import { beforeEach, describe, expect, it } from "bun:test";
import type { BaseEntity } from "@brains/entity-service";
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
    services = createMockSystemServices();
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
      data: { entries: 1, links: 1, changedMeanwhile: [], unplaced: 1 },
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
      data: { entries: 0, links: 0, changedMeanwhile: [], unplaced: 0 },
    });
  });

  it("writes Markdown links to this brain's entries in the one form, by address or by page", async () => {
    services = createMockSystemServices({
      pageUrlOf: (each) =>
        each.entityType === "post"
          ? `https://brain.test/posts/${each.id}`
          : undefined,
    });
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
});
