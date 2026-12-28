import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import type { Tool, ToolContext } from "@brains/mcp-service";
import { mapArgsToInput, toolResponseSchema } from "@brains/mcp-service";
import type {
  BaseEntity,
  ContentVisibility,
  EntityTypeConfig,
} from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { listInputSchema, searchInputSchema } from "../../src/system/schemas";
import { createMockSystemServices } from "./mock-services";

const baseEntityResponseSchema = z.looseObject({
  id: z.string(),
  entityType: z.string(),
});

const searchDataSchema = z
  .object({
    results: z.array(
      z.object({
        entity: baseEntityResponseSchema.passthrough(),
        score: z.number(),
      }),
    ),
  })
  .strict();

const listDataSchema = z.object({
  entities: z.array(baseEntityResponseSchema),
});

const getDataSchema = z.object({
  entity: baseEntityResponseSchema,
});

interface Parser<T> {
  parse(input: unknown): T;
}

function expectSuccess<T>(raw: unknown, schema: Parser<T>): T {
  const response = toolResponseSchema.parse(raw);
  if (!("success" in response) || !response.success) {
    throw new Error(
      `Expected success response, got: ${JSON.stringify(response)}`,
    );
  }
  return schema.parse(response.data);
}

function expectError(raw: unknown): string {
  const response = toolResponseSchema.parse(raw);
  if (!("success" in response) || response.success) {
    throw new Error(
      `Expected error response, got: ${JSON.stringify(response)}`,
    );
  }
  return response.error;
}

const makeEntity = (
  id: string,
  visibility: ContentVisibility,
  searchScore?: number,
): BaseEntity => ({
  id,
  entityType: "doc",
  content: `body of ${id}`,
  contentHash: `hash-${id}`,
  visibility,
  metadata: { title: id, ...(searchScore !== undefined && { searchScore }) },
  created: "2026-05-01T00:00:00.000Z",
  updated: "2026-05-01T00:00:00.000Z",
});

const baseContext = (
  userPermissionLevel?: ToolContext["userPermissionLevel"],
): ToolContext => ({
  interfaceType: "test",
  actor: { kind: "user", userId: "test" },
  ...(userPermissionLevel && { userPermissionLevel }),
});

describe("read tool model contracts", () => {
  it("keeps positional CLI arguments in place when adding the history switch", () => {
    expect(mapArgsToInput(listInputSchema.shape, ["bookmark"], {})).toEqual({
      entityType: "bookmark",
    });
    expect(
      mapArgsToInput(listInputSchema.shape, ["note", "any", "5"], {
        includeHistory: true,
      }),
    ).toEqual({
      entityType: "note",
      status: "any",
      limit: 5,
      includeHistory: true,
    });
    expect(
      mapArgsToInput(
        searchInputSchema.shape,
        ["report", '{"kind":"all"}', "10", "0.5", "true"],
        {},
      ),
    ).toEqual({
      query: "report",
      scope: { kind: "all" },
      limit: 10,
      minScore: 0.5,
      includeUngenerated: true,
    });
  });

  it("describes scope.kind all as the broad search path", () => {
    expect(Object.keys(searchInputSchema.shape)).toEqual([
      "query",
      "scope",
      "limit",
      "minScore",
      "includeUngenerated",
      "includeHistory",
    ]);
    expect(searchInputSchema.shape.scope.description).toContain("kind: 'all'");
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_search",
    );
    expect(tool?.description).toContain(
      "For broad search, make one system_search call with scope.kind all",
    );
    // Types the user names are searched at once, not after a broad search:
    // each further step resends the whole prompt.
    expect(tool?.description).toContain(
      "For multiple named types, issue one scope.kind type call per type in parallel in the same step, without a broad search first.",
    );
    expect(tool?.description).toContain("default minScore of 0.5");
    expect(searchInputSchema.shape.minScore.description).toContain(
      "lower it only for exploratory",
    );
  });

  it("applies a default search score cutoff and allows explicit override", async () => {
    const services = createMockSystemServices();
    services.addEntities([
      makeEntity("strong", "public", 0.7),
      makeEntity("weak", "public", 0.4),
    ]);
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_search",
    );
    if (!tool) throw new Error("system_search not found");

    const defaultRaw = await tool.handler(
      { query: "body", scope: { kind: "all" } },
      baseContext("admin"),
    );
    expect(
      expectSuccess(defaultRaw, searchDataSchema).results.map(
        (r) => r.entity.id,
      ),
    ).toEqual(["strong"]);

    const overrideRaw = await tool.handler(
      { query: "body", scope: { kind: "all" }, minScore: 0.3 },
      baseContext("admin"),
    );
    expect(
      expectSuccess(overrideRaw, searchDataSchema).results.map(
        (r) => r.entity.id,
      ),
    ).toEqual(["strong", "weak"]);
  });

  it("describes status as optional and warns against invented statuses", () => {
    expect(listInputSchema.shape.status.description).toContain(
      "Omit unless the user asks for a known status",
    );
    expect(listInputSchema.shape.status.description).toContain(
      "wish statuses: new, planned, in-progress, done, declined",
    );
  });

  it("describes complete search results as sufficient retrieval evidence", () => {
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_search",
    );
    expect(tool?.description).toContain(
      "answer from those results instead of redundantly listing or getting the same entities",
    );
    expect(tool?.description).toContain(
      "Omit unrelated contact details even in the same record",
    );
  });

  it("describes system_list as known-type listing, not broad lookup", () => {
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_list",
    );
    expect(tool?.description).toContain(
      "Use system_search, not system_list, for broad or vague lookup requests",
    );
    expect(tool?.description).toContain("latest blog post");
  });
});

