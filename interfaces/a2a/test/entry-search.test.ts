import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type { EntitySearchRequest, SearchResult } from "@brains/entity-service";
import { searchEntries } from "../src/entity-sharing";

type SearchReads = Parameters<typeof searchEntries>[0];

interface Stored {
  entityType: string;
  id: string;
  visibility: "public" | "shared" | "restricted";
  metadata: Record<string, unknown>;
}

interface Searched {
  query: string;
  options: Record<string, unknown> | undefined;
}

/** A brain's entries as the search reads them, keeping what it was asked. */
function reads(stored: Stored[], asked: Searched[] = []): SearchReads {
  return {
    hasEntityType: (type) =>
      ["post", "note", "shared-copy", "agent", "image"].includes(type),
    getEntityTypes: () => ["post", "note", "shared-copy", "agent", "image"],
    getEntityTypeConfig: (type) => ({
      classification: type === "agent" ? "system" : "content",
      ...(type === "image" && { binaryStorage: "data-url" }),
    }),
    search: async (request: EntitySearchRequest): Promise<SearchResult[]> => {
      asked.push({ query: request.query, options: { ...request.options } });
      const scope = request.options?.visibilityScope;
      return stored
        .filter(
          (entry) =>
            entry.visibility === "public" ||
            (scope === "shared" && entry.visibility === "shared"),
        )
        .map((entry, index) => ({
          entity: createTestEntity(entry.entityType, entry),
          score: 1 - index / 10,
          excerpt: `About ${entry.id}`,
        }));
    },
  };
}

const pages = (entry: {
  entityType: string;
  id: string;
}): string | undefined =>
  entry.entityType === "post"
    ? `https://yeehaa.io/essays/${entry.id}`
    : undefined;

const post: Stored = {
  entityType: "post",
  id: "tea",
  visibility: "public",
  metadata: { title: "Tea Ceremonies", status: "published" },
};
const note: Stored = {
  entityType: "note",
  id: "brewing",
  visibility: "shared",
  metadata: { title: "Brewing" },
};

describe("searching a brain's entries for any brain", () => {
  it("answers a public caller with public, published entries, each titled with its page and never its text", async () => {
    const asked: Searched[] = [];
    const answer = await searchEntries(
      reads([post, note], asked),
      "public",
      { op: "search", query: "tea", limit: 3 },
      pages,
    );
    expect(answer).toEqual({
      results: [
        {
          entityType: "post",
          id: "tea",
          title: "Tea Ceremonies",
          excerpt: "About tea",
          url: "https://yeehaa.io/essays/tea",
          score: 1,
        },
      ],
    });
    // The brain's own records, copies of other brains' entries and files
    // are left out; only what is published is searched.
    expect(asked).toEqual([
      {
        query: "tea",
        options: {
          limit: 3,
          excludeTypes: ["shared-copy", "agent", "image"],
          visibilityScope: "public",
          publishedOnly: true,
        },
      },
    ]);
  });

  it("answers a trusted caller with shared entries too, without a page when one has none", async () => {
    const answer = await searchEntries(
      reads([post, note]),
      "trusted",
      { op: "search", query: "tea" },
      pages,
    );
    expect(answer.results.map((entry) => [entry.id, entry.url])).toEqual([
      ["tea", "https://yeehaa.io/essays/tea"],
      ["brewing", undefined],
    ]);
  });

  it("answers a trusted caller only what anyone may see when it asks for that", async () => {
    const asked: Searched[] = [];
    await searchEntries(
      reads([post, note], asked),
      "trusted",
      { op: "search", query: "tea", publicOnly: true },
      pages,
    );
    expect(asked[0]?.options?.["visibilityScope"]).toBe("public");
    expect(asked[0]?.options?.["limit"]).toBe(10);
  });

  it("hands the search a vector it was sent beside the words, for the entity service to compare or set aside", async () => {
    const asked: Searched[] = [];
    const vector = {
      model: "openai:text-embedding-3-small",
      dimensions: 2,
      promptRevision: 0,
      values: [0.6, 0.8],
    };
    await searchEntries(
      reads([post], asked),
      "public",
      { op: "search", query: "tea", vector },
      pages,
    );
    expect(asked[0]?.query).toBe("tea");
    expect(asked[0]?.options?.["vector"]).toEqual(vector);
  });

  it("never answers an entry the search should have left out", async () => {
    const answer = await searchEntries(
      reads([
        { ...post, entityType: "agent", id: "yeehaa.io" },
        { ...post, entityType: "shared-copy", id: "copy" },
        { ...post, id: "board", visibility: "restricted" },
      ]),
      "trusted",
      { op: "search", query: "tea" },
      pages,
    );
    expect(answer.results).toEqual([]);
  });
});
