import {
  createMockEntityService,
  createTestEntity,
} from "@brains/entity-service/test";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createSilentLogger } from "@brains/test-utils";
import { DirectorySync } from "../src/lib/directory-sync";
import { drainDurableEntityExports } from "../src/lib/durable-entity-export";
import {
  deleteBatchStateOf,
  memoryPendingDeletes,
} from "../src/lib/pending-delete-registry";
import { TINY_PDF_BYTES } from "./fixtures";

describe("pending pull deletions", () => {
  let testDir: string;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "pending-pull-delete-"));
  });

  afterEach(() => {
    if (existsSync(testDir)) rmSync(testDir, { recursive: true, force: true });
  });

  function createDirectorySync(deleteOnFileRemoval = true): DirectorySync {
    return new DirectorySync({
      syncPath: testDir,
      deleteOnFileRemoval,
      entityService: createMockEntityService({
        entityTypes: ["note", "document"],
      }),
      logger: createSilentLogger("pending-pull-delete"),
    });
  }

  it("tracks a missing pulled path until its entity delete completes", async () => {
    const directorySync = createDirectorySync();

    await directorySync.recordPendingPullDeletes(
      ["remote-deleted.md"],
      "pull-batch",
    );

    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeDefined();
    await directorySync.completePendingDelete(
      "note",
      "remote-deleted",
      join(testDir, "different.md"),
    );
    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeDefined();
    await directorySync.completePendingDelete(
      "note",
      "remote-deleted",
      join(testDir, "remote-deleted.md"),
    );
    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });

  it("tracks a remote deletion even if a late export recreated the file", async () => {
    writeFileSync(join(testDir, "resurrected.md"), "late export");
    const directorySync = createDirectorySync();

    await directorySync.recordPendingPullDeletes(
      ["resurrected.md"],
      "pull-batch",
    );

    expect(
      await directorySync.pendingDelete("note", "resurrected"),
    ).toBeDefined();
  });

  it("does not treat a sidecar-only deletion as an entity deletion", async () => {
    mkdirSync(join(testDir, "document"), { recursive: true });
    writeFileSync(join(testDir, "document", "kept.pdf"), TINY_PDF_BYTES);
    const directorySync = createDirectorySync();

    await directorySync.recordPendingPullDeletes(
      ["document/kept.pdf.meta.json"],
      "pull-batch",
    );

    expect(
      await directorySync.pendingDelete("document", "kept"),
    ).toBeUndefined();
  });

  it("clears a pending pull deletion after initial-sync cleanup", async () => {
    const entityService = createMockEntityService({ entityTypes: ["note"] });
    const deleted = createTestEntity("note", { id: "remote-deleted" });
    spyOn(entityService, "listEntities").mockResolvedValue([deleted]);
    spyOn(entityService, "deleteEntity").mockResolvedValue(true);
    const directorySync = new DirectorySync({
      syncPath: testDir,
      entityService,
      logger: createSilentLogger("pending-pull-cleanup"),
    });
    await directorySync.recordPendingPullDeletes(
      ["remote-deleted.md"],
      "pull-batch",
    );

    await directorySync.removeOrphanedEntities();

    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });

  it("does not retain pull deletions when entity removal is disabled", async () => {
    const directorySync = createDirectorySync(false);

    await directorySync.recordPendingPullDeletes(
      ["remote-deleted.md"],
      "pull-batch",
    );

    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });
});

describe("a pending pull deletion and its delete job", () => {
  const hour = 60 * 60 * 1000;
  const target = {
    entityType: "note",
    entityId: "remote-deleted",
    filePath: "/sync/note/remote-deleted.md",
  };

  it("holds the entity's exports while its delete job waits, however long", async () => {
    let now = 1_000;
    const registry = memoryPendingDeletes(
      () => now,
      async () => "queued",
    );
    await registry.record(target, "batch-1");
    // The delete job waits past an hour: the worker was down, or the queue long.
    now += 2 * hour;
    const original = createTestEntity("note", {
      id: target.entityId,
      created: new Date(0).toISOString(),
    });
    const written: string[] = [];

    await drainDurableEntityExports({
      listPendingEntityExports: async () => [
        {
          entityType: "note",
          entityId: target.entityId,
          operation: "upsert",
          revision: "revision-1",
          markedAt: now,
        },
      ],
      getEntity: async () => original,
      writeEntity: async (entity): Promise<void> => {
        written.push(entity.id);
      },
      deleteEntityFile: async (): Promise<void> => {},
      pendingRemoteDelete: (entityType, entityId) =>
        registry.get(entityType, entityId),
      completeRemoteDelete: (pending): Promise<void> =>
        registry.complete(
          pending.entityType,
          pending.entityId,
          pending.filePath,
        ),
      acknowledgeEntityExports: async ({ intents }) => intents.length,
    });

    expect(written).toEqual([]);
    expect(await registry.get("note", target.entityId)).toBeDefined();
  });

  it("ends once its delete job has ended, completed or failed", async () => {
    const registry = memoryPendingDeletes(Date.now, async () => "ended");
    await registry.record(target, "batch-1");

    expect(await registry.get("note", target.entityId)).toBeUndefined();
  });

  it("waits for its batch to be queued, and ends when none ever was", async () => {
    let now = 1_000;
    const registry = memoryPendingDeletes(
      () => now,
      async () => "absent",
    );
    await registry.record(target, "batch-never-queued");

    expect(await registry.get("note", target.entityId)).toBeDefined();
    now += 2 * hour;
    expect(await registry.get("note", target.entityId)).toBeUndefined();
  });
});

describe("a delete batch's state, as the job queue reports it", () => {
  it.each([
    ["pending", "queued"],
    ["processing", "queued"],
    ["completed", "ended"],
    ["failed", "ended"],
  ] as const)("reads a %s batch as %s", async (status, state) => {
    const lookup = deleteBatchStateOf({
      getBatchStatus: async () => ({ status }),
    });
    expect(await lookup("batch-1")).toBe(state);
  });

  it("reads a batch the queue does not hold as absent", async () => {
    const lookup = deleteBatchStateOf({ getBatchStatus: async () => null });
    expect(await lookup("batch-1")).toBe("absent");
  });
});
