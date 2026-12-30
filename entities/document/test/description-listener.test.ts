import { describe, expect, it } from "bun:test";
import type { BaseEntity } from "@brains/plugins";
import {
  handleDocumentChange,
  handleFileTextRead,
  queueUndescribedDocuments,
  type DescriptionDeps,
} from "../src/lib/description-listener";

const pdf = { mimeType: "application/pdf", filename: "survey.pdf" };

function document(id: string, metadata: Record<string, unknown>): BaseEntity {
  return {
    id,
    entityType: "document",
    content: "asset://sha256/" + "a".repeat(64),
    contentHash: "hash",
    created: "2026-11-30T00:00:00.000Z",
    updated: "2026-11-30T00:00:00.000Z",
    visibility: "public",
    metadata: { ...pdf, ...metadata },
  };
}

function deps(
  options: {
    stored?: BaseEntity[];
    withText?: string[];
    /** Metadata someone else stores right before the first write. */
    meanwhile?: Record<string, unknown>;
  } = {},
): DescriptionDeps & { queued: string[]; updated: BaseEntity[] } {
  const queued: string[] = [];
  const updated: BaseEntity[] = [];
  let stored = options.stored ?? [];
  let { meanwhile } = options;
  return {
    queued,
    updated,
    readStored: async (id) => stored.find((entity) => entity.id === id) ?? null,
    listAll: async () => stored,
    hasText: async (entity) => (options.withText ?? []).includes(entity.id),
    update: async (
      entity,
      expectedContentHash,
    ): Promise<{ skipReason?: "content-conflict" }> => {
      if (meanwhile) {
        const metadata = meanwhile;
        meanwhile = undefined;
        stored = stored.map((held) =>
          held.id === entity.id
            ? { ...held, metadata, contentHash: "newer" }
            : held,
        );
      }
      const now = stored.find((held) => held.id === entity.id);
      if (now?.contentHash !== expectedContentHash) {
        return { skipReason: "content-conflict" };
      }
      updated.push(entity);
      return {};
    },
    enqueueDescribe: async (id): Promise<void> => {
      queued.push(id);
    },
  };
}

describe("a document's file read", () => {
  it("queues its description", async () => {
    const d = deps({ stored: [document("survey", { origin: "uploaded" })] });

    await handleFileTextRead(d, { entityType: "document", entityId: "survey" });

    expect(d.queued).toEqual(["survey"]);
  });

  it("queues none when its owner wrote one, or for another type", async () => {
    const d = deps({
      stored: [
        document("survey", { description: "Ours", descriptionSource: "owner" }),
      ],
    });

    await handleFileTextRead(d, { entityType: "document", entityId: "survey" });
    await handleFileTextRead(d, { entityType: "note", entityId: "survey" });

    expect(d.queued).toEqual([]);
  });
});

describe("a document change", () => {
  it("makes a rewritten description the owner's", async () => {
    const edited = document("survey", {
      description: "Our survey of the harbor",
      descriptionSource: "generated",
    });
    const d = deps({ stored: [edited] });

    await handleDocumentChange(d, {
      entityType: "document",
      entityId: "survey",
      entity: edited,
      previousMetadata: {
        ...pdf,
        description: "Soundings of the harbor mouth.",
        descriptionSource: "generated",
      },
      actor: { kind: "user", userId: "owner" },
    });

    expect(d.updated.map((entity) => entity.metadata)).toEqual([
      expect.objectContaining({
        description: "Our survey of the harbor",
        descriptionSource: "owner",
      }),
    ]);
  });

  it("keeps what changed right before the write", async () => {
    const edited = document("survey", {
      description: "Our survey of the harbor",
      descriptionSource: "generated",
    });
    const change = {
      entityType: "document",
      entityId: "survey",
      entity: edited,
      previousMetadata: { ...edited.metadata, description: "Soundings." },
    };
    const retitled = { ...edited.metadata, title: "Harbor survey" };
    const renamed = deps({ stored: [edited], meanwhile: retitled });
    const rewritten = deps({
      stored: [edited],
      meanwhile: { ...edited.metadata, description: "Another one" },
    });

    await handleDocumentChange(renamed, change);
    await handleDocumentChange(rewritten, change);

    expect(renamed.updated.map((entity) => entity.metadata)).toEqual([
      { ...retitled, descriptionSource: "owner" },
    ]);
    expect(rewritten.updated).toEqual([]);
  });

  it("leaves the brain's own description and an unchanged one alone", async () => {
    const generated = document("survey", {
      description: "Soundings of the harbor mouth.",
      descriptionSource: "generated",
    });
    const d = deps({ stored: [generated] });

    // The describe job writes it: the source changes with it.
    await handleDocumentChange(d, {
      entityType: "document",
      entityId: "survey",
      entity: generated,
      previousMetadata: { ...pdf },
    });
    // A title edit leaves it as it was.
    await handleDocumentChange(d, {
      entityType: "document",
      entityId: "survey",
      entity: generated,
      previousMetadata: { ...generated.metadata, title: "Old" },
    });
    // A service's write is never the owner's edit.
    await handleDocumentChange(d, {
      entityType: "document",
      entityId: "survey",
      entity: generated,
      previousMetadata: {
        ...pdf,
        description: "Before",
        descriptionSource: "generated",
      },
      actor: { kind: "service", serviceId: "document-description" },
    });

    expect(d.updated).toEqual([]);
  });
});

describe("startup", () => {
  it("describes each uploaded document with text and no description", async () => {
    const d = deps({
      stored: [
        document("read", { origin: "uploaded" }),
        document("scanned", { origin: "uploaded" }),
        document("described", { origin: "uploaded", description: "Done" }),
        document("rendered", {
          sourceEntityType: "post",
          sourceEntityId: "launch",
        }),
      ],
      withText: ["read", "described", "rendered"],
    });

    await queueUndescribedDocuments(d);

    expect(d.queued).toEqual(["read"]);
  });
});
