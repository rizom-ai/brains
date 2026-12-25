import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  type ContentVisibility,
  internalFullScope,
} from "@brains/sdk/internal/service-runtime";
import type { CleanupResult } from "../types";
import { EntityPlacementError } from "./entity-placement-error";
import {
  createCleanupResult,
  recordCleanupDeleted,
  recordCleanupError,
} from "./cleanup-result";

/**
 * Narrow deps interface — only the methods cleanup actually uses.
 */
export interface CleanupPipelineDeps {
  entityService: {
    getEntityTypes(): string[];
    listEntities(request: {
      entityType: string;
      options?: {
        limit?: number;
        offset?: number;
        filter?: { visibilityScope?: ContentVisibility };
      };
    }): Promise<BaseEntity[]>;
    /** False when the entity is no longer the version expected, and stays. */
    deleteEntity(request: {
      entityType: string;
      id: string;
      options: {
        persistenceOrigin: "directory-sync";
        expectedContentHash?: string;
      };
    }): Promise<boolean>;
  };
  logger: {
    debug(message: string, meta?: Record<string, unknown>): void;
    info(message: string, meta?: Record<string, unknown>): void;
    error(message: string, meta?: Record<string, unknown>): void;
  };
  fileOperations: {
    assertEntityPlacement(entity: BaseEntity): void;
    getEntityFileCandidates(entity: BaseEntity): string[];
    fileExists(filePath: string): Promise<boolean>;
    /** Whether export writes no file for the entity as it is now. */
    hasNoFileToWrite(entity: BaseEntity): boolean;
  };
  /**
   * The version of an entity sync recorded when it last wrote or read its
   * file; undefined for an entity it never did either for. Absent when sync
   * keeps no such record: a missing file is then all there is to go by.
   */
  syncedVersion?:
    | ((entityType: string, id: string) => Promise<string | undefined>)
    | undefined;
  deleteOnFileRemoval: boolean;
  entityTypes?: string[] | undefined;
  /** Whether a type is kept out of the content repo: it has no files to miss. */
  keptOutOfRepo?: ((entityType: string) => boolean) | undefined;
  onEntityDeleted?: ((entity: BaseEntity) => Promise<void>) | undefined;
}

/**
 * Remove DB entities whose files no longer exist on disk.
 *
 * Runs after import to catch files deleted via git pull (before the
 * file watcher started). Only deletes when `deleteOnFileRemoval` is true.
 *
 * An orphan is an entity whose file was there and is gone. One that never
 * had a file is none: a placeholder waiting for its bytes, or an entity
 * created since the exports were settled, whose file is still to be written.
 */
export async function removeOrphanedEntities(
  deps: CleanupPipelineDeps,
): Promise<CleanupResult> {
  if (!deps.deleteOnFileRemoval) {
    return createCleanupResult();
  }

  const typesToCheck = (
    deps.entityTypes ?? deps.entityService.getEntityTypes()
  ).filter((entityType) => !deps.keptOutOfRepo?.(entityType));

  const result = createCleanupResult();

  for (const entityType of typesToCheck) {
    // Every page is read before anything is deleted: deleting while paging
    // by offset would shift the later pages and skip entities.
    const orphans = await findOrphans(deps, entityType);
    for (const { entity, syncedVersion } of orphans) {
      try {
        // An entity that changed since its file was last written stays.
        const deleted = await deps.entityService.deleteEntity({
          entityType: entity.entityType,
          id: entity.id,
          options: {
            persistenceOrigin: "directory-sync",
            ...(syncedVersion !== undefined && {
              expectedContentHash: syncedVersion,
            }),
          },
        });
        if (!deleted) continue;
        await deps.onEntityDeleted?.(entity);
        recordCleanupDeleted(deps.logger, result, entity);
      } catch (error) {
        recordCleanupError(deps.logger, result, entity, error);
      }
    }
  }

  return result;
}

/** An entity whose file is gone, and the version sync recorded for it. */
export interface Orphan {
  entity: BaseEntity;
  syncedVersion: string | undefined;
}

/** Entities read per page while looking for orphans. */
const ORPHAN_SCAN_PAGE = 1000;

/**
 * The entities of a type whose files are gone, from `offset` on, a page at a
 * time. A refused placement or a quarantined file keeps its entity.
 */
export async function findOrphans(
  deps: CleanupPipelineDeps,
  entityType: string,
  offset = 0,
): Promise<Orphan[]> {
  const page = await deps.entityService.listEntities({
    entityType,
    options: {
      limit: ORPHAN_SCAN_PAGE,
      offset,
      filter: {
        visibilityScope: internalFullScope(
          "directory sync cleanup spans all visibility tiers",
        ),
      },
    },
  });
  const orphans = await page.reduce<Promise<Orphan[]>>(
    async (found, entity) => {
      const kept = await found;
      if (!(await isMissingItsFile(deps, entityType, entity))) return kept;
      if (!deps.syncedVersion) {
        return [...kept, { entity, syncedVersion: undefined }];
      }
      const syncedVersion = await deps.syncedVersion(entityType, entity.id);
      // Never written or read: the file is not gone, it has yet to exist.
      return syncedVersion === undefined
        ? kept
        : [...kept, { entity, syncedVersion }];
    },
    Promise.resolve([]),
  );
  if (page.length < ORPHAN_SCAN_PAGE) return orphans;
  return [
    ...orphans,
    ...(await findOrphans(deps, entityType, offset + ORPHAN_SCAN_PAGE)),
  ];
}

async function isMissingItsFile(
  deps: CleanupPipelineDeps,
  entityType: string,
  entity: BaseEntity,
): Promise<boolean> {
  try {
    deps.fileOperations.assertEntityPlacement(entity);
  } catch (error) {
    if (!(error instanceof EntityPlacementError)) throw error;
    deps.logger.info("Keeping entity with refused placement", {
      entityType,
      entityId: entity.id,
    });
    return false;
  }
  // Export writes no file for it, so none is missing.
  if (deps.fileOperations.hasNoFileToWrite(entity)) return false;
  // The entity's file is any of its candidates: an image may be markdown.
  const filePaths = deps.fileOperations.getEntityFileCandidates(entity);
  if (await anyFileExists(deps, filePaths)) return false;
  // A quarantined file (renamed to .invalid) is not a user deletion; the
  // entity must survive until the file is repaired or removed.
  if (
    await anyFileExists(
      deps,
      filePaths.map((filePath) => `${filePath}.invalid`),
    )
  ) {
    deps.logger.info("Entity file is quarantined, keeping entity", {
      entityType: entity.entityType,
      entityId: entity.id,
    });
    return false;
  }
  return true;
}

async function anyFileExists(
  deps: CleanupPipelineDeps,
  filePaths: string[],
): Promise<boolean> {
  const present = await Promise.all(
    filePaths.map((filePath) => deps.fileOperations.fileExists(filePath)),
  );
  return present.includes(true);
}
