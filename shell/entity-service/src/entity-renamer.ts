import { and, eq } from "drizzle-orm";
import { filesFrom, moveAttachments } from "./entity-attachments";
import { TRANSLATION_TYPE, versionsOf } from "./entity-dependents";
import type { EntityEventPublisher } from "./entity-event-publisher";
import type { EntityFollowers, FollowedWrite } from "./entity-followers";
import type { EntityQueries } from "./entity-queries";
import { entityRevision } from "./entity-revision";
import { normalizeEntityRow, type EntityData } from "./entity-data";
import type { EntitySerializer } from "./entity-serializer";
import { EntityWriteConflictError } from "./entity-write-contracts";
import type { EntityWriteRecorder } from "./entity-write-recorder";
import { StaleEntityUpdateError } from "./entity-write-state";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import { internalFullScope } from "./internal-scope";
import type {
  MarkProjectionDirtyInput,
  ProjectionStore,
} from "./projection-store";
import type { EntityTransaction } from "./projection-transaction-runner";
import { entities, type Entity } from "./schema/entities";
import { assertNotFrozen } from "./current-entities";
import type {
  EntityJobOptions,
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
  followers: EntityFollowers;
  notifyProjectionScheduler: () => Promise<void>;
}

/** One entity that has another id, and the id it had. */
interface MovedEntity {
  entityType: string;
  id: string;
  newId: string;
}