describe("read tools enforce caller visibility scope", () => {
  let tools: Tool[];
  let services: ReturnType<typeof createMockSystemServices>;

  beforeEach(() => {
    services = createMockSystemServices();
    services.addEntities([
      makeEntity("doc-public", "public"),
      makeEntity("doc-shared", "shared"),
      makeEntity("doc-restricted", "restricted"),
    ]);
    tools = createSystemTools(services);
  });

  const getTool = (name: string): Tool => {
    const tool = tools.find((t) => t.name === name);
    if (!tool) throw new Error(`${name} not found`);
    return tool;
  };

  async function runSearch(
    scope: ToolContext["userPermissionLevel"],
  ): Promise<string[]> {
    const raw = await getTool("system_search").handler(
      { query: "body", scope: { kind: "all" } },
      baseContext(scope),
    );
    const data = expectSuccess(raw, searchDataSchema);
    return data.results.map((r) => r.entity.id).sort();
  }

  async function runList(
    scope: ToolContext["userPermissionLevel"],
    status?: string,
  ): Promise<string[]> {
    const raw = await getTool("system_list").handler(
      { entityType: "doc", ...(status ? { status } : {}) },
      baseContext(scope),
    );
    const data = expectSuccess(raw, listDataSchema);
    return data.entities.map((e) => e.id).sort();
  }

  async function runGet(
    id: string,
    scope: ToolContext["userPermissionLevel"],
  ): Promise<unknown> {
    return getTool("system_get").handler(
      { entityType: "doc", id },
      baseContext(scope),
    );
  }

  describe("system_search", () => {
    it("limits public callers to public entities", async () => {
      expect(await runSearch("public")).toEqual(["doc-public"]);
    });

    it("limits trusted callers to public + shared, excluding restricted", async () => {
      expect(await runSearch("trusted")).toEqual(["doc-public", "doc-shared"]);
    });

    it("returns all visibility levels for Admin callers", async () => {
      expect(await runSearch("admin")).toEqual([
        "doc-public",
        "doc-restricted",
        "doc-shared",
      ]);
    });

    it("defaults to public scope when caller permission is missing", async () => {
      expect(await runSearch(undefined)).toEqual(["doc-public"]);
    });

    it("uses structured all scope as broad search", async () => {
      const raw = await getTool("system_search").handler(
        { query: "body", scope: { kind: "all" } },
        baseContext("admin"),
      );
      const data = expectSuccess(raw, searchDataSchema);
      expect(data.results.map((r) => r.entity.id).sort()).toEqual([
        "doc-public",
        "doc-restricted",
        "doc-shared",
      ]);
    });

    it("uses structured type scope as an entity type filter", async () => {
      services.addEntities([
        {
          id: "note-public",
          entityType: "note",
          content: "body of note-public",
          contentHash: "hash-note-public",
          visibility: "public",
          metadata: { title: "note-public" },
          created: "2026-05-01T00:00:00.000Z",
          updated: "2026-05-01T00:00:00.000Z",
        },
      ]);

      const raw = await getTool("system_search").handler(
        { query: "body", scope: { kind: "type", entityType: "note" } },
        baseContext("admin"),
      );
      const data = expectSuccess(raw, searchDataSchema);
      expect(data.results.map((r) => r.entity.id)).toEqual(["note-public"]);
    });
  });

  describe("system_list", () => {
    it("limits public callers to public entities", async () => {
      expect(await runList("public")).toEqual(["doc-public"]);
    });

    it("limits trusted callers to public + shared", async () => {
      expect(await runList("trusted")).toEqual(["doc-public", "doc-shared"]);
    });

    it("returns all visibility levels for Admin callers", async () => {
      expect(await runList("admin")).toEqual([
        "doc-public",
        "doc-restricted",
        "doc-shared",
      ]);
    });

    it("treats status any as no status filter", async () => {
      expect(await runList("admin", "any")).toEqual([
        "doc-public",
        "doc-restricted",
        "doc-shared",
      ]);
    });

    it("sorts posts by publishedAt before applying the limit", async () => {
      services.entityRegistry.getEntityTypeConfig = (): EntityTypeConfig => ({
        defaultSort: [{ field: "publishedAt", direction: "desc" as const }],
      });
      const list = spyOn(services.entityService, "listEntities");
      services.addEntities([
        {
          id: "older-post",
          entityType: "post",
          content: "older",
          contentHash: "hash-older",
          visibility: "public",
          metadata: {
            title: "Older",
            status: "published",
            publishedAt: "2025-01-01T00:00:00.000Z",
          },
          created: "2026-05-01T00:00:00.000Z",
          updated: "2026-05-02T00:00:00.000Z",
        },
        {
          id: "newer-post",
          entityType: "post",
          content: "newer",
          contentHash: "hash-newer",
          visibility: "public",
          metadata: {
            title: "Newer",
            status: "draft",
            publishedAt: "2025-02-01T00:00:00.000Z",
          },
          created: "2026-05-01T00:00:00.000Z",
          updated: "2026-05-01T00:00:00.000Z",
        },
      ]);

      await getTool("system_list").handler(
        { entityType: "post", limit: 1 },
        baseContext("admin"),
      );
      expect(list).toHaveBeenCalledWith({
        entityType: "post",
        options: {
          limit: 1,
          filter: { visibilityScope: "restricted", currentOnly: true },
          sortFields: [{ field: "publishedAt", direction: "desc" }],
        },
      });
    });

    it("keeps the service default order for undeclared types", async () => {
      const list = spyOn(services.entityService, "listEntities");
      await getTool("system_list").handler(
        { entityType: "doc" },
        baseContext("admin"),
      );
      expect(list).toHaveBeenCalledWith({
        entityType: "doc",
        options: {
          limit: 20,
          filter: { visibilityScope: "restricted", currentOnly: true },
        },
      });
    });
  });

  describe("system_get", () => {
    const contentOf = (raw: unknown): string =>
      expectSuccess(
        raw,
        z.object({ entity: z.object({ content: z.string() }) }),
      ).entity.content;
    const withFrontmatter =
      "---\ntitle: Plan\nstatus: draft\n---\n# Plan\n\nBody line.\n";

    it("returns only the Markdown body when asked for the body part", async () => {
      services.addEntities([
        {
          ...makeEntity("doc-with-frontmatter", "public"),
          content: withFrontmatter,
        },
      ]);
      const get = getTool("system_get");
      expect(
        contentOf(
          await get.handler(
            { entityType: "doc", id: "doc-with-frontmatter", part: "body" },
            baseContext("public"),
          ),
        ),
      ).toBe("# Plan\n\nBody line.\n");
      expect(
        contentOf(
          await get.handler(
            { entityType: "doc", id: "doc-with-frontmatter" },
            baseContext("public"),
          ),
        ),
      ).toBe(withFrontmatter);
    });

    it("returns content without frontmatter unchanged as the body", async () => {
      expect(
        contentOf(
          await getTool("system_get").handler(
            { entityType: "doc", id: "doc-public", part: "body" },
            baseContext("public"),
          ),
        ),
      ).toBe("body of doc-public");
    });

    it("refuses to return a restricted entity to a public caller", async () => {
      const error = expectError(await runGet("doc-restricted", "public"));
      expect(error).toMatch(/not found|denied|restricted/i);
    });

    it("refuses to return a restricted entity to a trusted caller", async () => {
      expectError(await runGet("doc-restricted", "trusted"));
    });

    it("returns a shared entity to a trusted caller", async () => {
      const data = expectSuccess(
        await runGet("doc-shared", "trusted"),
        getDataSchema,
      );
      expect(data.entity.id).toBe("doc-shared");
    });

    it("refuses to return a shared entity to a public caller", async () => {
      expectError(await runGet("doc-shared", "public"));
    });

    it("returns a restricted entity to an Admin caller", async () => {
      const data = expectSuccess(
        await runGet("doc-restricted", "admin"),
        getDataSchema,
      );
      expect(data.entity.id).toBe("doc-restricted");
    });
  });
});

