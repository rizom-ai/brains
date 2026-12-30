import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { Logger } from "@brains/utils/logger";
import type { EntityDB } from "./db";
import type { EntityData } from "./entity-data";
import { dependentsOf } from "./entity-dependents";
import { entityDeletedChannel } from "./entity-event-channels";
import type { EntityEventPublisher } from "./entity-event-publisher";
import type { EntityQueries } from "./entity-queries";
import { entityRevision } from "./entity-revision";
import type { EntitySerializer } from "./entity-serializer";
import { StaleEntityUpdateError } from "./entity-write-state";
import type { EntityWriteRecorder } from "./entity-write-recorder";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import { internalFullScope } from "./internal-scope";
import type { ProjectionStore } from "./projection-store";
import { entities } from "./schema/entities";
import { assertNotFrozen } from "./current-entities";
import { canRemoveStub } from "./generation-retention";
import type {
  BaseEntity,
  DeleteEntityRequest,
  EntityMutationAdmission,
  EntityRegistry,
} from "./types";

/** A purged type still has a stored row, but no adapter for the event payload. */
interface EntityDeletePlan extends DeleteEntityRequest {
  stored: EntityData;
  prior: BaseEntity | undefined;
}

/** Check inside the delete transaction, across all visibility levels, without
 * returning the referring records. A literal mention in markdown, a URL or
 * metadata is enough to keep a file. False positives cost only storage. */
async function canRetire(
  db: Pick<EntityDB, "select">,
  { entityType, id, options }: EntityDeletePlan,
): Promise<boolean> {
  const guard = options?.retireIfUnused;
  if (!guard) return true;
  const pair = await db
    .select()
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        inArray(entities.id, [id, guard.replacementId]),
      ),
    );
  const prior = pair.find((row) => row.id === id);
  const next = pair.find((row) => row.id === guard.replacementId);
  if (
    !prior ||
    !next ||
    prior.sharingKey !== null ||
    prior.groups?.length ||
    prior.visibility !== next.visibility ||
    prior.created >= next.created ||
    (guard.created !== undefined && guard.created !== prior.created) ||
    (guard.replacementCreated !== undefined &&
      guard.replacementCreated !== next.created) ||
    entityRevision(prior) !== guard.expectedRevision ||
    entityRevision(next) !== guard.replacementRevision
  )
    return false;

  return unreferenced(db, entityType, id);
}

export function artifactMention(
  entityType: string,
  id: string,
): ReturnType<typeof and> {
  const names = [...new Set([id, encodeURIComponent(id)])];
  return and(
    or(ne(entities.entityType, entityType), ne(entities.id, id)),
    or(
      ...names.flatMap((value) => [
        sql`instr(${entities.content}, ${value}) > 0`,
        sql`instr(${entities.metadata}, ${value}) > 0`,
      ]),
    ),
  );
}

export async function unreferenced(
  db: Pick<EntityDB, "select">,
  entityType: string,
  id: string,
): Promise<boolean> {
  const [mention] = await db
    .select({ id: entities.id })
    .from(entities)
    .where(artifactMention(entityType, id))
    .limit(1);
  return !mention;
}

export type ReserveUnusedArtifact = (
  id: string,
) => Promise<(() => void) | null>;

export interface EntityDeletionDeps {
  db: EntityDB;
  reserveChatArtifact: ReserveUnusedArtifact | undefined;
  reserveJobArtifact: ReserveUnusedArtifact | undefined;
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  mutationAdmission: EntityMutationAdmission | undefined;
  projectionStore: ProjectionStore;
  embeddingIndex: EmbeddingIndexCoordinator;
  events: EntityEventPublisher;
  recorder: EntityWriteRecorder;
  notifyProjectionScheduler: () => Promise<void>;
  logger: Logger;
}

/**
 * Deletes an entry with everything it holds: its contained entries and
 * language versions are admitted and snapshotted first, then removed with it
 * in one transaction, children before their parents.
 */
export class EntityDeletion {
  private readonly db: EntityDB;
  private readonly reserveChatArtifact: ReserveUnusedArtifact | undefined;
  private readonly reserveJobArtifact: ReserveUnusedArtifact | undefined;
  private readonly entityRegistry: EntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly mutationAdmission: EntityMutationAdmission | undefined;
  private readonly projectionStore: ProjectionStore;
  private readonly embeddingIndex: EmbeddingIndexCoordinator;
  private readonly events: EntityEventPublisher;
  private readonly recorder: EntityWriteRecorder;
  private readonly notifyProjectionScheduler: () => Promise<void>;
  private readonly logger: Logger;

  constructor(deps: EntityDeletionDeps) {
    this.db = deps.db;
    this.reserveChatArtifact = deps.reserveChatArtifact;
    this.reserveJobArtifact = deps.reserveJobArtifact;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.mutationAdmission = deps.mutationAdmission;
    this.projectionStore = deps.projectionStore;
    this.embeddingIndex = deps.embeddingIndex;
    this.events = deps.events;
    this.recorder = deps.recorder;
    this.notifyProjectionScheduler = deps.notifyProjectionScheduler;
    this.logger = deps.logger;
  }

  /** Admit and snapshot the whole cascade before opening the write transaction. */
  private async planDeletes(
    request: DeleteEntityRequest,
    plans: EntityDeletePlan[],
  ): Promise<void> {
    const plan = await this.prepareDelete(request);
    if (!plan) return;
    const persistenceOrigin = plan.options?.persistenceOrigin;
    for (const dependent of await dependentsOf(
      this.entityRegistry,
      plan,
      this.db,
    )) {
      await this.planDeletes(
        {
          ...dependent,
          ...(persistenceOrigin !== undefined && {
            options: { persistenceOrigin },
          }),
        },
        plans,
      );
    }
    plans.push(plan);
  }

