import {
  internalFullScope,
  type ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { actorRefSchema, SdkError } from "@brains/contracts";
import {
  missingPublishFields,
  PUBLICATION_CHANGED,
  PUBLISH_UNCONFIRMED,
  publishRequirementMessage,
} from "./publish-requirements";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import type { QueueEntry, QueueManager } from "./queue-manager";
import {
  SYSTEM_PUBLISH_AUTH_CONTEXT,
  type PublishAuthContext,
} from "./types/messages";
import type { PipelineContext } from "./lib/pipeline-context";
import { publicationRefusal } from "./pipeline-snapshot";
import {
  publicationMachine,
  type PublicationStep,
} from "./publication-machine";
import { attemptStateOf, PublishAttempts } from "./publish-attempts";
import {
  markEntityUnconfirmed,
  stepPublication,
} from "./publish-state-updater";
import { publicationHolds, QUEUE_STATE_NAMESPACE, recordKey } from "./restore";

const RANK_STEP = 1024;

/** Why a queued entry with no record of its place is held, not sent. */
const UNRECORDED_QUEUE_ENTRY =
  "Its place in the queue, and any time it was scheduled for, was lost. Retry to queue it, then set its time again if it had one.";

/** Why an entry that was queued when a restored backup was made is held. */
const UNCONFIRMED_AFTER_RESTORE =
  "It may already have gone out before this Brain was restored. Check where it publishes before you send it again.";

const publishAuthContextSchema: z.ZodObject<{
  interfaceType: z.ZodOptional<z.ZodString>;
  actor: z.ZodOptional<typeof actorRefSchema>;
  userPermissionLevel: z.ZodOptional<
    z.ZodEnum<{ public: "public"; trusted: "trusted"; admin: "admin" }>
  >;
  authorization: z.ZodOptional<z.ZodEnum<{ user: "user"; system: "system" }>>;
}> = z.object({
  interfaceType: z.string().optional(),
  actor: actorRefSchema.optional(),
  userPermissionLevel: z.enum(["public", "trusted", "admin"]).optional(),
  authorization: z.enum(["user", "system"]).optional(),
});

// PublishAuthContext is a slice of ToolContext; the stored form must match it
// both ways: every context is storable, and every stored one is a context.
function expectPublishAuthContext(
  value: z.output<typeof publishAuthContextSchema>,
): PublishAuthContext {
  return value;
}
function expectPublishAuthContextInput(
  value: PublishAuthContext,
): z.input<typeof publishAuthContextSchema> {
  return value;
}
void expectPublishAuthContext;
void expectPublishAuthContextInput;

const publicationQueueRecordSchema: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  rank: z.ZodNumber;
  queuedAt: z.ZodString;
  contentHashAtEnqueue: z.ZodString;
  authContext: typeof publishAuthContextSchema;
  revision: z.ZodNumber;
  publishAt: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  rank: z.number().int().positive(),
  queuedAt: z.string().datetime(),
  contentHashAtEnqueue: z.string(),
  authContext: publishAuthContextSchema,
  revision: z.number().int().positive(),
  /** The time a person chose to publish it at; none publishes in turn. */
  publishAt: z.string().datetime().optional(),
});

export type PublicationQueueRecord = z.output<
  typeof publicationQueueRecordSchema
>;

/**
 * Coordinates durable publication intent with operational order. Entity
 * status owns membership; runtimeState owns rank, enqueue metadata and any
 * chosen time, so a queued entity whose record is gone is held, not sent.
 */
export class PublicationQueueService {
  private readonly context: PipelineContext;
  private readonly queueManager: QueueManager;
  private readonly store: ClassRuntimeStateStore<PublicationQueueRecord>;
  private readonly holds: ReturnType<typeof publicationHolds>;
  /** Records of types this start cannot publish, kept for one that can. */
  private readonly setAside = new Set<string>();
  private mutationTail: Promise<void> = Promise.resolve();

