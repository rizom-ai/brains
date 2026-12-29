import { describe, expect, it } from "bun:test";
import type { Tool, ToolContext } from "@brains/mcp-service";
import type { BaseEntity, EntityReadText } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { MAX_SEARCH_CONTENT_CHARS } from "../../src/system/search-excerpt";
import { createMockSystemServices } from "./mock-services";

/**
 * A stored file reaches the agent as the text read from it: a search hit
 * carries the passages that match, a read the text itself, cut to what a
 * reply holds. A file with no text reads as it always did.
 */

const context: ToolContext = {
  interfaceType: "test",
  actor: { kind: "user", userId: "test" },
  userPermissionLevel: "admin",
};

const survey: BaseEntity = {
  id: "harbor-survey",
  entityType: "document",
  content: "data:application/pdf;base64,JVBERi0=",
  contentHash: "hash-survey",
  visibility: "public",
  metadata: { title: "Harbor survey", filename: "survey.pdf" },
  created: "2026-05-01T00:00:00.000Z",
  updated: "2026-05-01T00:00:00.000Z",
};

function tools(fileText: EntityReadText | undefined): {
  call: (name: string, input: Record<string, unknown>) => Promise<unknown>;
} {
  const services = createMockSystemServices();
  services.addEntities([survey]);
  services.entityService.fileTextOf = async (): Promise<
    EntityReadText | undefined
  > => fileText;
  const all = createSystemTools(services);
  return {
    call: async (name, input): Promise<unknown> => {
      const tool: Tool | undefined = all.find(
        (candidate) => candidate.name === name,
      );
      if (!tool) throw new Error(`${name} not found`);
      return tool.handler(input, context);
    },
  };
}

const long = (topic: string, paragraphs: number): string =>
  Array.from(
    { length: paragraphs },
    (_, index) =>
      `Page ${index + 1} on ${topic} runs on long enough that the text of the file outgrows one excerpt by far.`,
  ).join("\n\n");

describe("a stored file in a search", () => {
  it("is found with the text read from it", async () => {
    const reply = await tools({
      status: "read",
      text: "Soundings taken at dawn across the harbor mouth.",
      unit: "page",
      read: 1,
      total: 1,
    }).call("system_search", { query: "soundings", scope: { kind: "all" } });

    expect(reply).toMatchObject({
      success: true,
      data: {
        results: [
          {
            excerpt: "Soundings taken at dawn across the harbor mouth.",
            entity: { id: "harbor-survey" },
          },
        ],
      },
    });
    expect(JSON.stringify(reply)).not.toContain("[binary");
  });

  it("carries the passages that match when its text is long", async () => {
    const text = `${long("tides", 40)}\n\nThe pilot station keeps the soundings log.\n\n${long("weather", 40)}`;
    expect(text.length).toBeGreaterThan(MAX_SEARCH_CONTENT_CHARS);

    const reply = await tools({
      status: "read",
      text,
      unit: "page",
      read: 81,
      total: 81,
    }).call("system_search", {
      query: "soundings log",
      scope: { kind: "all" },
    });

    expect(reply).toMatchObject({
      data: { results: [{ excerpted: true }] },
    });
    expect(JSON.stringify(reply)).toContain("pilot station");
  });

  it("reads as before when it has no text", async () => {
    const reply = await tools({
      status: "no-text",
      unit: "page",
      total: 3,
    }).call("system_search", { query: "harbor", scope: { kind: "all" } });

    expect(JSON.stringify(reply)).toContain("[binary document data");
  });
});

describe("a stored file read whole", () => {
  it("is its text", async () => {
    const reply = await tools({
      status: "read",
      text: "Soundings taken at dawn.",
      unit: "page",
      read: 1,
      total: 1,
    }).call("system_get", { entityType: "document", id: "harbor-survey" });

    expect(reply).toEqual({
      success: true,
      data: {
        entity: expect.objectContaining({
          id: "harbor-survey",
          content: "Soundings taken at dawn.",
        }),
      },
    });
  });

  it("is cut to its opening when long, and says how to reach the rest", async () => {
    const text = long("tides", 2_000);
    const reply = await tools({
      status: "read",
      text,
      unit: "page",
      read: 200,
      total: 340,
    }).call("system_get", { entityType: "document", id: "harbor-survey" });

    expect(reply).toMatchObject({
      success: true,
      data: {
        excerpted: true,
        readTo: "The file was read to page 200 of 340.",
      },
    });
    const { content } = z
      .object({ data: z.object({ entity: z.object({ content: z.string() }) }) })
      .parse(reply).data.entity;
    expect(content.length).toBe(MAX_SEARCH_CONTENT_CHARS * 20);
    expect(text.startsWith(content)).toBe(true);
  });
});