// A public reader is a site's visitor: drafts are not theirs to read, whatever
// their visibility. Trusted and admin callers still see work in progress.
describe("read tools give public callers published work only", () => {
  const contexts: Array<[ToolContext["userPermissionLevel"], boolean]> = [
    ["public", true],
    [undefined, true],
    ["trusted", false],
    ["admin", false],
  ];

  function servicesWithADoc(): ReturnType<typeof createMockSystemServices> {
    const services = createMockSystemServices();
    services.addEntities([makeEntity("doc-public", "public")]);
    return services;
  }

  function toolNamed(
    services: ReturnType<typeof createMockSystemServices>,
    name: string,
  ): Tool {
    const tool = createSystemTools(services).find((t) => t.name === name);
    if (!tool) throw new Error(`${name} not found`);
    return tool;
  }

  for (const [level, publishedOnly] of contexts) {
    const who = level ?? "unset";

    it(`system_search for ${who} callers ${publishedOnly ? "asks" : "does not ask"} for published work`, async () => {
      const services = servicesWithADoc();
      const search = spyOn(services.entityService, "search");
      await toolNamed(services, "system_search").handler(
        { query: "body", scope: { kind: "all" } },
        baseContext(level),
      );
      expect(search.mock.calls[0]?.[0].options?.publishedOnly).toBe(
        publishedOnly ? true : undefined,
      );
    });

    it(`system_list for ${who} callers ${publishedOnly ? "asks" : "does not ask"} for published work`, async () => {
      const services = servicesWithADoc();
      const list = spyOn(services.entityService, "listEntities");
      await toolNamed(services, "system_list").handler(
        { entityType: "doc" },
        baseContext(level),
      );
      expect(list.mock.calls[0]?.[0].options?.publishedOnly).toBe(
        publishedOnly ? true : undefined,
      );
    });

    it(`system_get for ${who} callers ${publishedOnly ? "asks" : "does not ask"} for published work`, async () => {
      const services = servicesWithADoc();
      const get = spyOn(services.entityService, "getEntityRaw");
      await toolNamed(services, "system_get").handler(
        { entityType: "doc", id: "doc-public" },
        baseContext(level),
      );
      expect(get.mock.calls[0]?.[0].publishedOnly).toBe(
        publishedOnly ? true : undefined,
      );
    });
  }
});