  constructor(context: PipelineContext, queueManager: QueueManager) {
    this.context = context;
    this.queueManager = queueManager;
    this.holds = publicationHolds(context.runtimeState);
    this.store = context.runtimeState.scoped({
      namespace: QUEUE_STATE_NAMESPACE,
      schema: publicationQueueRecordSchema,
    });
  }

  async add(
    entityType: string,
    entityId: string,
    authContext: PublishAuthContext = SYSTEM_PUBLISH_AUTH_CONTEXT,
  ): Promise<{ position: number }> {
    return this.enqueue(entityType, entityId, authContext);
  }

  async enqueue(
    entityType: string,
    entityId: string,
    authContext: PublishAuthContext = SYSTEM_PUBLISH_AUTH_CONTEXT,
    expectedContentHash?: string,
  ): Promise<{ position: number }> {
    return this.runExclusive(async () => {
      const entity = await this.requireEntity(entityType, entityId);
      await this.refuseUnconfirmed(entity);
      this.requirePublishFields(entity);
      await this.persistStatus(entity, "enqueue", {
        expectedContentHash,
        refusal: PUBLICATION_CHANGED,
      });
      await this.holds.delete(recordKey(entityType, entityId));
      const result = await this.queueManager.add(
        entityType,
        entityId,
        authContext,
      );
      const existing = await this.store.get(recordKey(entityType, entityId));
      // A draft can have a staged time from an interrupted schedule, but
      // no membership. A new queue request must not inherit that time.
      if (!existing || entity.metadata["status"] !== "queued") {
        const queueEntry = (await this.queueManager.list(entityType)).find(
          (entry) => entry.entityId === entityId,
        );
        const storedEntity = await this.requireEntity(entityType, entityId);
        await this.store.set(recordKey(entityType, entityId), {
          entityType,
          entityId,
          rank: result.position * RANK_STEP,
          queuedAt: queueEntry?.queuedAt ?? new Date().toISOString(),
          contentHashAtEnqueue: storedEntity.contentHash,
          authContext: { ...authContext },
          revision: 1,
        });
      }
      return result;
    });
  }

  /**
   * Publish an entry at a chosen time, queuing it first if it is not yet;
   * no time takes the chosen one away, and it publishes in its turn.
   */
  async schedule(
    entityType: string,
    entityId: string,
    publishAt: string | undefined,
    authContext: PublishAuthContext = SYSTEM_PUBLISH_AUTH_CONTEXT,
  ): Promise<void> {
    await this.runExclusive(async () => {
      const key = recordKey(entityType, entityId);
      const entity = await this.requireEntity(entityType, entityId);
      await this.refuseUnconfirmed(entity);
      this.requirePublishFields(entity);
      const queue = await this.queueManager.list(entityType);
      const record = await this.store.get(key);
      const queued = this.queueManager.isWaiting(entityType, entityId);
      if (!queued && entity.metadata["status"] === "draft" && publishAt) {
        // Record the time BEFORE the queued status. Recovery drops orphan
        // records, but a queued entity without a time can publish immediately.
        await this.store.set(key, {
          entityType,
          entityId,
          publishAt,
          rank: (queue.length + 1) * RANK_STEP,
          queuedAt: new Date().toISOString(),
          contentHashAtEnqueue: entity.contentHash,
          authContext: { ...authContext },
          revision: (record?.revision ?? 0) + 1,
        });
        await this.persistStatus(entity, "queue", {
          schedulingDraft: true,
          refusal: "The draft changed. Review it before scheduling.",
        }).catch(async (error: unknown) => {
          // Not queued after all: its time is not one a later edit may take up.
          await this.store.delete(key);
          throw error;
        });
        await this.holds.delete(key);
        await this.queueManager.add(
          entityType,
          entityId,
          authContext,
          publishAt,
        );
        return;
      }
      if (!record || entity.metadata["status"] !== "queued" || !queued) {
        throw new SdkError("conflict", {
          publicMessage: "The queue changed. Refresh Publishing and try again.",
        });
      }
      const { publishAt: _old, ...rest } = record;
      await this.store.set(key, {
        ...rest,
        ...(publishAt ? { publishAt } : {}),
        revision: record.revision + 1,
      });
      this.queueManager.setPublishAt(entityType, entityId, publishAt);
    });
  }

