import {
  entityDeletedChannel,
  entityCreatedChannel,
  entityUpdatedChannel,
} from "./entity-event-channels";
import type { EntityDB } from "./db";
import { EntityMutationReceiptStore } from "./entity-mutation-receipt-store";
import {
  EntityMutationAlreadyAppliedError,
  type EntityMutationReceipt,
  type EntityMutationReceiptEntry,
  type EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import { snapshotEntityMutation } from "./entity-mutation-request";
import type { EmbeddingDB } from "./db/embedding-db";
import type { SqliteAssetRepository } from "./sqlite-asset-repository";
import type {
  BaseEntity,
  EntityJobOptions,
  EntityMutationResult,
  EmbeddingBackfillResult,
  EmbeddingIndexStats,
  StoreEmbeddingData,
  EntityEventBus,
  DeleteEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  CreateEntityRequest,
  UpdateEntityRequest,
  FoldEntityRequest,
  ApplyEntityMutationOnceRequest,
  UpsertEntityRequest,
  EntityRegistry,
  EntityMutationAdmission,
} from "./types";
import type { RestatedEntity, StoredFormRewrite } from "./types";
import { type EntitySerializer } from "./entity-serializer";
import type { EntityQueries } from "./entity-queries";
import type { ProjectionStore } from "./projection-store";
import type { EntityExportStore } from "./entity-export-store";
import { sameBrains } from "@brains/contracts";
import type { IJobQueueService } from "@brains/job-queue";
import { z } from "@brains/utils/zod";
import type { Logger } from "@brains/utils/logger";
import { FileTextIndex } from "./file-text-index";
import { EntityEventPublisher } from "./entity-event-publisher";
import { pruneEntityFtsIfExcluded } from "./entity-search-text";
import { StoredFormRewriter } from "./stored-form-rewriter";
import { entities } from "./schema/entities";
import { assertNotFrozen } from "./current-entities";
import { allocatedStub, failedStub } from "./generation-retention";
import { sharingKeyForUpdate } from "./entity-sharing";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import {
  EmbeddingIndexCoordinator,
  type EnqueueEmbeddingInput,
} from "./embedding-index-coordinator";
import { and, eq } from "drizzle-orm";
import { EntityWriteConflictError } from "./entity-write-contracts";
import {
  assertEntityWriteCondition,
  StaleEntityUpdateError,
} from "./entity-write-state";
import { entityRevision } from "./entity-revision";
import { internalFullScope } from "./internal-scope";
import {
  EntityWritePlanner,
  type EntityCreatePlan,
  type EntityUpdatePlan,
  type FoldRemoval,
} from "./entity-write-planner";
import { EntityWriteRecorder } from "./entity-write-recorder";
import { quotingOf, TRANSLATION_TYPE, versionsOf } from "./entity-dependents";
import { EntityDeletion, type ReserveUnusedArtifact } from "./entity-deletion";
import { EntityRenamer } from "./entity-renamer";
import { assertStaysOnTheSite } from "./public-entry-guard";

function isUniqueConstraintError(error: unknown): boolean {
  // Drizzle wraps the LibsqlError, so walk the cause chain
  for (let current = error; current instanceof Error; current = current.cause) {
    if (
      current.message.includes("UNIQUE constraint failed") ||
      current.message.includes("SQLITE_CONSTRAINT")
    ) {
      return true;
    }
  }
  return false;
}

const foldSourceSchema = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  expectedRevision: z.string().min(1),
});

/** The stored content hash no longer matches the caller's expectation. */
function contentConflict(entityId: string): EntityMutationResult {
  return { entityId, jobId: "", skipped: true, skipReason: "content-conflict" };
}

export interface EntityMutationDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  jobQueueService: IJobQueueService;
  reserveChatArtifact?: ReserveUnusedArtifact | undefined;
  logger: Logger;
  messageBus?: EntityEventBus;
  mutationAdmission?: EntityMutationAdmission;
  projectionStore: ProjectionStore;
  assetRepository: SqliteAssetRepository;
  entityExportStore: EntityExportStore;
  projectionNow: () => number;
  /** Embedding DB for writes (separate from entity DB). */
  embeddingDb: EmbeddingDB;
  embeddingDbPath: string;
  embeddingsEnabled: boolean;
  /** Retries refused embedding enqueues; see EmbeddingIndexCoordinator. */
  embeddingRetries?: ConstructorParameters<
    typeof EmbeddingIndexCoordinator
  >[0]["retries"];
}

