import { describe, expect, it, mock } from "bun:test";
import type { EntitySearchRequest, SearchResult } from "@brains/entity-service";
import { createGuestAnswerSources } from "../src/initialization/guest-answer-sources";

function result(
  entityType: string,
  id: string,
  score: number,
  metadata: Record<string, unknown> = {},
): SearchResult {
  return {
    entity: {
      id,
      entityType,
      content: "",
      contentHash: "",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      visibility: "public",
      metadata,
    },
    score,
    excerpt: "",
  };
}

// What the live brain returns for an answer about three essays.
const found = [
  result("post", "hiding", 0.594, {
    title: "Hiding in Plain Sight",
    slug: "hiding-in-plain-sight",
  }),
  result("note", "writing-sample", 0.589, { title: "Writing Sample" }),
  result("post", "heroics", 0.57, { title: "Heroics Are Not Infrastructure" }),
  result("social-post", "announcement", 0.565),
  result("topic", "institutional-memory", 0.564),
  result("post", "cracks", 0.538),
  result("post", "colleague", 0.535),
  result("deck", "living-archive", 0.525),
  result("post", "urging", 0.509),
];

function sources(
  results: SearchResult[] = found,
  site: { baseUrl?: string } = { baseUrl: "yeehaa.io" },
): {
  find: ReturnType<typeof createGuestAnswerSources>;
  search: ReturnType<
    typeof mock<(request: EntitySearchRequest) => Promise<SearchResult[]>>
  >;
} {
  const search = mock(async (request: EntitySearchRequest) => {
    void request;
    return results;
  });
  // Public pieces and directory profiles this test site marks citable.
  const citable = new Set(["post", "deck", "project", "agent"]);
  return {
    search,
    find: createGuestAnswerSources({
      entityService: { search },
      isCitable: (entityType) => citable.has(entityType),
      urlFor: (entityType, slug) => `/${entityType}s/${slug}`,
      siteBaseUrl: site.baseUrl,
    }),
  };
}

describe("related reading for a visitor", () => {
  it("are the pieces of work the site cites closest to the answer", async () => {
    // The note, social post and topic are close too, but are not pieces the
    // site offers as sources.
    const { find, search } = sources();
    const cited = await find({ answer: "Storage is not memory." });
    expect(cited.map((source) => source.id)).toEqual([
      "post:hiding",
      "post:heroics",
      "post:cracks",
      "post:colleague",
    ]);
    expect(search).toHaveBeenCalledTimes(1);
    const request = search.mock.calls[0]?.[0];
    expect(request?.query).toBe("Storage is not memory.");
    expect(request?.options?.visibilityScope).toBe("public");
    // A visitor is pointed only at published work, never at a draft.
    expect(request?.options?.publishedOnly).toBe(true);
  });

  it("carry the page's title and address on the site", async () => {
    const { find } = sources();
    const [first] = await find({ answer: "Storage is not memory." });
    expect(first).toEqual({
      id: "post:hiding",
      title: "Hiding in Plain Sight",
      source: "post",
      entityType: "post",
      entityId: "hiding",
      url: "https://yeehaa.io/posts/hiding-in-plain-sight",
    });
  });

  it("does not let a high-scoring directory profile crowd out an essay", async () => {
    const profile = result("agent", "docs.example", 0.8, {
      name: "Docs",
      slug: "docs-example",
      url: "https://docs.example/a2a",
    });
    const request = { answer: "Read the documentation." };
    expect(await sources([profile]).find(request)).toEqual([]);
    const matches = await sources([
      profile,
      result("post", "example", 0.71),
    ]).find(request);
    expect(matches.map((item) => item.id)).toEqual(["post:example"]);
  });

  it("links only explicitly mapped, public sections and ignores metadata URLs", async () => {
    const find = createGuestAnswerSources({
      entityService: {
        search: async () => [
          result("site-content", "layout:copy", 0.99, {
            url: "https://other.test/",
          }),
          result("site-content", "foundation:why", 0.98, { status: "draft" }),
          result("site-content", "foundation:why", 0.72, {
            url: "https://other.test/",
          }),
        ],
      },
      siteBaseUrl: "example.test",
      isCitable: () => true,
      urlFor: () => {
        throw new Error("no generated section pages");
      },
      citationPages: () => ({
        "foundation:why": { title: "Why a foundation", path: "/#why" },
      }),
    });
    expect(await find({ answer: "A commons." })).toEqual([
      {
        id: "site-content:foundation:why",
        source: "site-content",
        entityType: "site-content",
        entityId: "foundation:why",
        title: "Why a foundation",
        url: "https://example.test/#why",
      },
    ]);
  });

  it("carry the title an entry gives its page, as a book section's siglum", async () => {
    const { find } = sources([
      result("post", "aphorism", 0.6, {
        title: "57",
        pageTitle: "AC-57",
        slug: "der-antichrist/58",
      }),
    ]);
    const [first] = await find({ answer: "Mittelmässigkeit" });
    expect(first?.title).toBe("AC-57");
  });

  it("cite by type alone, whatever an entry's metadata says", async () => {
    const { find } = sources([
      result("note", "draft", 0.62, { title: "Ein Entwurf" }),
      result("post", "aphorism", 0.6, { title: "7", citable: false }),
    ]);
    const cited = await find({ answer: "Mitleid" });
    expect(cited.map((source) => source.id)).toEqual(["post:aphorism"]);
  });

  it("reach the site over https whether its domain is written with a scheme or not", async () => {
    for (const baseUrl of [
      "yeehaa.io",
      "https://yeehaa.io/",
      "http://yeehaa.io",
    ]) {
      const { find } = sources(found, { baseUrl });
      const [first] = await find({ answer: "Storage is not memory." });
      expect(first?.url).toBe("https://yeehaa.io/posts/hiding-in-plain-sight");
    }
  });

  it("does not recommend unlinked records", async () => {
    const { find } = sources(found, {});
    expect(await find({ answer: "Storage is not memory." })).toEqual([]);
  });

  it("stay close to the closest one, so a loose match does not light up", async () => {
    const { find } = sources([
      result("post", "close", 0.8),
      result("post", "loose", 0.6),
    ]);
    const cited = await find({ answer: "Storage is not memory." });
    expect(cited.map((source) => source.id)).toEqual(["post:close"]);
  });

  it("are none when nothing the site cites is close", async () => {
    const { find } = sources([result("note", "private-ish", 0.9)]);
    expect(await find({ answer: "Storage is not memory." })).toEqual([]);
  });
});