  /**
   * What may already have gone out is sent again by a person who was told
   * so, never by its turn, whatever its status was changed to since.
   */
  private async refuseUnconfirmed(entity: BaseEntity): Promise<void> {
    const attempt = await new PublishAttempts(this.context).get(
      entity.entityType,
      entity.id,
    );
    if (
      entity.metadata["status"] === publicationMachine.steps.doubt.to ||
      (attempt && attemptStateOf(attempt) === "unconfirmed")
    )
      throw new SdkError("conflict", { publicMessage: PUBLISH_UNCONFIRMED });
  }

  private requirePublishFields(entity: BaseEntity): void {
    const missing = missingPublishFields(
      this.context.entityService.getEntityTypeConfig(entity.entityType).publish
        ?.requiredFields,
      entity,
    );
    if (missing.length > 0)
      throw new SdkError("invalid_input", {
        publicMessage: publishRequirementMessage(missing),
      });
  }

  async remove(entityType: string, entityId: string): Promise<void> {
    await this.runExclusive(async () => {
      const entity = await this.requireEntity(entityType, entityId);
      await this.persistStatus(entity, "remove");
      await this.queueManager.remove(entityType, entityId);
      await this.store.delete(recordKey(entityType, entityId));
      await this.persistCurrentOrder(entityType);
    });
  }

  async reorder(
    entityType: string,
    entityId: string,
    position: number,
  ): Promise<void> {
    await this.runExclusive(async () => {
      await this.requireEntity(entityType, entityId);
      await this.queueManager.reorder(entityType, entityId, position);
      await this.persistCurrentOrder(entityType);
    });
  }

  async complete(entityType: string, entityId: string): Promise<void> {
    await this.runExclusive(async () => {
      await this.holds.delete(recordKey(entityType, entityId));
      await this.queueManager.remove(entityType, entityId);
      await this.store.delete(recordKey(entityType, entityId));
      await this.persistCurrentOrder(entityType);
    });
  }

  /**
   * Take an entry out of the queue once its entity is no longer queued:
   * set back to draft, published or failed by any route, or gone.
   */
  async releaseIfNotQueued(
    entityType: string,
    entityId: string,
  ): Promise<void> {
    // Takes its turn at once, so whatever is asked of the queue after the
    // change sees the entry released.
    await this.runExclusive(async () => {
      const key = recordKey(entityType, entityId);
      const waiting = (await this.queueManager.list(entityType)).some(
        (entry) => entry.entityId === entityId,
      );
      if (!waiting && !this.setAside.has(key)) return;
      const entity = await this.context.entityService.getEntityRaw({
        entityType,
        id: entityId,
        visibilityScope: internalFullScope("publication queue bookkeeping"),
      });
      if (entity?.metadata["status"] === "queued") return;
      await this.queueManager.remove(entityType, entityId);
      await this.store.delete(key);
      this.setAside.delete(key);
      await this.persistCurrentOrder(entityType);
    });
  }

