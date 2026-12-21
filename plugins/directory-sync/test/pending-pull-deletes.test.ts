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
import {
  memoryPendingDeletes,
  PENDING_DELETE_LIFETIME_MS,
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

    await directorySync.recordPendingPullDeletes(["remote-deleted.md"]);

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

    await directorySync.recordPendingPullDeletes(["resurrected.md"]);

    expect(
      await directorySync.pendingDelete("note", "resurrected"),
    ).toBeDefined();
  });

  it("does not treat a sidecar-only deletion as an entity deletion", async () => {
    mkdirSync(join(testDir, "document"), { recursive: true });
    writeFileSync(join(testDir, "document", "kept.pdf"), TINY_PDF_BYTES);
    const directorySync = createDirectorySync();

    await directorySync.recordPendingPullDeletes([
      "document/kept.pdf.meta.json",
    ]);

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
    await directorySync.recordPendingPullDeletes(["remote-deleted.md"]);

    await directorySync.removeOrphanedEntities();

    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });

  it("does not retain pull deletions when entity removal is disabled", async () => {
    const directorySync = createDirectorySync(false);

    await directorySync.recordPendingPullDeletes(["remote-deleted.md"]);

    expect(
      await directorySync.pendingDelete("note", "remote-deleted"),
    ).toBeUndefined();
  });
});

describe("pending pull deletions over time", () => {
  it("lapses once its lifetime is over, so a lost completion cannot hold exports back", async () => {
    let now = 1_000;
    const registry = memoryPendingDeletes(() => now);
    const target = {
      entityType: "note",
      entityId: "remote-deleted",
      filePath: "/sync/note/remote-deleted.md",
    };
    await registry.record(target);

    now += PENDING_DELETE_LIFETIME_MS - 1;
    expect(await registry.get("note", "remote-deleted")).toEqual({
      ...target,
      recordedAt: 1_000,
    });
    now += 1;
    expect(await registry.get("note", "remote-deleted")).toBeUndefined();
  });
});