/**
 * EntityMutations handles all write operations for entities
 * Extracted from EntityService for single responsibility
 */
export class EntityMutations {
  private db: EntityDB;
  private readonly mutationReceipts: EntityMutationReceiptStore;
  private entityRegistry: EntityRegistry;
  private entitySerializer: EntitySerializer;
  private entityQueries: EntityQueries;
  private readonly events: EntityEventPublisher;
  private mutationAdmission?: EntityMutationAdmission;
  private readonly projectionStore: ProjectionStore;
  private readonly embeddingIndex: EmbeddingIndexCoordinator;
  /** Text read from stored files, for the types found by it. */
  public readonly fileText: FileTextIndex;
  private projectionWakeup: (() => Promise<void>) | undefined;
  private readonly storedForms: StoredFormRewriter;
  private readonly planner: EntityWritePlanner;
  private readonly recorder: EntityWriteRecorder;
  private readonly deletion: EntityDeletion;
  private readonly renamer: EntityRenamer;
  private logger: Logger;

  constructor(deps: EntityMutationDeps) {
    this.db = deps.db;
    this.mutationReceipts = new EntityMutationReceiptStore(deps.db);
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.projectionStore = deps.projectionStore;
    this.logger = deps.logger.child("EntityMutations");
    this.events = new EntityEventPublisher(deps.messageBus, this.logger);
    this.embeddingIndex = new EmbeddingIndexCoordinator({
      entityDb: deps.db,
      embeddingDb: deps.embeddingDb,
      embeddingDbPath: deps.embeddingDbPath,
      entityRegistry: deps.entityRegistry,
      jobQueueService: deps.jobQueueService,
      logger: this.logger,
      embeddingsEnabled: deps.embeddingsEnabled,
      retries: deps.embeddingRetries,
    });
    this.storedForms = new StoredFormRewriter({
      db: deps.db,
      entityRegistry: deps.entityRegistry,
      entitySerializer: deps.entitySerializer,
      projectionStore: deps.projectionStore,
      entityExportStore: deps.entityExportStore,
      embeddingIndex: this.embeddingIndex,
      projectionNow: deps.projectionNow,
      logger: this.logger,
    });
    this.fileText = new FileTextIndex({
      db: deps.db,
      entityRegistry: deps.entityRegistry,
      jobQueueService: deps.jobQueueService,
      embeddingIndex: this.embeddingIndex,
      runTransaction: deps.projectionStore.runTransaction.bind(
        deps.projectionStore,
      ),
      runWrite: deps.projectionStore.runSqliteWrite.bind(deps.projectionStore),
      readAsset: deps.assetRepository.read.bind(deps.assetRepository),
      logger: this.logger,
      onRead: async (entries): Promise<void> => {
        await Promise.all(
          entries.map((entry) => this.events.fileTextRead(entry)),
        );
      },
    });
    if (deps.mutationAdmission) {
      this.mutationAdmission = deps.mutationAdmission;
    }
    this.planner = new EntityWritePlanner({
      db: deps.db,
      entityRegistry: deps.entityRegistry,
      entitySerializer: deps.entitySerializer,
      entityQueries: deps.entityQueries,
      assetRepository: deps.assetRepository,
      logger: this.logger,
    });
    this.recorder = new EntityWriteRecorder({
      entityRegistry: deps.entityRegistry,
      assetRepository: deps.assetRepository,
      entityExportStore: deps.entityExportStore,
      mutationReceipts: this.mutationReceipts,
      projectionNow: deps.projectionNow,
    });
    const notifyProjectionScheduler = (): Promise<void> =>
      this.notifyProjectionScheduler();
    this.deletion = new EntityDeletion({
      db: deps.db,
      reserveChatArtifact: deps.reserveChatArtifact,
      reserveJobArtifact: deps.jobQueueService.reserveUnusedArtifact?.bind(
        deps.jobQueueService,
      ),
      entityRegistry: deps.entityRegistry,
      entitySerializer: deps.entitySerializer,
      entityQueries: deps.entityQueries,
      mutationAdmission: deps.mutationAdmission,
      projectionStore: deps.projectionStore,
      embeddingIndex: this.embeddingIndex,
      events: this.events,
      recorder: this.recorder,
      notifyProjectionScheduler,
      logger: this.logger,
    });
    this.renamer = new EntityRenamer({
      entityRegistry: deps.entityRegistry,
      entitySerializer: deps.entitySerializer,
      entityQueries: deps.entityQueries,
      mutationAdmission: deps.mutationAdmission,
      projectionStore: deps.projectionStore,
      embeddingIndex: this.embeddingIndex,
      events: this.events,
      recorder: this.recorder,
      projectionNow: deps.projectionNow,
      notifyProjectionScheduler,
    });
  }

