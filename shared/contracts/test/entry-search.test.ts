import { describe, expect, it } from "bun:test";
import {
  a2aEntrySearchContract,
  entitySharingRequestSchema,
  entrySearchAcrossBrainsContract,
} from "../src";

describe("searching another brain's entries", () => {
  it("asks with the words typed and how many, never more than ten", () => {
    expect(
      entitySharingRequestSchema.parse({
        op: "search",
        query: "tea ceremonies",
        limit: 5,
      }),
    ).toEqual({ op: "search", query: "tea ceremonies", limit: 5 });
    expect(
      entitySharingRequestSchema.safeParse({ op: "search", query: "" }).success,
    ).toBe(false);
    expect(
      entitySharingRequestSchema.safeParse({
        op: "search",
        query: "x".repeat(501),
      }).success,
    ).toBe(false);
    expect(
      entitySharingRequestSchema.safeParse({
        op: "search",
        query: "tea",
        limit: 11,
      }).success,
    ).toBe(false);
  });

  it("hears what a brain found, a miss, or why it was not searched, busy with when to ask again", () => {
    const { response } = a2aEntrySearchContract;
    expect(
      response.parse({
        status: "found",
        results: [
          {
            entityType: "post",
            id: "tea",
            title: "Tea",
            excerpt: "Steep it",
            url: "https://yeehaa.io/essays/tea",
            score: 0.9,
          },
        ],
      }),
    ).toEqual({
      status: "found",
      results: [
        {
          entityType: "post",
          id: "tea",
          title: "Tea",
          excerpt: "Steep it",
          url: "https://yeehaa.io/essays/tea",
          score: 0.9,
        },
      ],
    });
    expect(
      response.parse({
        status: "refused",
        code: "busy",
        error: "yeehaa.io is busy",
        retryAfterSeconds: 600,
      }),
    ).toEqual({
      status: "refused",
      code: "busy",
      error: "yeehaa.io is busy",
      retryAfterSeconds: 600,
    });
    expect(
      a2aEntrySearchContract.schema.parse({ brain: "yeehaa.io", query: "tea" }),
    ).toEqual({ brain: "yeehaa.io", query: "tea" });
  });

  it("asks every connected brain, or the ones named, and hears each one's results by address", () => {
    expect(
      entrySearchAcrossBrainsContract.schema.parse({
        query: "tea",
        brains: "all",
        userPermissionLevel: "trusted",
      }),
    ).toEqual({ query: "tea", brains: "all", userPermissionLevel: "trusted" });
    expect(
      entrySearchAcrossBrainsContract.schema.parse({
        query: "tea",
        brains: ["yeehaa.io"],
        limit: 3,
        userPermissionLevel: "public",
      }).brains,
    ).toEqual(["yeehaa.io"]);
    expect(
      entrySearchAcrossBrainsContract.response.parse({
        others: [
          {
            brain: "yeehaa.io",
            results: [
              { address: "@yeehaa.io/post/tea", title: "Tea", score: 0.9 },
            ],
          },
        ],
        notAnswering: ["slow.example"],
        busy: [],
      }).others[0]?.results[0]?.address,
    ).toBe("@yeehaa.io/post/tea");
  });
});

describe("searching another brain by meaning", () => {
  const vector = {
    model: "openai:text-embedding-3-small",
    dimensions: 3,
    promptRevision: 0,
    values: [0.1, -0.2, 0.3],
  };

  it("carries the query's vector with the model that made it, beside the words", () => {
    expect(
      entitySharingRequestSchema.parse({ op: "search", query: "tea", vector }),
    ).toEqual({ op: "search", query: "tea", vector });
    expect(
      a2aEntrySearchContract.schema.parse({
        brain: "yeehaa.io",
        query: "tea",
        vector,
      }),
    ).toEqual({ brain: "yeehaa.io", query: "tea", vector });
  });

  it("drops a vector it cannot read and keeps the words", () => {
    const unreadable = [
      { ...vector, values: [0.1, 0.2] },
      { ...vector, values: [0.1, Number.POSITIVE_INFINITY, 0.3] },
      { ...vector, values: [0.1, Number.NaN, 0.3] },
      { ...vector, model: "" },
      { ...vector, dimensions: 0, values: [] },
      "AAAA",
    ];
    expect(
      unreadable.map((bad) =>
        entitySharingRequestSchema.parse({
          op: "search",
          query: "tea",
          vector: bad,
        }),
      ),
    ).toEqual(unreadable.map(() => ({ op: "search", query: "tea" })));
  });
});