  /**
   * Give a record to an entity that became queued outside the queue's own
   * requests (an edit, a form, its file, a generation filling its stub), so
   * none is left for the next start to hold. One moved to queued joins in
   * turn; one that arrived queued cannot be told from a rebuilt brain's
   * import of an entry whose record was lost, so it is held now. One that
   * has a record but no place here gets the place its record gives it.
   */
  async admitQueued(
    entityType: string,
    entityId: string,
    { arrivedQueued }: { arrivedQueued: boolean },
  ): Promise<void> {
    // Takes its turn later, as a release does: the queue's own status
    // writes raise the change from inside their turn.
    await this.runExclusive(async () => {
      const key = recordKey(entityType, entityId);
      if (await this.holds.get(key)) return;
      const queue = await this.queueManager.list(entityType);
      if (queue.some((entry) => entry.entityId === entityId)) return;
      if (
        (await new PublishAttempts(this.context).get(entityType, entityId))
          ?.result
      )
        return;
      const entity = await this.context.entityService.getEntityRaw({
        entityType,
        id: entityId,
        visibilityScope: internalFullScope("publication queue bookkeeping"),
      });
      if (entity?.metadata["status"] !== "queued") return;
      const record = await this.store.get(key);
      if (!record && arrivedQueued) {
        await this.persistStatus(entity, "hold", {
          error: UNRECORDED_QUEUE_ENTRY,
        });
        return;
      }
      const authContext = record?.authContext ?? SYSTEM_PUBLISH_AUTH_CONTEXT;
      // The record before the queue, as a schedule does: an entry the
      // scheduler can take always has one.
      await this.store.set(key, {
        entityType,
        entityId,
        rank: (queue.length + 1) * RANK_STEP,
        queuedAt: new Date().toISOString(),
        contentHashAtEnqueue: entity.contentHash,
        authContext: { ...authContext },
        revision: (record?.revision ?? 0) + 1,
        ...(record?.publishAt ? { publishAt: record.publishAt } : {}),
      });
      await this.queueManager.add(
        entityType,
        entityId,
        authContext,
        record?.publishAt,
      );
    });
  }

  async fail(
    entityType: string,
    entityId: string,
    error: string,
  ): Promise<void> {
    await this.runExclusive(async () => {
      const entity = await this.context.entityService.getEntityRaw({
        entityType,
        id: entityId,
        visibilityScope: internalFullScope("publish failure bookkeeping"),
      });
      if (entity) {
        await this.persistStatus(entity, "fail", { error }).catch(
          (cause: unknown) => {
            // Stored as queued still: it keeps its place, and is not sent.
            this.queueManager.failTurn(entityType, entityId, error);
            throw cause;
          },
        );
      }
      await this.queueManager.remove(entityType, entityId);
      await this.store.delete(recordKey(entityType, entityId));
      await this.persistCurrentOrder(entityType);
    });
  }

  // Queue bookkeeping sees every queued entity whatever its visibility; callers
  // are checked at the tool and workspace boundary.
  /**
   * Rebuild the in-memory projection and drop orphaned runtime records. A
   * queued entity with no record is held, never admitted: a chosen time
   * lives only in the record, so it cannot be told from one queued in turn.
   *
   * Only the types given: one that has no provider at this start, as when
   * its key is missing, keeps its records for a start that has it.
   */
  async reconcile(entityTypes: string[]): Promise<void> {
    await this.runExclusive(async () => {
      const held = new Set((await this.holds.list()).map((row) => row.key));
      const recorded = new Set(
        (await this.listStored()).map((record) =>
          recordKey(record.entityType, record.entityId),
        ),
      );
      const attempts = new PublishAttempts(this.context);
      const queuedEntities = new Map<string, BaseEntity>();
      for (const entityType of entityTypes) {
        const entities = await this.context.entityService.listEntities({
          entityType,
          options: {
            filter: {
              metadata: { status: "queued" },
              visibilityScope: internalFullScope(
                "publication queue reconciliation",
              ),
            },
          },
        });
        for (const entity of entities) {
          const key = recordKey(entityType, entity.id);
          if (held.has(key) || !recorded.has(key)) {
            // Never admit the old entry to a scheduler, even if an import
            // brings its queued frontmatter back. Settle a recorded receipt
            // normally; do not report a known success as a failure.
            if ((await attempts.get(entityType, entity.id))?.result) continue;
            if (!held.has(key))
              await this.persistStatus(entity, "hold", {
                error: UNRECORDED_QUEUE_ENTRY,
              });
            else if (
              await markEntityUnconfirmed(
                this.context,
                entity,
                UNCONFIRMED_AFTER_RESTORE,
              )
            )
              // On record too, where no import of an older file undoes it.
              await attempts.doubt(entityType, entity.id);
          } else queuedEntities.set(key, entity);
        }
      }

      for (const record of await this.listStored()) {
        const key = recordKey(record.entityType, record.entityId);
        if (!entityTypes.includes(record.entityType)) this.setAside.add(key);
        else if (!queuedEntities.has(key)) await this.store.delete(key);
      }

      const records = (await this.listStored()).filter((record) =>
        queuedEntities.has(recordKey(record.entityType, record.entityId)),
      );
      const positions = new Map<string, number>();
      const entries: QueueEntry[] = records.map((record) => {
        const position = (positions.get(record.entityType) ?? 0) + 1;
        positions.set(record.entityType, position);
        return {
          entityType: record.entityType,
          entityId: record.entityId,
          position,
          queuedAt: record.queuedAt,
          authContext: { ...record.authContext },
          ...(record.publishAt ? { publishAt: record.publishAt } : {}),
        };
      });
      this.queueManager.replace(entries);
    });
  }