  public async deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    const plans: EntityDeletePlan[] = [];
    await this.planDeletes(request, plans);
    // Cleanup must never cascade through other records.
    const cleanup =
      request.options?.retireIfUnused !== undefined ||
      request.options?.expiredStub !== undefined ||
      request.options?.reviewedStub !== undefined;
    const single =
      cleanup ||
      request.options?.replacedStub !== undefined ||
      request.options?.unqueuedStub === true;
    if (!plans.length || (single && plans.length !== 1)) return false;
    if (!(await this.commitDelete(plans, cleanup))) return false;

    for (const { entityType, id } of plans)
      this.embeddingIndex.cancelRetry(entityType, id);
    await this.notifyProjectionScheduler();
    for (const { entityType, id, prior, options } of plans) {
      await this.events.changed(entityDeletedChannel, {
        entityType,
        entityId: id,
        entity: prior,
        eventContext: options?.eventContext,
      });
    }
    return true;
  }

  /** Check admission and the caller's hash before deleting any dependents. */
  private async prepareDelete({
    entityType,
    id,
    options,
  }: DeleteEntityRequest): Promise<EntityDeletePlan | undefined> {
    // Fetch prior entity so subscribers can gate on its metadata (e.g. the
    // `series` group that drives the series projection). Without this,
    // every delete forces subscribers into a full resync because they can't
    // tell whether the deleted entity was relevant to them.
    // Authorization belongs to the calling capability. This internal mutation
    // must find the admitted row at every visibility tier, not silently turn a
    // shared/restricted deletion into a public-scoped lookup miss.
    const priorData = await this.entityQueries.getEntityData(
      entityType,
      id,
      internalFullScope("delete prior-state lookup, internal mutation"),
    );
    if (!priorData) return undefined;
    const prior = this.entityRegistry.hasEntityType(entityType)
      ? ((await this.entitySerializer.convertToEntity(priorData)) ?? undefined)
      : undefined;
    await this.mutationAdmission?.assertMutationAdmission({
      operation: "delete",
      entityType,
      entityId: id,
    });
    const expectedContentHash = options?.expectedContentHash;
    if (
      expectedContentHash !== undefined &&
      priorData.contentHash !== expectedContentHash
    ) {
      return undefined;
    }
    return {
      entityType,
      id,
      options,
      stored: priorData,
      prior,
    };
  }

  /** Check each admitted hash at the write, including the caller's reviewed
   * version. A new dependent or a changed row rolls the whole cascade back. */
  private async commitDelete(
    plans: readonly EntityDeletePlan[],
    cleanup: boolean,
  ): Promise<boolean> {
    let releaseChat: (() => void) | null | undefined;
    let releaseJobs: (() => void) | null | undefined;
    try {
      await this.projectionStore.withDirtyInputs(
        plans.map(({ entityType, id, stored }) =>
          this.recorder.dirtyDelete(
            { entityType, entityId: id },
            entityRevision(stored),
          ),
        ),
        async (transaction) => {
          for (const plan of plans) {
            const { entityType, id, stored, options } = plan;
            if (
              (options?.expiredStub !== undefined ||
                options?.reviewedStub !== undefined) &&
              (!plan.prior ||
                stored.frozen ||
                !(await canRemoveStub(transaction, entityType, id, options)) ||
                !(await unreferenced(transaction, entityType, id)))
            )
              throw new StaleEntityUpdateError();
            await assertNotFrozen(transaction, this.entityRegistry, plan);
            // A new attempt takes the id of the one it replaces, so what names
            // it stays right; one never queued has not been named yet.
            if (
              (options?.replacedStub !== undefined || options?.unqueuedStub) &&
              !(await canRemoveStub(transaction, entityType, id, options))
            )
              throw new StaleEntityUpdateError();
            if (
              options?.retireIfUnused &&
              !(await canRetire(transaction, plan))
            )
              throw new StaleEntityUpdateError();
            // Children were scheduled before their parents, so anything
            // still here was not part of the admitted deletion.
            if (
              (await dependentsOf(this.entityRegistry, plan, transaction))
                .length > 0
            )
              throw new StaleEntityUpdateError();
            // Acquire late, in one order: entity → chat → jobs. The final
            // checks must hold through COMMIT, not just this callback, but
            // post-commit subscribers must be free to enqueue work.
            if (cleanup) {
              releaseChat = await this.reserveChatArtifact?.(id);
              if (!releaseChat) throw new StaleEntityUpdateError();
              releaseJobs = await this.reserveJobArtifact?.(id);
              if (!releaseJobs) throw new StaleEntityUpdateError();
            }
            const result = await transaction
              .delete(entities)
              .where(
                and(
                  eq(entities.entityType, entityType),
                  eq(entities.id, id),
                  eq(entities.contentHash, stored.contentHash),
                ),
              );
            if (Number(result.rowsAffected) === 0)
              throw new StaleEntityUpdateError();
            await this.recorder.recordEntityRemoval(
              transaction,
              { entityType, entityId: id },
              options?.persistenceOrigin,
            );
          }
          await this.embeddingIndex.deleteInTransaction(transaction, plans);
        },
      );
    } catch (error) {
      if (!(error instanceof StaleEntityUpdateError)) throw error;
      this.logger.debug("Skipping concurrently stale delete", {
        count: plans.length,
      });
      return false;
    } finally {
      try {
        releaseJobs?.();
      } finally {
        releaseChat?.();
      }
    }
    return true;
  }
}
