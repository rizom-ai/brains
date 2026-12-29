import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/entity-service";
import { resolveEntry } from "../src/entity-sharing";

type EntryReads = Parameters<typeof resolveEntry>[0];

interface Stored {
  entityType: string;
  id: string;
  visibility: "public" | "shared" | "restricted";
  metadata: Record<string, unknown>;
}

/** A brain's entries as the resolver reads them. */
function reads(stored: Stored[]): EntryReads {
  return {
    hasEntityType: (type) =>
      ["post", "note", "shared-copy", "agent"].includes(type),
    getEntityTypeConfig: (type) => ({
      classification: type === "agent" ? "system" : "content",
    }),
    getEntity: async (request: {
      entityType: string;
      id: string;
      visibilityScope?: unknown;
    }): Promise<BaseEntity | null> => {
      const entry = stored.find(
        (each) =>
          each.entityType === request.entityType &&
          each.id === request.id &&
          (request.visibilityScope !== "public" ||
            each.visibility === "public"),
      );
      return entry ? createTestEntity(entry.entityType, entry) : null;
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
  id: "scale",
  visibility: "public",
  metadata: {
    title: "Scale Without a Center",
    excerpt: "On growing without a hub.",
    publishedAt: "2026-11-01T00:00:00.000Z",
    status: "published",
  },
};

describe("resolving an entry for any brain", () => {
  it("answers a public entry with its title and page, never its text", async () => {
    expect(
      await resolveEntry(
        reads([post]),
        { op: "resolve", entityType: "post", id: "scale" },
        pages,
      ),
    ).toEqual({
      entityType: "post",
      id: "scale",
      title: "Scale Without a Center",
      url: "https://yeehaa.io/essays/scale",
      summary: "On growing without a hub.",
      publishedAt: "2026-11-01T00:00:00.000Z",
    });
  });

  it("answers nothing for an entry not public, one with no page, or the brain's own records", async () => {
    const stored: Stored[] = [
      { ...post, id: "shared", visibility: "shared" },
      { ...post, entityType: "note", id: "tea" },
      { ...post, entityType: "agent", id: "yeehaa.io" },
      { ...post, entityType: "shared-copy", id: "copy" },
    ];
    const asked = async (entityType: string, id: string): Promise<unknown> =>
      resolveEntry(
        reads(stored),
        { op: "resolve", entityType, id },
        (entry) => `https://yeehaa.io/${entry.entityType}/${entry.id}`,
      );
    expect(await asked("post", "shared")).toBeUndefined();
    expect(await asked("agent", "yeehaa.io")).toBeUndefined();
    expect(await asked("shared-copy", "copy")).toBeUndefined();
    expect(await asked("post", "missing")).toBeUndefined();
    expect(
      await resolveEntry(
        reads(stored),
        { op: "resolve", entityType: "note", id: "tea" },
        pages,
      ),
    ).toBeUndefined();
  });
});

describe("resolving a shared entry for a brain this one trusts", () => {
  const shared: Stored = {
    entityType: "note",
    id: "pricing",
    visibility: "shared",
    metadata: { title: "Pricing" },
  };
  const sign = async (
    statement: string,
  ): Promise<{ keyId: string; signature: string }> => ({
    keyId: "https://yeehaa.io/.well-known/jwks.json#k1",
    signature: `signed:${statement.length}`,
  });
  const asked = { op: "resolve", entityType: "note", id: "pricing" } as const;

  it("answers a trusted caller that asks for shared entries with the signed document, as get does", async () => {
    const answer = await resolveEntry(
      reads([shared]),
      { ...asked, shared: true },
      pages,
      { callerPermissionLevel: "trusted", sign },
    );

    expect(answer).toMatchObject({
      entityType: "note",
      id: "pricing",
      markdown: expect.any(String),
      contentHash: expect.any(String),
      attestation: {
        keyId: "https://yeehaa.io/.well-known/jwks.json#k1",
        signature: expect.stringMatching(/^signed:/),
      },
    });
  });

  it("answers nothing to a caller it does not trust, or one that does not ask for shared entries", async () => {
    expect(
      await resolveEntry(reads([shared]), { ...asked, shared: true }, pages, {
        callerPermissionLevel: "public",
        sign,
      }),
    ).toBeUndefined();
    // A brain from before asks without `shared`, and gets what it always got.
    expect(
      await resolveEntry(reads([shared]), asked, pages, {
        callerPermissionLevel: "trusted",
        sign,
      }),
    ).toBeUndefined();
  });

  it("still answers a public entry with its title and page", async () => {
    expect(
      await resolveEntry(
        reads([post]),
        { op: "resolve", entityType: "post", id: "scale", shared: true },
        pages,
        { callerPermissionLevel: "trusted", sign },
      ),
    ).toMatchObject({ title: "Scale Without a Center" });
  });
});