  public setProjectionWakeup(wakeup: () => Promise<void>): () => void {
    this.projectionWakeup = wakeup;
    let active = true;
    return (): void => {
      if (!active) return;
      active = false;
      if (this.projectionWakeup === wakeup) this.projectionWakeup = undefined;
    };
  }

  public getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null> {
    return this.mutationReceipts.get(key);
  }

  public async applyEntityMutationOnce(
    input: ApplyEntityMutationOnceRequest,
  ): Promise<{ receipt: EntityMutationReceipt; applied: boolean }> {
    const mutation = snapshotEntityMutation(input);
    const key = mutation.receipt;
    const prior = await this.mutationReceipts.get(key);
    if (prior) return { receipt: prior, applied: false };
    if (mutation.operation === "none")
      return {
        receipt: await this.mutationReceipts.completeWithoutWrite(key),
        applied: false,
      };
    const entry = { ...key, followUps: mutation.followUps };
    try {
      const result =
        mutation.operation === "create"
          ? await this.writeCreatedEntity(mutation.request, entry)
          : await this.writeUpdatedEntity(mutation.request, undefined, entry);
      if (result.skipReason === "content-conflict") {
        throw new EntityWriteConflictError(
          mutation.request.entity.entityType,
          result.entityId,
        );
      }
      const receipt = await this.mutationReceipts.get(key);
      if (!receipt)
        throw new Error("Missing committed entity mutation receipt");
      return { receipt, applied: true };
    } catch (error) {
      if (error instanceof EntityMutationAlreadyAppliedError)
        return { receipt: error.receipt, applied: false };
      throw error;
    }
  }

