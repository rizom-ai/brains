import { validatePersist } from "./entity-write-planner";
import { clearAttachments, recordAttachments } from "./entity-attachments";
import type { EntityFollowers } from "./entity-followers";
import { framedDocument, type EntitySerializer } from "./entity-serializer";
import type { ProjectionEntityStoragePolicy } from "./projection-store";
import type { SqliteAssetRepository } from "./sqlite-asset-repository";
import type { BaseEntity, EntityRegistry as IEntityRegistry } from "./types";

/**
 * How a projection's entities are stored: prepared and validated as an
 * ordinary write of them would be, their assets, and whether full-text
 * search indexes them.
 */
export function projectionStoragePolicy(
  options: { entityRegistry: IEntityRegistry },
  assetRepository: SqliteAssetRepository,
  entitySerializer: () => EntitySerializer,
  followers: () => Pick<EntityFollowers, "followTarget">,
): ProjectionEntityStoragePolicy {
  return {
    attach: (transaction, row) =>
      recordAttachments(transaction, options.entityRegistry, row),
    detach: clearAttachments,
    follow: (transaction, target) =>
      followers().followTarget(transaction, target),
    assetRepository,
    prepareEntity: async (entity, operation): Promise<BaseEntity> => {
      await options.entityRegistry.ensureGroupingsCurrent(entity.entityType);
      // Projection intents carry stored rows, not the adapter's typed
      // top-level fields. Restore those for validation but retain the
      // full persisted source and authoritative row identity/policy.
      //
      // Metadata sits between the two: an adapter may declare a required
      // top-level field its `fromMarkdown` does not reconstruct from
      // content, such as a note's `tags`, and carry it in metadata
      // instead. Without this, validating such a type would fail on a
      // field the row actually holds.
      const parsed = entitySerializer().deserializeEntity(
        entity.content,
        entity.entityType,
      );
      const validated = options.entityRegistry.validateEntity(
        entity.entityType,
        {
          ...parsed,
          ...entity.metadata,
          ...entitySerializer().withoutRetiredFields(entity),
        },
      );
      await validatePersist(options.entityRegistry, validated, operation);
      // A projection's text is framed as every other write frames it,
      // so its row holds the bytes an ordinary write of it would.
      return options.entityRegistry.getEntityTypeConfig(entity.entityType)
        .binaryStorage === undefined
        ? { ...validated, content: framedDocument(validated.content) }
        : validated;
    },
    isAssetBacked: (entityType): boolean =>
      options.entityRegistry.getEntityTypeConfig(entityType).binaryStorage ===
      "asset",
    // A type found by its file's text is never indexed by its content.
    isFullTextSearchable: (entityType): boolean =>
      options.entityRegistry.getEntityTypeConfig(entityType)
        .fullTextSearchable !== false &&
      options.entityRegistry.getAdapter(entityType).readText === undefined,
  };
}