export async function storedRow(
  transaction: EntityTransaction,
  entityType: string,
  id: string,
): Promise<Entity | undefined> {
  const [row] = await transaction
    .select()
    .from(entities)
    .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
  return row;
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
  private readonly followers: EntityFollowers;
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
    this.followers = deps.followers;
    this.notifyProjectionScheduler = deps.notifyProjectionScheduler;
  }

  /**
   * Give an entity another id. The row, its search index and both journals
   * move in one transaction, and its language versions with it; each embedding
   * follows, unchanged. Nothing is deleted or created, and one event for each
   * says so. The files that came from it say its new id.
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

    let versions: MovedEntity[];
    let followers: FollowedWrite[];
    try {
      ({ versions, followers } = await this.projectionStore.withDirtyInputs(
        [],
        async (transaction, markDirty) => {
          const row = await storedRow(transaction, entityType, id);
          // Changed or gone between the check and the write.
          if (row?.contentHash !== priorData.contentHash)
            throw new StaleEntityUpdateError();
          await assertNotFrozen(transaction, this.entityRegistry, {
            entityType,
            id,
          });
          const entry = await this.move(
            transaction,
            row,
            newId,
            options?.persistenceOrigin,
            markDirty,
          );
          const moved = await this.moveVersions(
            transaction,
            { entityType, id, newId },
            markDirty,
          );
          await this.moveFiles(
            transaction,
            { entityType, id, newId },
            markDirty,
          );
          return {
            versions: moved,
            followers: await this.followers.follow(
              transaction,
              entry,
              undefined,
              markDirty,
            ),
          };
        },
      ));
    } catch (error) {
      if (!(error instanceof StaleEntityUpdateError)) throw error;
      return { renamed: false, skipReason: "content-conflict" };
    }
    const moved = [{ entityType, id, newId }, ...versions];
    await moved.reduce<Promise<void>>(async (previous, entity) => {
      await previous;
      await this.embeddingIndex.renameEmbedding(
        entity.entityType,
        entity.id,
        entity.newId,
      );
    }, Promise.resolve());
    await this.notifyProjectionScheduler();
    await moved.reduce<Promise<void>>(async (previous, entity) => {
      await previous;
      await this.announce(entity, options?.eventContext);
    }, Promise.resolve());
    await this.followers.announce(followers);
    return { renamed: true };
  }

  /** Move one row, with its search index and both journals, to a free id. */
  private async move(
    transaction: EntityTransaction,
    row: Entity,
    newId: string,
    origin: EntityJobOptions["persistenceOrigin"],
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<EntityData> {
    const { entityType, id } = row;
    if (await storedRow(transaction, entityType, newId))
      throw new EntityWriteConflictError(entityType, newId);
    await transaction.insert(entities).values({
      ...row,
      id: newId,
      sharingKey: null,
      generationStub: null,
    });
    await transaction
      .delete(entities)
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
    await moveAttachments(transaction, { entityType, id, newId });
    await this.recorder.recordEntityRemoval(
      transaction,
      { entityType, entityId: id },
      origin,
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
      origin,
    );
    const moved = normalizeEntityRow({ ...row, id: newId });
    markDirty(
      this.recorder.dirtyDelete(
        { entityType, entityId: id },
        entityRevision(moved),
      ),
    );
    markDirty(
      this.recorder.dirtyUpsert({
        ...moved,
        entity: {
          entityType,
          id: newId,
          visibility: moved.visibility,
          ...(moved.groups && { groups: moved.groups }),
          ...(moved.fromBrains && { fromBrains: moved.fromBrains }),
        },
      }),
    );
    return moved;
  }

  /**
   * An entry's language versions are named by its id. Whoever renamed the
   * entry's file need not have renamed theirs, so theirs are always exported.
   */
  private async moveVersions(
    transaction: EntityTransaction,
    { entityType, id, newId }: MovedEntity,
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<MovedEntity[]> {
    const versions = await versionsOf(
      this.entityRegistry,
      entityType,
      id,
      transaction,
    );
    return versions.reduce<Promise<MovedEntity[]>>(
      async (previous, version) => {
        const moved = await previous;
        const row = await storedRow(transaction, TRANSLATION_TYPE, version.id);
        if (!row) return moved;
        await this.mutationAdmission?.assertMutationAdmission({
          operation: "delete",
          entityType: TRANSLATION_TYPE,
          entityId: version.id,
        });
        const language = version.id.slice(version.id.lastIndexOf(":") + 1);
        const target = `${entityType}:${newId}:${language}`;
        await this.move(transaction, row, target, undefined, markDirty);
        return [
          ...moved,
          { entityType: TRANSLATION_TYPE, id: version.id, newId: target },
        ];
      },
      Promise.resolve([]),
    );
  }

  /** The files that say they came from an entry say its new id. */
  private async moveFiles(
    transaction: EntityTransaction,
    { entityType, id, newId }: MovedEntity,
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<void> {
    const files = await filesFrom(transaction, { entityType, id: newId });
    await files.reduce<Promise<void>>(async (previous, file) => {
      await previous;
      const row = await storedRow(transaction, file.entityType, file.id);
      if (
        row?.metadata["sourceEntityType"] !== entityType ||
        row.metadata["sourceEntityId"] !== id
      )
        return;
      await this.mutationAdmission?.assertMutationAdmission({
        operation: "update",
        entityType: file.entityType,
        entityId: file.id,
      });
      const metadata = { ...row.metadata, sourceEntityId: newId };
      await transaction
        .update(entities)
        .set({ metadata })
        .where(
          and(
            eq(entities.entityType, file.entityType),
            eq(entities.id, file.id),
          ),
        );
      await this.recorder.recordEntityUpsert(
        transaction,
        {
          operation: "update",
          entityType: file.entityType,
          entityId: file.id,
          markdown: row.content,
          contentHash: row.contentHash,
          metadata,
        },
        undefined,
        undefined,
      );
      const { visibility, groups, fromBrains } = normalizeEntityRow(row);
      markDirty(
        this.recorder.dirtyUpsert({
          entity: {
            ...file,
            visibility,
            ...(groups && { groups }),
            ...(fromBrains && { fromBrains }),
          },
          contentHash: row.contentHash,
          metadata,
        }),
      );
    }, Promise.resolve());
  }

  private async announce(
    { entityType, id, newId }: MovedEntity,
    eventContext: EntityJobOptions["eventContext"],
  ): Promise<void> {
    const renamed = await this.entityQueries.getEntityData(
      entityType,
      newId,
      internalFullScope("rename event"),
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
      eventContext,
    });
  }
}