  async listStored(entityType?: string): Promise<PublicationQueueRecord[]> {
    return (await this.store.list())
      .map((record) => record.value)
      .filter((record) => !entityType || record.entityType === entityType)
      .sort(
        (left, right) =>
          left.entityType.localeCompare(right.entityType) ||
          left.rank - right.rank ||
          left.queuedAt.localeCompare(right.queuedAt) ||
          left.entityId.localeCompare(right.entityId),
      );
  }

  async deleteStored(entityType: string, entityId: string): Promise<boolean> {
    return this.store.delete(recordKey(entityType, entityId));
  }

  private async persistCurrentOrder(entityType: string): Promise<void> {
    const records = new Map(
      (await this.listStored(entityType)).map((record) => [
        record.entityId,
        record,
      ]),
    );
    for (const entry of await this.queueManager.list(entityType)) {
      const record = records.get(entry.entityId);
      if (!record) continue;
      const rank = entry.position * RANK_STEP;
      if (record.rank === rank) continue;
      await this.store.set(recordKey(entityType, entry.entityId), {
        ...record,
        rank,
        revision: record.revision + 1,
      });
    }
  }

  /**
   * Take a step on the entity's current version. One whose status no longer
   * allows it is left as it is; `refusal` tells the caller so.
   */
  private async persistStatus(
    entity: BaseEntity,
    step: PublicationStep,
    {
      error,
      schedulingDraft,
      expectedContentHash,
      refusal,
    }: {
      error?: string;
      schedulingDraft?: boolean;
      expectedContentHash?: string | undefined;
      refusal?: string;
    } = {},
  ): Promise<void> {
    const outcome = await stepPublication(this.context, entity, step, {
      error,
      wanted: (current) => {
        // A deliberate queue request must not follow an intervening edit
        // when a competing write has the step made again.
        if (
          expectedContentHash !== undefined &&
          current.contentHash !== expectedContentHash
        )
          return false;
        if (schedulingDraft) {
          if (publicationRefusal(current) !== undefined) return false;
          this.requirePublishFields(current);
        }
        return true;
      },
    });
    if (refusal !== undefined && outcome !== "written")
      throw new SdkError("conflict", { publicMessage: refusal });
  }

  private async requireEntity(
    entityType: string,
    entityId: string,
  ): Promise<BaseEntity> {
    const entity = await this.context.entityService.getEntityRaw({
      entityType,
      id: entityId,
      visibilityScope: internalFullScope(
        "queue position check; callers pre-scoped",
      ),
    });
    if (!entity) throw new Error(`Entity not found: ${entityType}:${entityId}`);
    return entity;
  }

  private runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.mutationTail.then(operation);
    this.mutationTail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}
