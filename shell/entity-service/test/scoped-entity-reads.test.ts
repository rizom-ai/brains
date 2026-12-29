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

  it("drops a caller's kept targets from every read", async () => {
    const base = createMockEntityService();
    const spies = [
      spyOn(base, "listEntities").mockResolvedValue([]),
      spyOn(base, "countEntities").mockResolvedValue(0),
      spyOn(base, "getEntity").mockResolvedValue(null),
      spyOn(base, "getEntityRaw").mockResolvedValue(null),
      spyOn(base, "search").mockResolvedValue([]),
      spyOn(base, "nearestToEntity").mockResolvedValue([]),
      spyOn(base, "getEntityCounts").mockResolvedValue([]),
    ];
    const project = spyOn(base, "projectSemanticSpace");
    const sharingKey = "3f0c1a52-6d0e-4a55-9d5e-0a4b7f2f7c11";
    const keptTargets = [{ entityType: "post", entityId: "a", sharingKey }];
    const address = { entityType: "post", id: "a", keptTargets };
    const listing = {
      entityType: "post",
      options: { filter: { keptTargets } },
    };
    const scoped = scopeEntityReads(base, { visibilityScope: "public" });

    await scoped.listEntities(listing);
    await scoped.countEntities(listing);
    await scoped.getEntity(address);
    await scoped.getEntityRaw(address);
    await scoped.search({ query: "memory", options: { keptTargets } });
    await scoped.nearestToEntity({
      origin: { entityType: "post", entityId: "a" },
      types: ["post"],
      keptTargets,
    });
    await scoped.getEntityCounts("public", keptTargets);
    await scoped.projectSemanticSpace({ keptTargets }).catch(() => undefined);

    for (const spy of [...spies, project]) {
      expect(spy).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(spy.mock.calls)).not.toContain(sharingKey);
    }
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
