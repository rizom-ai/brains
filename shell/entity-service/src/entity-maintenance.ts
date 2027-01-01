import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { EntityMutations } from "./entity-mutations";
import type { EntityQueries } from "./entity-queries";
import { unwrittenFields } from "./frontmatter-extensions";
import type {
  BaseEntity,
  ContentVisibility,
  EntityRegistry as IEntityRegistry,
  StoredFormRewrite,
  StoredRecordRepair,
} from "./types";

/** Runs one step per type, in order and never concurrently, and folds the results. */
export function eachType<T>(
  types: readonly string[],
  step: (type: string) => Promise<T>,
  add: (sum: T, one: T) => T,
  zero: T,
): Promise<T> {
  return types.reduce<Promise<T>>(
    async (total, type) => add(await total, await step(type)),
    Promise.resolve(zero),
  );
}

export function addRepairs(
  sum: StoredRecordRepair,
  one: StoredRecordRepair,
): StoredRecordRepair {
  return {
    changed: sum.changed + one.changed,
    skipped: sum.skipped + one.skipped,
  };
}

/**
 * Repairs records one at a time. A record whose repair throws keeps its stored
 * form: `failed` logs it so it can be found, and it counts as skipped.
 */
export async function repairEach(
  ids: readonly string[],
  repair: (id: string) => Promise<void>,
  failed: (id: string, error: unknown) => void,
): Promise<StoredRecordRepair> {
  const skipped = await ids.reduce<Promise<number>>(async (previous, id) => {
    const count = await previous;
    try {
      await repair(id);
      return count;
    } catch (error) {
      failed(id, error);
      return count + 1;
    }
  }, Promise.resolve(0));
  return { changed: ids.length - skipped, skipped };
}

export interface EntityMaintenanceDeps {
  entityRegistry: IEntityRegistry;
  entityQueries: EntityQueries;
  entityMutations: EntityMutations;
  logger: Logger;
  /** Reads a stored record at internal scope, for the named migration. */
  read: (
    entityType: string,
    id: string,
    reason: string,
  ) => Promise<BaseEntity | null>;
  /** An ordinary update: events, search, sharing and the export see it. */
  update: (entity: BaseEntity) => Promise<void>;
}

/** Startup repairs that bring stored rows up to their registered types. */
export class EntityMaintenance {
  private readonly deps: EntityMaintenanceDeps;

  constructor(deps: EntityMaintenanceDeps) {
    this.deps = deps;
  }

  /** Stored entities lose frontmatter fields their type has retired. */
  rewriteRetiredFields(): Promise<StoredRecordRepair> {
    const { entityRegistry } = this.deps;
    const types = entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          unwrittenFields(entityRegistry.getEntityTypeConfig(type)).length > 0,
      );
    return eachType(types, (type) => this.rewriteType(type), addRepairs, {
      changed: 0,
      skipped: 0,
    });
  }

  /**
   * Re-derive the stored metadata of every type whose metadata is its
   * frontmatter from the stored markdown, the metadata column alone. A type
   * converted from an entity plugin class kept its fields in the content
   * and may have stored other metadata; the declaration reads the
   * frontmatter as metadata.
   */
  async reconcileDeclaredMetadata(): Promise<{ reconciled: number }> {
    const { entityRegistry, entityQueries } = this.deps;
    const types = entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          entityRegistry.getAdapter(type).metadataFromFrontmatter === true,
      );
    const reconciled = await eachType(
      types,
      (type) => entityQueries.reconcileDeclaredMetadata(type),
      (sum, one) => sum + one,
      0,
    );
    return { reconciled };
  }

  rewriteStoredForms(): Promise<StoredFormRewrite> {
    return eachType(
      this.deps.entityRegistry.getAllEntityTypes(),
      (type) => this.deps.entityMutations.rewriteStoredForms(type),
      (sum, one) => ({
        rewritten: sum.rewritten + one.rewritten,
        restated: [...sum.restated, ...one.restated],
      }),
      { rewritten: 0, restated: [] },
    );
  }

  /** Records stored before their type was pinned to one visibility move to it. */
  applyFixedVisibility(): Promise<StoredRecordRepair> {
    const { entityRegistry } = this.deps;
    return eachType(
      entityRegistry.getAllEntityTypes(),
      async (type) => {
        const fixed = entityRegistry.getEntityTypeConfig(type).fixedVisibility;
        return fixed === undefined
          ? { changed: 0, skipped: 0 }
          : this.applyVisibilityTo(type, fixed);
      },
      addRepairs,
      { changed: 0, skipped: 0 },
    );
  }

  /** Files are found beside the entries that name them or that they are made from. */
  indexAttachments(): Promise<void> {
    return this.deps.entityMutations.followers.indexAttachments();
  }

  /** Versions and quotes more people may read than their entry are narrowed. */
  holdFollowersToEntries(): Promise<StoredRecordRepair> {
    return this.deps.entityMutations.holdFollowersToEntries();
  }

  /** Entities of one type still carrying a retired field, rewritten one by one. */
  private async rewriteType(type: string): Promise<StoredRecordRepair> {
    const { entityRegistry, entityQueries, logger, read, update } = this.deps;
    const ids = await entityQueries.idsCarryingFrontmatterFields(
      type,
      unwrittenFields(entityRegistry.getEntityTypeConfig(type)),
    );
    return repairEach(
      ids,
      async (id) => {
        const entity = await read(
          type,
          id,
          "retired frontmatter field rewrite migration",
        );
        // Reads already parse past retired fields; writing re-serializes without them.
        if (entity) await update(entity);
      },
      (id, error) => {
        // An entity its type will not take back keeps its stored content:
        // reads already parse past the retired fields, and an edit that the
        // type accepts writes it without them.
        logger.warn("Stored entity keeps its retired fields", {
          entityType: type,
          id,
          error: getErrorMessage(error),
        });
      },
    );
  }

  /**
   * Records of one type stored at another visibility than its fixed one,
   * moved one by one through an ordinary update: events, search, sharing and
   * the export see the change as they see any other.
   */
  private async applyVisibilityTo(
    type: string,
    visibility: ContentVisibility,
  ): Promise<StoredRecordRepair> {
    const { entityQueries, logger, read, update } = this.deps;
    const ids = await entityQueries.idsNotAtVisibility(type, visibility);
    return repairEach(
      ids,
      async (id) => {
        const entity = await read(type, id, "fixed visibility repair");
        if (entity) await update({ ...entity, visibility });
        logger.info("Moved a stored entity to its type's visibility", {
          entityType: type,
          id,
          from: entity?.visibility,
          to: visibility,
        });
      },
      (id, error) => {
        // The record keeps its stored visibility, and saves of it are
        // refused until it moves.
        logger.warn("Stored entity keeps a visibility its type refuses", {
          entityType: type,
          id,
          error: getErrorMessage(error),
        });
      },
    );
  }
}
