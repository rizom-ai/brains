import { createTestEntity } from "@brains/entity-service/test";
import { describe, it, expect, mock, spyOn } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import {
  removeOrphanedEntities,
  type CleanupPipelineDeps,
} from "../src/lib/cleanup-pipeline";
import type { BaseEntity } from "@brains/plugins";
import { EntityPlacementError } from "../src/lib/entity-placement-error";

function createMockDeps(
  overrides: Partial<{
    entities: Record<string, BaseEntity[]>;
    existingFiles: Set<string>;
    deleteOnFileRemoval: boolean;
    /** Ids of entities sync never wrote or read a file for. */
    neverSynced: Set<string>;
  }> = {},
): CleanupPipelineDeps {
  const entities = overrides.entities ?? {};
  const existingFiles = overrides.existingFiles ?? new Set<string>();
  const deleteOnFileRemoval = overrides.deleteOnFileRemoval ?? true;
  const neverSynced = overrides.neverSynced ?? new Set<string>();

  return {
    entityService: {
      getEntityTypes: () => Object.keys(entities),
      listEntities: mock(
        async (request: {
          entityType: string;
          options?: { limit?: number; offset?: number };
        }) => {
          const offset = request.options?.offset ?? 0;
          const limit = request.options?.limit ?? Number.POSITIVE_INFINITY;
          return (entities[request.entityType] ?? []).slice(
            offset,
            offset + limit,
          );
        },
      ),
      deleteEntity: mock(async () => true),
    },
    logger: createSilentLogger(),
    fileOperations: {
      assertEntityPlacement: (): void => {},
      getEntityFileCandidates: (entity: BaseEntity) => [
        `/data/${entity.entityType}/${entity.id}.md`,
      ],
      fileExists: (filePath: string) =>
        Promise.resolve(existingFiles.has(filePath)),
      hasNoFileToWrite: (entity: BaseEntity) => entity.content === "",
    },
    // Every other entity had a file: sync recorded the version it held.
    syncedVersion: mock(async (_entityType: string, id: string) =>
      neverSynced.has(id) ? undefined : `synced-${id}`,
    ),
    deleteOnFileRemoval,
  };
}

