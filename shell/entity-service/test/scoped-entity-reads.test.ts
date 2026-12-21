import { describe, expect, it, spyOn } from "bun:test";
import { scopeEntityReads } from "../src/scoped-entity-reads";
import { createMockEntityService } from "../src/test/mock-entity-service";

// One read view for people who may see only part of a brain: a site build, a
// visitor's report. Every read it offers applies the scope it was made with,
// and a caller cannot widen it.
describe("scopeEntityReads", () => {
  it("returns the service itself when there is nothing to scope", () => {
    const base = createMockEntityService();
    expect(scopeEntityReads(base, {})).toBe(base);
  });

  it("counts only published work per type when publishedOnly is set", async () => {
    const base = createMockEntityService();
    spyOn(base, "getEntityTypes").mockReturnValue(["post", "note", "link"]);
    const count = spyOn(base, "countEntities").mockImplementation(
      async ({ entityType }) =>
        ({ post: 2, note: 0, link: 1 })[entityType] ?? 0,
    );
    const counts = await scopeEntityReads(base, {
      publishedOnly: true,
      visibilityScope: "public",
    }).getEntityCounts("restricted");

    expect(counts).toEqual([
      { entityType: "post", count: 2 },
      { entityType: "link", count: 1 },
    ]);
    for (const [request] of count.mock.calls) {
      expect(request.options).toMatchObject({
        publishedOnly: true,
        filter: { visibilityScope: "public" },
      });
    }
  });

  it("scopes a frozen read view, as a runtime hands one out", async () => {
    const base = createMockEntityService();
    const list = spyOn(base, "listEntities").mockResolvedValue([]);
    const frozen = Object.freeze({
      listEntities: base.listEntities.bind(base),
      countEntities: base.countEntities.bind(base),
      getEntity: base.getEntity.bind(base),
      search: base.search.bind(base),
      getEntityCounts: base.getEntityCounts.bind(base),
      getEntityTypes: base.getEntityTypes.bind(base),
    });
    await scopeEntityReads(frozen, {
      publishedOnly: true,
      visibilityScope: "public",
    }).listEntities({ entityType: "post" });
    expect(list.mock.calls[0]?.[0].options).toMatchObject({
      publishedOnly: true,
      filter: { visibilityScope: "public" },
    });
  });

  it("counts by the configured scope when only visibility is scoped", async () => {
    const base = createMockEntityService();
    const counts = spyOn(base, "getEntityCounts").mockResolvedValue([]);
    await scopeEntityReads(base, { visibilityScope: "public" }).getEntityCounts(
      "restricted",
    );
    expect(counts).toHaveBeenCalledWith("public");
  });

  it("scopes raw lookups like resolved ones, so the raw form cannot widen the view", async () => {
    const base = createMockEntityService();
    const raw = spyOn(base, "getEntityRaw").mockResolvedValue(null);
    const scoped = scopeEntityReads(base, {
      publishedOnly: true,
      visibilityScope: "public",
    });

    await scoped.getEntityRaw({
      entityType: "site-content",
      id: "home:act-one",
      visibilityScope: "restricted",
    });

    expect(raw).toHaveBeenCalledWith({
      entityType: "site-content",
      id: "home:act-one",
      visibilityScope: "public",
      publishedOnly: true,
    });
  });

  it("applies publishedOnly and the scope to search, get and listings", async () => {
    const base = createMockEntityService();
    const search = spyOn(base, "search").mockResolvedValue([]);
    const get = spyOn(base, "getEntity").mockResolvedValue(null);
    const list = spyOn(base, "listEntities").mockResolvedValue([]);
    const scoped = scopeEntityReads(base, {
      publishedOnly: true,
      visibilityScope: "public",
    });

    await scoped.search({
      query: "memory",
      options: { visibilityScope: "restricted" },
    });
    await scoped.getEntity({ entityType: "post", id: "a" });
    await scoped.listEntities({ entityType: "post" });

    expect(search).toHaveBeenCalledWith({
      query: "memory",
      options: { visibilityScope: "public", publishedOnly: true },
    });
    expect(get).toHaveBeenCalledWith({
      entityType: "post",
      id: "a",
      visibilityScope: "public",
      publishedOnly: true,
    });
    expect(list.mock.calls[0]?.[0].options).toMatchObject({
      publishedOnly: true,
      filter: { visibilityScope: "public" },
    });
  });
});
