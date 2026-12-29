import { and, eq } from "drizzle-orm";
import type { EntityEventPublisher } from "./entity-event-publisher";
import type { EntityQueries } from "./entity-queries";
import { entityRevision } from "./entity-revision";
import type { EntitySerializer } from "./entity-serializer";
import { EntityWriteConflictError } from "./entity-write-contracts";
import type { EntityWriteRecorder } from "./entity-write-recorder";
import { StaleEntityUpdateError } from "./entity-write-state";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import { internalFullScope } from "./internal-scope";
import type { ProjectionStore } from "./projection-store";
import { entities } from "./schema/entities";
import { assertNotFrozen } from "./current-entities";
import type {
  EntityMutationAdmission,
  EntityRegistry,
  RenameEntityRequest,
  RenameEntityResult,
} from "./types";

export interface EntityRenamerDeps {
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  mutationAdmission: EntityMutationAdmission | undefined;
  projectionStore: ProjectionStore;
  embeddingIndex: EmbeddingIndexCoordinator;
  events: EntityEventPublisher;
  recorder: EntityWriteRecorder;
  projectionNow: () => number;
  notifyProjectionScheduler: () => Promise<void>;
}

/** Gives an entity another id; see `renameEntity`. */
export class EntityRenamer {
  private readonly entityRegistry: EntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly mutationAdmission: EntityMutationAdmission | undefined;
  private readonly projectionStore: ProjectionStore;
  private readonly embeddingIndex: EmbeddingIndexCoordinator;
  private readonly events: EntityEventPublisher;
  private readonly recorder: EntityWriteRecorder;
  private readonly projectionNow: () => number;
  private readonly notifyProjectionScheduler: () => Promise<void>;

  constructor(deps: EntityRenamerDeps) {
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.mutationAdmission = deps.mutationAdmission;
    this.projectionStore = deps.projectionStore;
    this.embeddingIndex = deps.embeddingIndex;
    this.events = deps.events;
    this.recorder = deps.recorder;
    this.projectionNow = deps.projectionNow;
    this.notifyProjectionScheduler = deps.notifyProjectionScheduler;
  }

  /**
   * Give an entity another id. The row, its search index and both journals
   * move in one transaction; its embedding follows, unchanged. Nothing is
   * deleted or created, and one event says so.
   */
  public async renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    const { entityType, id, newId, options } = request;
    if (newId.length === 0) throw new Error("A rename needs a new id");
    if (newId === id) throw new Error("A rename needs another id");
    // A container's contents carry its id in theirs; they are not moved yet.
    if ([...this.entityRegistry.getContainment().values()].includes(entityType))
      throw new Error(
        `A ${entityType} holds other entries and cannot be renamed`,
      );

    const scope = internalFullScope("rename check, internal mutation");
    const priorData = await this.entityQueries.getEntityData(
      entityType,
      id,
      scope,
    );
    if (!priorData) throw new Error(`Entity not found: ${entityType}:${id}`);
    const expectedContentHash = options?.expectedContentHash;
    if (
      expectedContentHash !== undefined &&
      priorData.contentHash !== expectedContentHash
    ) {
      return { renamed: false, skipReason: "content-conflict" };
    }
    if (await this.entityQueries.getEntityData(entityType, newId, scope))
      throw new EntityWriteConflictError(entityType, newId);
    await this.mutationAdmission?.assertMutationAdmission({
      operation: "delete",
      entityType,
      entityId: id,
    });

    const revision = entityRevision(priorData);
    try {
      await this.projectionStore.withDirtyInputs(
        [
          this.recorder.dirtyDelete({ entityType, entityId: id }, revision),
          {
            sourceType: entityType,
            sourceId: newId,
            revision,
            operation: "upsert",
            markedAt: this.projectionNow(),
          },
        ],
        async (transaction) => {
          const [row] = await transaction
            .select()
            .from(entities)
            .where(
              and(eq(entities.entityType, entityType), eq(entities.id, id)),
            );
          // Changed or gone between the check and the write.
          if (row?.contentHash !== priorData.contentHash)
            throw new StaleEntityUpdateError();
          const [taken] = await transaction
            .select({ id: entities.id })
            .from(entities)
            .where(
              and(eq(entities.entityType, entityType), eq(entities.id, newId)),
            );
          if (taken) throw new EntityWriteConflictError(entityType, newId);
          await assertNotFrozen(transaction, this.entityRegistry, {
            entityType,
            id,
          });
          await transaction.insert(entities).values({
            ...row,
            id: newId,
            sharingKey: null,
            generationStub: null,
          });
          await transaction
            .delete(entities)
            .where(
              and(eq(entities.entityType, entityType), eq(entities.id, id)),
            );
          await this.recorder.recordEntityRemoval(
            transaction,
            { entityType, entityId: id },
            options?.persistenceOrigin,
          );
          await this.recorder.recordEntityUpsert(
            transaction,
            {
              operation: "create",
              entityType,
              entityId: newId,
              markdown: row.content,
              contentHash: row.contentHash,
              metadata: row.metadata,
            },
            undefined,
            options?.persistenceOrigin,
          );
        },
      );
    } catch (error) {
      if (!(error instanceof StaleEntityUpdateError)) throw error;
      return { renamed: false, skipReason: "content-conflict" };
    }
    await this.embeddingIndex.renameEmbedding(entityType, id, newId);
    await this.notifyProjectionScheduler();

    const renamed = await this.entityQueries.getEntityData(
      entityType,
      newId,
      scope,
    );
    const entity =
      renamed && this.entityRegistry.hasEntityType(entityType)
        ? ((await this.entitySerializer.convertToEntity(renamed)) ?? undefined)
        : undefined;
    await this.events.renamed({
      entityType,
      entityId: newId,
      previousId: id,
      entity,
      eventContext: options?.eventContext,
    });
    return { renamed: true };
  }
}
