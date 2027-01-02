/**
 * Shared test fixtures and helpers for directory-sync tests.
 *
 * Consolidates duplicated mock objects, adapters, and constants
 * used across multiple test files.
 */
import { mock } from "bun:test";
import type { BaseEntity } from "@brains/plugins/test";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  emptyFrontmatterSchema,
} from "@brains/plugins/test";
import type {
  GitReconciliationCheckpoint,
  GitReconciliationDelta,
  IDirectorySync,
  IGitSync,
  ImportResult,
  ExportResult,
  RawEntity,
} from "../src/types";
import type { BatchResult } from "../src/lib/batch-operations";

// ---------------------------------------------------------------------------
// PNG test data
// ---------------------------------------------------------------------------

/** Base64-encoded 1x1 pixel PNG. */
export const TINY_PNG_BASE64: string =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** 1x1 pixel PNG as raw bytes. */
export const TINY_PNG_BYTES: Buffer = Buffer.from(TINY_PNG_BASE64, "base64");

/** 1x1 pixel PNG as a data URL (used by image entity content). */
export const TINY_PNG_DATA_URL: string = `data:image/png;base64,${TINY_PNG_BASE64}`;

// ---------------------------------------------------------------------------
// PDF test data
// ---------------------------------------------------------------------------

/** Minimal PDF-like bytes for directory sync roundtrip tests. */
export const TINY_PDF_BASE64: string = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n",
).toString("base64");

/** Minimal PDF-like content as raw bytes. */
export const TINY_PDF_BYTES: Buffer = Buffer.from(TINY_PDF_BASE64, "base64");

/** Minimal PDF-like content as a data URL (used by document entity content). */
export const TINY_PDF_DATA_URL: string = `data:application/pdf;base64,${TINY_PDF_BASE64}`;

// ---------------------------------------------------------------------------
// Empty result factories
// ---------------------------------------------------------------------------

export function emptyImportResult(
  overrides: Partial<ImportResult> = {},
): ImportResult {
  return {
    imported: 0,
    skipped: 0,
    failed: 0,
    quarantined: 0,
    quarantinedFiles: [],
    errors: [],
    issues: [],
    jobIds: [],
    ...overrides,
  };
}

export function emptyExportResult(
  overrides: Partial<ExportResult> = {},
): ExportResult {
  return {
    exported: 0,
    failed: 0,
    errors: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// MockEntityAdapter – minimal adapter for test harness registration
// ---------------------------------------------------------------------------

export class MockEntityAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType = "note") {
    super({
      entityType,
      purpose: "Test entity for unit tests.",
      schema: baseEntitySchema,
      frontmatterSchema: emptyFrontmatterSchema,
    });
  }

  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown };
  }
}

// ---------------------------------------------------------------------------
// Mock IDirectorySync – used by job handler tests
// ---------------------------------------------------------------------------

export function createMockDirectorySync(
  overrides: Partial<IDirectorySync> = {},
): IDirectorySync {
  const base: IDirectorySync = {
    initialize: mock(async () => {}),
    initializeDirectory: mock(async () => {}),
    setJobQueueCallback: mock(() => {}),
    sync: mock(async () => ({
      export: emptyExportResult(),
      import: emptyImportResult(),
      duration: 0,
    })),
    processEntityExport: mock(async () => ({ success: true })),
    deleteForRemovedFile: mock(async () => "deleted" as const),
    recordPullConflicts: mock(async () => []),
    exportEntities: mock(async () => emptyExportResult()),
    importEntitiesWithProgress: mock(async () => emptyImportResult()),
    exportEntitiesWithProgress: mock(async () => emptyExportResult()),
    importEntities: mock(async () => emptyImportResult()),
    removeOrphanedEntities: mock(async () => ({ deleted: 0, errors: [] })),
    fileOps: {
      isEntityFile: mock(() => true),
      getAllSyncFiles: mock(async () => []),
      readStoredText: mock(async () => ""),
      readEntity: mock(async (): Promise<RawEntity> => ({
        entityType: "topic",
        id: "test",
        content: "",
        created: new Date(0),
        updated: new Date(0),
      })),
      parseEntityFromPath: mock(() => ({ entityType: "topic", id: "test" })),
      fileExists: mock(async () => false),
      refuseLinks: mock(async () => {}),
      getEntityDeletePaths: mock((): string[] => []),
    },
    shouldDeleteOnFileRemoval: true,
    getAllMarkdownFiles: mock(async () => []),
    ensureDirectoryStructure: mock(async () => {}),
    getStatus: mock(async () => ({
      syncPath: "/tmp/test",
      exists: true,
      watching: false,
      files: [],
      stats: { totalFiles: 0, byEntityType: {} },
    })),
    queueSyncBatch: mock(async (): Promise<BatchResult | null> => null),
    startWatching: mock(async () => {}),
    stopWatching: mock(() => Promise.resolve()),
    ignorePulledWatchPaths: mock(() => {}),
    withoutStoredEchoes: mock(async (paths: string[]) => paths),
    settleRenames: mock(async () => []),
    settleMovedFiles: mock(async () => {}),
    recordPendingPullDeletes: mock(async () => {}),
    pendingDelete: mock(async () => undefined),
    completePendingDelete: mock(async () => {}),
    setWatchCallback: mock(() => {}),
  };
  return Object.assign(base, overrides);
}

export function createMockGitSync(overrides: Partial<IGitSync> = {}): IGitSync {
  const base: IGitSync = {
    initialize: mock(async () => undefined),
    hasRemote: () => true,
    getStatus: mock(async () => ({
      isRepo: true,
      connected: true,
      hasChanges: false,
      ahead: 0,
      behind: 0,
      branch: "main",
      files: [],
    })),
    hasLocalChanges: mock(async () => false),
    commit: mock(async () => {}),
    push: mock(async () => {}),
    // Composed from this same object rather than stubbed, so a test that
    // overrides `commit`/`push`/`getStatus` still observes the ordering the
    // real implementations have.
    commitAndPush: async () => {
      const status = await sync.getStatus();
      if (!status.isRepo) throw new Error("Git repository is unavailable");
      if (!status.hasChanges && status.ahead === 0) {
        return { pushed: false, checkpoint: null };
      }
      if (status.hasChanges) await sync.commit();
      await sync.push();
      const checkpoint = checkpointOf(await sync.getReconciliationDelta());
      return { pushed: true, checkpoint };
    },
    pull: mock(async () => ({ files: [] })),
    acknowledgePullConflicts: mock(async () => {}),
    getReconciliationDelta: mock(async () => ({
      mode: "full" as const,
      checkpoint: {
        remoteFingerprint: "0".repeat(64),
        branch: "main",
        lastReconciledGitHead: "0".repeat(40),
      },
      reason: "missing-checkpoint" as const,
    })),
    purgeDeletedHistory: mock(async () => ({ purged: [], checkpoint: null })),
    log: mock(async () => []),
    show: mock(async () => ""),
    cleanup: async () => {},
  };
  const sync: IGitSync = Object.assign(base, overrides);
  return sync;
}

/** The checkpoint a delta reports; a test checkout with history always has one. */
export function checkpointOf(
  delta: GitReconciliationDelta,
): GitReconciliationCheckpoint {
  if (delta.mode === "no-history") {
    throw new Error("Expected a checkout with history");
  }
  return delta.checkpoint;
}