  /**
   * Create a new entity (returns immediately, embedding generated in background)
   */
  public createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writeCreatedEntity(request);
  }

  private async writeCreatedEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
    receipt?: EntityMutationReceiptEntry,
  ): Promise<EntityMutationResult> {
    const plan = await this.planner.prepareCreate(request, receipt);

    await this.mutationAdmission?.assertMutationAdmission({
      operation: "create",
      entityType: plan.entity.entityType,
      entityId: plan.entity.id,
    });

    await this.commitCreate(plan);
    return this.afterCreateCommit(plan);
  }

  /**
   * Commit the created row with its FTS, both durable journals and its
   * receipt in one transaction.
   */
  private async commitCreate(plan: EntityCreatePlan): Promise<void> {
    const { entity, options, precondition, receipt, markdown, metadata } = plan;
    await this.projectionStore.withDirtyInput(
      this.recorder.dirtyUpsert(plan),
      async (transaction) => {
        if (receipt)
          await this.mutationReceipts.assertVacant(transaction, receipt);
        if (precondition)
          await assertEntityWriteCondition(transaction, precondition, entity);
        await this.recorder.guardEntityWrite(transaction, plan);
        // Cancellation after this boundary must not split the entity from its journals.
        await transaction.insert(entities).values({
          id: entity.id,
          entityType: entity.entityType,
          content: markdown,
          contentHash: plan.contentHash,
          visibility: entity.visibility,
          groups: entity.groups ?? null,
          fromBrains: entity.fromBrains ?? null,
          quotedBrains: plan.quotedBrains.length ? plan.quotedBrains : null,
          generationStub: options?.generationStub
            ? allocatedStub(plan, options.generationStub)
            : null,
          metadata,
          created: new Date(entity.created).getTime(),
          updated: new Date(entity.updated).getTime(),
        });
        await this.recorder.recordEntityUpsert(
          transaction,
          {
            operation: "create",
            entityType: entity.entityType,
            entityId: entity.id,
            markdown,
            contentHash: plan.contentHash,
            metadata,
          },
          receipt,
          options?.persistenceOrigin,
        );
      },
    );
  }

  private async afterCreateCommit(
    plan: EntityCreatePlan,
  ): Promise<EntityMutationResult> {
    const { entity, options } = plan;
    await this.notifyProjectionScheduler();

    this.logger.debug(
      `Persisted entity ${entity.entityType}:${entity.id} immediately`,
    );

    await this.events.changed(entityCreatedChannel, {
      entityType: entity.entityType,
      entityId: entity.id,
      entity,
      eventContext: options?.eventContext,
    });
    await this.fileText.afterWrite({
      entityType: entity.entityType,
      content: plan.markdown,
      contentHash: plan.contentHash,
      metadata: plan.metadata,
    });

    return this.enqueueEmbedding(
      {
        entityId: entity.id,
        entityType: entity.entityType,
        contentHash: plan.contentHash,
        operation: "create",
      },
      options,
    );
  }

  /**
   * Update an existing entity (returns immediately, embedding generated in background)
   */
  public updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writeUpdatedEntity(request);
  }

  public async foldEntity(
    request: FoldEntityRequest,
  ): Promise<EntityMutationResult> {
    // Capture the admitted pair before any asynchronous policy/serialization work.
    const source = foldSourceSchema.parse(request.source);
    const targetRevision = z.string().min(1).parse(request.targetRevision);
    const entity = structuredClone(request.entity);
    const options = { ...request.options };
    if (source.entityType !== entity.entityType || source.id === entity.id) {
      throw new Error("A fold requires two distinct entities of the same type");
    }
    options.signal?.throwIfAborted();
    const priorData = await this.entityQueries.getEntityData(
      source.entityType,
      source.id,
      internalFullScope("fold revision check, internal mutation"),
    );
    if (!priorData || entityRevision(priorData) !== source.expectedRevision) {
      throw new EntityWriteConflictError(source.entityType, source.id);
    }
    const prior = await this.entitySerializer.convertToEntity(priorData);
    if (prior?.visibility !== entity.visibility) {
      throw new Error("A fold cannot cross visibility scopes");
    }
    await this.mutationAdmission?.assertMutationAdmission({
      operation: "delete",
      entityType: source.entityType,
      entityId: source.id,
    });
    return this.writeUpdatedEntity(
      {
        // What is folded in brings the brains it was written from.
        entity: {
          ...entity,
          fromBrains: [
            ...(entity.fromBrains ?? []),
            ...(prior.fromBrains ?? []),
          ],
        },
        options: {
          ...options,
          conditionalWrite: { expectedRevision: targetRevision },
        },
      },
      {
        condition: {
          entityType: source.entityType,
          entityId: source.id,
          expectedRevision: source.expectedRevision,
        },
        prior,
      },
    );
  }

  private async writeUpdatedEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
    fold?: FoldRemoval,
    receipt?: EntityMutationReceiptEntry,
    /** It brings an entity after the entry it follows, already written. */
    follows = false,
  ): Promise<EntityMutationResult> {
    const prepared = await this.planner.prepareUpdate(request, fold, receipt);
    if (prepared.stale) return contentConflict(prepared.entityId);
    const { plan } = prepared;
    if (plan.unchanged) return this.refreshUnchangedEntity(plan);

    await this.mutationAdmission?.assertMutationAdmission({
      operation: "update",
      entityType: plan.entity.entityType,
      entityId: plan.entity.id,
    });

    const committed = await this.commitUpdate(plan, follows);
    if (!committed) return contentConflict(plan.entity.id);
    return this.afterUpdateCommit(plan, committed.previousFromBrains);
  }

  /**
   * Every persisted field already matches the stored row: write nothing, but
   * take authority back from a projection, bind the asset, prune an excluded
   * FTS row, and journal the export.
   */
  private async refreshUnchangedEntity(
    plan: EntityUpdatePlan,
  ): Promise<EntityMutationResult> {
    const { entity, options } = plan;
    await this.projectionStore.transferEntityAuthority(
      {
        entityType: entity.entityType,
        id: entity.id,
      },
      async (transaction) => {
        options?.signal?.throwIfAborted();
        await plan.assertGroupingsCurrent();
        await this.recorder.bindAssetContent(
          transaction,
          entity.entityType,
          plan.markdown,
          plan.stagedUpload,
        );
        options?.signal?.throwIfAborted();
        await pruneEntityFtsIfExcluded(
          transaction,
          this.entityRegistry,
          entity.id,
          entity.entityType,
        );
        return this.recorder.persistEntityExport(
          transaction,
          {
            entityType: entity.entityType,
            entityId: entity.id,
            operation: "upsert",
          },
          options?.persistenceOrigin,
        );
      },
    );
    this.logger.debug(
      `Skipping no-op update for ${entity.entityType}:${entity.id}`,
    );
    if (options?.eventContext) {
      await this.events.changed(entityUpdatedChannel, {
        entityType: entity.entityType,
        entityId: entity.id,
        entity,
        previousMetadata: plan.previousMetadata,
        eventContext: options.eventContext,
      });
    }
    return { entityId: entity.id, jobId: "", skipped: true };
  }

  /**
   * Commit the update with its fold removal, FTS, both durable journals and
   * its receipt in one transaction. A row whose expected content hash changed
   * after preparation commits nothing and answers nothing; otherwise the
   * brains the row was written from until now.
   */
  private async commitUpdate(
    plan: EntityUpdatePlan,
    follows: boolean,
  ): Promise<{ previousFromBrains: readonly string[] } | undefined> {
    const {
      entity,
      options,
      precondition,
      fold,
      receipt,
      markdown,
      metadata,
      contentHash,
    } = plan;
    let previousFromBrains: readonly string[] = [];
    try {
      await this.projectionStore.withDirtyInputs(
        [
          this.recorder.dirtyUpsert(plan),
          ...(fold
            ? [
                this.recorder.dirtyDelete(
                  fold.condition,
                  fold.condition.expectedRevision,
                ),
              ]
            : []),
        ],
        async (transaction) => {
          if (receipt)
            await this.mutationReceipts.assertVacant(transaction, receipt);
          if (fold)
            await assertEntityWriteCondition(
              transaction,
              fold.condition,
              fold.prior,
            );
          if (precondition)
            await assertEntityWriteCondition(transaction, precondition, entity);
          await assertNotFrozen(transaction, this.entityRegistry, entity);
          if (fold)
            await assertNotFrozen(transaction, this.entityRegistry, fold.prior);
          previousFromBrains = await assertStaysOnTheSite(
            transaction,
            this.entityRegistry,
            plan,
            follows,
          );
          await this.recorder.guardEntityWrite(transaction, plan);
          // Cancellation after this boundary must not split the entity from its journals.
          const updateResult = await transaction
            .update(entities)
            .set({
              generationStub: failedStub(plan, plan.generationRevision),
              sharingKey: sharingKeyForUpdate({
                visibility: entity.visibility,
                replaceInstance: options?.replaceInstance,
                fileHash:
                  this.entityRegistry.getEntityTypeConfig(entity.entityType)
                    .binaryStorage === "asset"
                    ? contentHash
                    : undefined,
              }),
              content: markdown,
              contentHash,
              visibility: entity.visibility,
              groups: entity.groups ?? null,
              fromBrains: entity.fromBrains ?? null,
              quotedBrains: plan.quotedBrains.length ? plan.quotedBrains : null,
              metadata,
              updated: new Date(entity.updated).getTime(),
            })
            .where(
              and(
                eq(entities.id, entity.id),
                eq(entities.entityType, entity.entityType),
                options?.expectedContentHash !== undefined
                  ? eq(entities.contentHash, options.expectedContentHash)
                  : undefined,
              ),
            );
          if (
            (precondition || options?.expectedContentHash !== undefined) &&
            Number(updateResult.rowsAffected) === 0
          ) {
            if (precondition)
              throw new EntityWriteConflictError(
                precondition.entityType,
                precondition.entityId,
              );
            throw new StaleEntityUpdateError();
          }
          if (fold) {
            await transaction
              .delete(entities)
              .where(
                and(
                  eq(entities.entityType, fold.prior.entityType),
                  eq(entities.id, fold.prior.id),
                ),
              );
            await this.recorder.recordEntityRemoval(
              transaction,
              { entityType: fold.prior.entityType, entityId: fold.prior.id },
              options?.persistenceOrigin,
            );
          }
          await this.recorder.recordEntityUpsert(
            transaction,
            {
              operation: "update",
              entityType: entity.entityType,
              entityId: entity.id,
              markdown,
              contentHash: plan.contentHash,
              metadata: plan.metadata,
            },
            receipt,
            options?.persistenceOrigin,
          );
        },
      );
    } catch (error) {
      if (!(error instanceof StaleEntityUpdateError)) throw error;
      this.logger.debug(
        `Skipping concurrently stale update for ${entity.entityType}:${entity.id}`,
      );
      return undefined;
    }
    return { previousFromBrains };
  }

  private async afterUpdateCommit(
    plan: EntityUpdatePlan,
    previousFromBrains: readonly string[],
  ): Promise<EntityMutationResult> {
    const { entity, options, fold } = plan;
    // Recoverable cross-database/index and notification work starts only after
    // the entity pair, FTS and both durable journals have committed.
    if (fold)
      await this.embeddingIndex.deleteEmbedding(
        fold.prior.entityType,
        fold.prior.id,
      );
    await this.notifyProjectionScheduler();

    if (fold)
      await this.events.changed(entityDeletedChannel, {
        entityType: fold.prior.entityType,
        entityId: fold.prior.id,
        entity: fold.prior,
        eventContext: options?.eventContext,
      });
    this.logger.debug(
      `Updated entity ${entity.entityType}:${entity.id} immediately`,
    );
    await this.versionsFollow(entity, previousFromBrains);
    await this.quotingFollow(entity, previousFromBrains);

    await this.events.changed(entityUpdatedChannel, {
      entityType: entity.entityType,
      entityId: entity.id,
      entity,
      // Prior metadata lets projections (e.g. series) reconcile a moved value
      // such as a changed `series` group without a full resync. Already loaded
      // by prepareUpdate for the no-op check, so this adds no extra read.
      previousMetadata: plan.previousMetadata,
      eventContext: options?.eventContext,
    });
    await this.fileText.afterWrite({
      entityType: entity.entityType,
      content: plan.markdown,
      contentHash: plan.contentHash,
      metadata: plan.metadata,
    });

    return this.enqueueEmbedding(
      {
        entityId: entity.id,
        entityType: entity.entityType,
        contentHash: plan.contentHash,
        operation: "update",
      },
      options,
    );
  }

  /**
   * Bring an entry's language versions to its visibility, and to a change in
   * the brains it was written from: what they say beside those, a version
   * was itself written from, and keeps.
   */
  private async versionsFollow(
    entity: BaseEntity,
    previously: readonly string[],
  ): Promise<void> {
    const brains = entity.fromBrains ?? [];
    const moved = !sameBrains(brains, previously);
    const behind = (
      await versionsOf(
        this.entityRegistry,
        entity.entityType,
        entity.id,
        this.db,
      )
    ).filter(({ visibility }) => moved || visibility !== entity.visibility);
    await behind.reduce<Promise<void>>(async (previous, { id }) => {
      await previous;
      const data = await this.entityQueries.getEntityData(
        TRANSLATION_TYPE,
        id,
        internalFullScope("language version follows its entry's visibility"),
      );
      const version = data
        ? await this.entitySerializer.convertToEntity(data)
        : null;
      if (version)
        await this.follow({
          ...version,
          visibility: entity.visibility,
          fromBrains: [
            ...(version.fromBrains ?? []).filter(
              (brain) => !previously.includes(brain),
            ),
            ...brains,
          ],
        });
    }, Promise.resolve());
  }

  /**
   * Bring what quotes an entry to a change in the brains it was written from,
   * as its language versions are. Who may read it is its own type's to say.
   */
  private async quotingFollow(
    entity: BaseEntity,
    previously: readonly string[],
  ): Promise<void> {
    if (sameBrains(entity.fromBrains, previously)) return;
    const quoting = await quotingOf(
      this.entityRegistry,
      entity.entityType,
      entity.id,
      this.db,
    );
    await quoting.reduce<Promise<void>>(
      async (previous, { entityType, id }) => {
        await previous;
        const data = await this.entityQueries.getEntityData(
          entityType,
          id,
          internalFullScope(
            "what quotes an entry follows whose words it holds",
          ),
        );
        const held = data
          ? await this.entitySerializer.convertToEntity(data)
          : null;
        // What it holds for this entry is taken anew, and nothing else.
        if (held) await this.follow(held);
      },
      Promise.resolve(),
    );
  }

  /** Write what follows an entry, whose write settled who may read both. */
  private follow(entity: BaseEntity): Promise<EntityMutationResult> {
    return this.writeUpdatedEntity(
      { entity, options: { statesFromBrains: true } },
      undefined,
      undefined,
      true,
    );
  }

  /** Delete an entry with its contents and language versions; see EntityDeletion. */
  public deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    return this.deletion.deleteEntity(request);
  }

  /**
   * Create or update an entity based on existence
   */
  public async upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }> {
    const { entity, options, stagedAsset } = request;
    this.logger.debug(
      `Upserting entity of type ${entity.entityType} with ID ${entity.id}`,
    );

    if (options?.conditionalWrite) {
      const created = options.conditionalWrite.expectedRevision === null;
      const result = created
        ? await this.createEntity({ entity, options, stagedAsset })
        : await this.updateEntity({ entity, options, stagedAsset });
      return { ...result, created };
    }

    const exists = await this.entityQueries.entityExists(
      entity.entityType,
      entity.id,
    );

    if (exists) {
      const result = await this.updateEntity({
        entity,
        ...(stagedAsset !== undefined && { stagedAsset }),
        ...(options !== undefined && { options }),
      });
      return { ...result, created: false };
    }

    try {
      const result = await this.createEntity({
        entity,
        ...(stagedAsset !== undefined && { stagedAsset }),
        ...(options !== undefined && { options }),
      });
      return { ...result, created: true };
    } catch (error) {
      // A concurrent create can win between the existence check and the
      // insert — fall through to the update path instead of surfacing the
      // raw unique-constraint violation.
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
      this.logger.debug(
        `Entity ${entity.entityType}:${entity.id} was created concurrently, updating instead`,
      );
      const result = await this.updateEntity({
        entity,
        ...(stagedAsset !== undefined && { stagedAsset }),
        ...(options !== undefined && { options }),
      });
      return { ...result, created: false };
    }
  }

  /** Reconcile indexes and lifecycle subscribers after atomic projection writes. */
  public async reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void> {
    await Promise.all(
      targets.map(async (target) => {
        if (target.operation === "delete") {
          await this.events.changed(entityDeletedChannel, {
            entityType: target.entityType,
            entityId: target.entityId,
          });
          await this.embeddingIndex.deleteEmbedding(
            target.entityType,
            target.entityId,
          );
          return;
        }
        if (!target.contentHash) {
          throw new Error(
            `Projection target ${target.entityType}:${target.entityId} has no content hash`,
          );
        }
        await this.events.changed(entityUpdatedChannel, {
          entityType: target.entityType,
          entityId: target.entityId,
        });
        await this.embeddingIndex.enqueue({
          entityId: target.entityId,
          entityType: target.entityType,
          contentHash: target.contentHash,
          operation: "update",
        });
      }),
    );
  }

  /** Bring one type's stored rows to the form it writes now; see StoredFormRewriter. */
  public rewriteStoredForms(
    entityType: string,
    after?: string,
  ): Promise<StoredFormRewrite> {
    return this.storedForms.rewriteStoredForms(entityType, after);
  }

  /** Restate one entity with a new body, quietly; see StoredFormRewriter. */
  public restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    return this.storedForms.restateEntity(request);
  }

  /**
   * Store embedding for an entity
   * Used by embedding job handler to store embedding in the embeddings table
   * Entity must already exist in entities table
   */
  public async storeEmbedding(data: StoreEmbeddingData): Promise<void> {
    await this.embeddingIndex.store(data);
  }

  public async backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult> {
    return this.embeddingIndex.backfillMissing();
  }

  public async getEmbeddingIndexStats(): Promise<EmbeddingIndexStats> {
    return this.embeddingIndex.getIndexStats();
  }

  private enqueueEmbedding(
    target: Pick<
      EnqueueEmbeddingInput,
      "entityId" | "entityType" | "contentHash" | "operation" | "restated"
    >,
    options: EntityJobOptions | undefined,
  ): Promise<EntityMutationResult> {
    return this.embeddingIndex.enqueue({
      ...target,
      ...(options?.priority !== undefined && { priority: options.priority }),
      ...(options?.maxRetries !== undefined && {
        maxRetries: options.maxRetries,
      }),
      ...(options?.eventContext && { eventContext: options.eventContext }),
    });
  }

  public async wakeProjectionScheduler(): Promise<void> {
    await this.notifyProjectionScheduler();
  }

  private async notifyProjectionScheduler(): Promise<void> {
    try {
      await this.projectionWakeup?.();
    } catch (error) {
      // The durable journal remains pending for the next wakeup or restart.
      this.logger.error("Failed to wake projection scheduler", error);
    }
  }

  /** Give an entity another id; see EntityRenamer. */
  public renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    return this.renamer.renameEntity(request);
  }
}
