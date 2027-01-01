import { describe, expect, it } from "bun:test";
import {
  collectionMembersContract,
  collectionMembersRequestSchema,
  collectionMembersResponseSchema,
  collectionTypesContract,
  collectionTypesResponseSchema,
} from "../src/collection-members";

// A collection whose membership the brain works out, such as topics: Studio
// asks the plugin that owns it which types it answers for, and which entries
// belong to each of its collections.
describe("collection members", () => {
  it("collects the types each plugin answers for", () => {
    expect(collectionTypesContract.name).toBe("collections:types");
    expect(collectionTypesContract.delivery).toBe("collect");
    expect(collectionTypesResponseSchema.parse({ types: ["topic"] })).toEqual({
      types: ["topic"],
    });
  });

  it("asks for the members of some collections at the viewer's visibility", () => {
    expect(collectionMembersContract.name).toBe("collections:members");
    expect(collectionMembersContract.delivery).toBe("collect");
    const request = {
      entityType: "topic",
      ids: ["ecosystems"],
      memberTypes: ["post", "note"],
      visibilityScope: "shared" as const,
    };
    expect(collectionMembersRequestSchema.parse(request)).toEqual(request);
    const page = { offset: 1000, limit: 50 };
    expect(
      collectionMembersRequestSchema.parse({ ...request, page }).page,
    ).toEqual(page);
    expect(() =>
      collectionMembersRequestSchema.parse({
        ...request,
        ids: Array(201).fill("topic"),
      }),
    ).toThrow();
    for (const invalid of [
      { offset: -1, limit: 50 },
      { offset: 1.5, limit: 10 },
      { offset: 0, limit: 0 },
      { offset: 0, limit: 101 },
    ])
      expect(() =>
        collectionMembersRequestSchema.parse({ ...request, page: invalid }),
      ).toThrow();
  });

  it("answers each collection with its members, or nothing for a type it does not own", () => {
    const answer = {
      collections: [
        {
          id: "ecosystems",
          counts: [{ entityType: "post", count: 1001 }],
          members: [{ entityType: "post", id: "foam" }],
        },
      ],
    };
    expect(collectionMembersResponseSchema.parse(answer)).toEqual(answer);
    expect(collectionMembersResponseSchema.parse({ collections: [] })).toEqual({
      collections: [],
    });
    expect(() =>
      collectionMembersResponseSchema.parse({
        collections: [
          {
            id: "ecosystems",
            counts: [{ entityType: "post", count: 101 }],
            members: Array(101).fill({ entityType: "post", id: "foam" }),
          },
        ],
      }),
    ).toThrow();
  });
});