describe("removeOrphanedEntities", () => {
  it("checks every entity of a type, past the first page", async () => {
    const sections = Array.from({ length: 1_005 }, (_, index) =>
      createTestEntity("book-section", { id: `section-${index}` }),
    );
    const orphan = sections[1_003];
    if (!orphan) throw new Error("Expected the orphan fixture");
    const deps = createMockDeps({
      entities: { "book-section": sections },
      existingFiles: new Set(
        sections
          .filter((section) => section !== orphan)
          .map((section) => `/data/book-section/${section.id}.md`),
      ),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(1);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "book-section", id: orphan.id }),
    );
  });

  it("keeps a refused entity even when its diagnostic file is missing", async () => {
    const entity = createTestEntity("note", { id: "book:intro" });
    const deps = createMockDeps({ entities: { note: [entity] } });
    deps.fileOperations.fileExists = mock(async () => false);
    deps.fileOperations.assertEntityPlacement = (): never => {
      throw new EntityPlacementError("note", entity.id, "book/intro.md", {
        entityType: "book",
        id: "intro",
      });
    };
    const result = await removeOrphanedEntities(deps);
    expect(result.deleted).toBe(0);
    expect(deps.fileOperations.fileExists).not.toHaveBeenCalled();
    expect(deps.entityService.deleteEntity).not.toHaveBeenCalled();
  });
  it("should delete DB entities whose files no longer exist on disk", async () => {
    const orphan = createTestEntity("social-post", { id: "deleted-post" });
    const deps = createMockDeps({
      entities: { "social-post": [orphan] },
      existingFiles: new Set(), // no files on disk
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(1);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith({
      entityType: "social-post",
      id: "deleted-post",
      options: {
        persistenceOrigin: "directory-sync",
        expectedContentHash: "synced-deleted-post",
      },
    });
  });

  it("should not delete entities that still have files on disk", async () => {
    const existing = createTestEntity("social-post", { id: "existing-post" });
    const deps = createMockDeps({
      entities: { "social-post": [existing] },
      existingFiles: new Set(["/data/social-post/existing-post.md"]),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(0);
    expect(deps.entityService.deleteEntity).not.toHaveBeenCalled();
  });

  it("keeps an entity that never had a file: one created while the scan runs", async () => {
    const created = createTestEntity("note", { id: "just-created" });
    const removed = createTestEntity("note", { id: "file-removed" });
    const deps = createMockDeps({
      entities: { note: [created, removed] },
      existingFiles: new Set(),
      neverSynced: new Set(["just-created"]),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(1);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledTimes(1);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "note", id: "file-removed" }),
    );
  });

  it("keeps an entity that has no file to write: a placeholder without bytes", async () => {
    const failed = createTestEntity("image", { id: "failed", content: "" });
    const deps = createMockDeps({
      entities: { image: [failed] },
      existingFiles: new Set(),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(0);
    expect(deps.entityService.deleteEntity).not.toHaveBeenCalled();
  });

  it("deletes every database entity absent from authoritative Git files", async () => {
    const derivedSkill = createTestEntity("skill", {
      id: "organize-personal-knowledge",
    });
    const authoredSkill = createTestEntity("skill", {
      id: "clarify-agent-positioning",
    });
    const deps = createMockDeps({
      entities: { skill: [derivedSkill, authoredSkill] },
      existingFiles: new Set(),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(2);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledTimes(2);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith({
      entityType: "skill",
      id: "organize-personal-knowledge",
      options: {
        persistenceOrigin: "directory-sync",
        expectedContentHash: "synced-organize-personal-knowledge",
      },
    });
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith({
      entityType: "skill",
      id: "clarify-agent-positioning",
      options: {
        persistenceOrigin: "directory-sync",
        expectedContentHash: "synced-clarify-agent-positioning",
      },
    });
  });

  it("should skip cleanup when deleteOnFileRemoval is false", async () => {
    const orphan = createTestEntity("social-post", { id: "orphan" });
    const deps = createMockDeps({
      entities: { "social-post": [orphan] },
      existingFiles: new Set(), // file missing
      deleteOnFileRemoval: false,
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(0);
    expect(deps.entityService.deleteEntity).not.toHaveBeenCalled();
  });

  it("should handle multiple entity types", async () => {
    const orphanPost = createTestEntity("social-post", { id: "old-post" });
    const orphanBlog = createTestEntity("blog-post", { id: "old-blog" });
    const survivingPost = createTestEntity("social-post", {
      id: "surviving-post",
    });

    const deps = createMockDeps({
      entities: {
        "social-post": [orphanPost, survivingPost],
        "blog-post": [orphanBlog],
      },
      existingFiles: new Set(["/data/social-post/surviving-post.md"]),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(2);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledTimes(2);
  });

  it("should report errors when deletion fails", async () => {
    const orphan = createTestEntity("social-post", { id: "fail-delete" });
    const deps = createMockDeps({
      entities: { "social-post": [orphan] },
      existingFiles: new Set(),
    });

    spyOn(deps.entityService, "deleteEntity").mockRejectedValue(
      new Error("DB connection lost"),
    );

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.entityId).toBe("fail-delete");
    expect(result.errors[0]?.error).toContain("DB connection lost");
  });

  it("should list entities across all visibility tiers (sync is system-internal)", async () => {
    const orphan = createTestEntity("social-post", { id: "deleted-post" });
    const deps = createMockDeps({
      entities: { "social-post": [orphan] },
      existingFiles: new Set(),
    });

    await removeOrphanedEntities(deps);

    expect(deps.entityService.listEntities).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: "social-post",
        options: expect.objectContaining({
          filter: expect.objectContaining({
            visibilityScope: "restricted",
          }),
        }),
      }),
    );
  });

  it("should use configured entityTypes when provided", async () => {
    const post = createTestEntity("social-post", { id: "post-1" });
    const blog = createTestEntity("blog-post", { id: "blog-1" });

    const deps = createMockDeps({
      entities: {
        "social-post": [post],
        "blog-post": [blog],
      },
      existingFiles: new Set(), // both orphaned
    });
    // Override to only sync social-post
    deps.entityTypes = ["social-post"];

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(1);
    expect(deps.entityService.deleteEntity).toHaveBeenCalledWith({
      entityType: "social-post",
      id: "post-1",
      options: {
        persistenceOrigin: "directory-sync",
        expectedContentHash: "synced-post-1",
      },
    });
    // blog-post should not be touched
    expect(deps.entityService.listEntities).not.toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "blog-post" }),
    );
  });
});

describe("quarantined files", () => {
  it("keeps entities whose files were quarantined rather than deleted", async () => {
    const quarantined = createTestEntity("mail-item", { id: "mail-1" });
    const deps = createMockDeps({
      entities: { "mail-item": [quarantined] },
      // Quarantine renamed the entity file; its .invalid marker remains.
      existingFiles: new Set(["/data/mail-item/mail-1.md.invalid"]),
    });

    const result = await removeOrphanedEntities(deps);

    expect(result.deleted).toBe(0);
    expect(deps.entityService.deleteEntity).not.toHaveBeenCalled();
  });
});
