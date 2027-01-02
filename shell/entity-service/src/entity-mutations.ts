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
  AddFileOriginRequest,
  BaseEntity,
  EntityJobOptions,
  EntityMutationResult,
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
import type {
  RestatedEntity,
  StoredFormRewrite,
  StoredRecordRepair,
} from "./types";
import { type EntitySerializer } from "./entity-serializer";
import type { EntityQueries } from "./entity-queries";
import type { ProjectionStore } from "./projection-store";
import type { EntityExportStore } from "./entity-export-store";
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
  EntityNotFoundError,
  readsCurrentAudience,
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
import {
  EntityFollowers,
  FollowedEntryChangedError,
  type FollowedWrite,
} from "./entity-followers";
import { EntityDeletion, type ReserveUnusedArtifact } from "./entity-deletion";
import { EntityRenamer, storedRow } from "./entity-renamer";
import { assertStaysOnTheSite } from "./public-entry-guard";
import { changedBy } from "./record-changer";

/** Whether an error, or what Drizzle wrapped in it, says one of these. */
function saysOneOf(error: unknown, texts: readonly string[]): boolean {
  return (
    error instanceof Error &&
    (texts.some((text) => error.message.includes(text)) ||
      saysOneOf(error.cause, texts))
  );
}

const isUniqueConstraintError = (error: unknown): boolean =>
  saysOneOf(error, ["UNIQUE constraint failed", "SQLITE_CONSTRAINT"]);

/** The id is another entry's, and no other constraint failed. */
const isTakenIdError = (error: unknown): boolean =>
  saysOneOf(error, ["UNIQUE constraint failed: entities.id,"]);

const foldSourceSchema = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  expectedRevision: z.string().min(1),
});

/** A write planned beside an entry that has changed since is planned again. */
function replanWhenFollowedChanged(error: unknown): "replan" {
  if (error instanceof FollowedEntryChangedError) return "replan";
  throw error;
}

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
  private readonly mutationReceipts: EntityMutationReceiptStore;
  private entityRegistry: EntityRegistry;
  private entitySerializer: EntitySerializer;
  private entityQueries: EntityQueries;
  private readonly events: EntityEventPublisher;
  private mutationAdmission?: EntityMutationAdmission;
  private readonly projectionStore: ProjectionStore;
  /** The embeddings entries are searched by. */
  public readonly embeddingIndex: EmbeddingIndexCoordinator;
  /** Text read from stored files, for the types found by it. */
  public readonly fileText: FileTextIndex;
  private projectionWakeup: (() => Promise<void>) | undefined;
  private readonly storedForms: StoredFormRewriter;
  private readonly planner: EntityWritePlanner;
  private readonly recorder: EntityWriteRecorder;
  /** What follows an entry, brought along by whatever writes the entry. */
  public readonly followers: EntityFollowers;
  private readonly deletion: EntityDeletion;
  private readonly renamer: EntityRenamer;
  private logger: Logger;

  constructor(deps: EntityMutationDeps) {
    this.mutationReceipts = new EntityMutationReceiptStore(deps.db);
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.projectionStore = deps.projectionStore;
    this.logger = deps.logger.child("EntityMutations");
    this.events = new EntityEventPublisher(deps.messageBus, this.logger);
    const runTransaction = deps.projectionStore.runTransaction.bind(
      deps.projectionStore,
    );
    this.embeddingIndex = new EmbeddingIndexCoordinator({
      entityDb: deps.db,
      embeddingDb: deps.embeddingDb,
      embeddingDbPath: deps.embeddingDbPath,
      entityRegistry: deps.entityRegistry,
      jobQueueService: deps.jobQueueService,
      runTransaction,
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
      runTransaction,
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
    this.followers = new EntityFollowers({
      db: deps.db,
      entityRegistry: deps.entityRegistry,
      entitySerializer: deps.entitySerializer,
      mutationAdmission: deps.mutationAdmission,
      recorder: this.recorder,
      projectionNow: deps.projectionNow,
      projectionStore: deps.projectionStore,
      embeddingIndex: this.embeddingIndex,
      events: this.events,
      notifyProjectionScheduler,
      logger: this.logger,
    });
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
      followers: this.followers,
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

    const followers = await this.commitCreate(plan).catch((error: unknown) =>
      // Another create took the free id since it was chosen: choose again.
      request.options?.deduplicateId && isTakenIdError(error)
        ? "replan"
        : replanWhenFollowedChanged(error),
    );
    if (followers === "replan")
      return this.writeCreatedEntity(request, receipt);
    return this.afterCreateCommit(plan, followers);
  }

  /**
   * Commit the created row with its FTS, what follows it, both durable
   * journals and its receipt in one transaction. A row whose own entry
   * changed since it was planned commits nothing and is planned again.
   */
  private async commitCreate(plan: EntityCreatePlan): Promise<FollowedWrite[]> {
    const { entity, options, precondition, receipt, markdown, metadata } = plan;
    return this.projectionStore.withDirtyInput(
      this.recorder.dirtyUpsert(plan),
      async (transaction, markDirty) => {
        await this.followers.assertCurrent(transaction, plan);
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
          // Whoever this write is made for, whatever the entity says of it.
          createdBy: options?.eventContext?.actor ?? null,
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
        return this.followers.follow(
          transaction,
          { ...entity, metadata },
          undefined,
          markDirty,
        );
      },
    );
  }

  private async afterCreateCommit(
    plan: EntityCreatePlan,
    followers: readonly FollowedWrite[],
  ): Promise<EntityMutationResult> {
    const { entity, options } = plan;
    await this.notifyProjectionScheduler();
    await this.followers.announce(followers);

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

    const committed = await this.commitUpdate(plan).catch(
      replanWhenFollowedChanged,
    );
    if (committed === "replan")
      return this.writeUpdatedEntity(request, fold, receipt);
    if (!committed) return contentConflict(plan.entity.id);
    return this.afterUpdateCommit(plan, committed);
  }

  /**
   * Every persisted field already matches the stored row: write nothing, but
   * take authority back from a projection, bind the asset, prune an excluded
   * FTS row, and journal the export.
   */
  private async refreshUnchangedEntity(
    plan: EntityUpdatePlan,
  ): Promise<EntityMutationResult> {
    const { entity, options, precondition, contentHash } = plan;
    await this.projectionStore.transferEntityAuthority(
      {
        entityType: entity.entityType,
        id: entity.id,
      },
      async (transaction) => {
        options?.signal?.throwIfAborted();
        // Deleted or renamed since it was planned: it has no file to write.
        if (!(await storedRow(transaction, entity.entityType, entity.id)))
          throw precondition
            ? new EntityWriteConflictError(entity.entityType, entity.id)
            : new EntityNotFoundError(entity);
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
    return { entityId: entity.id, jobId: "", skipped: true, contentHash };
  }

  /**
   * Commit the update with its fold removal, FTS, what follows it, both
   * durable journals and its receipt in one transaction. A row whose expected
   * content hash changed after preparation commits nothing and answers
   * nothing, and one whose own entry changed is planned again; otherwise
   * what followed.
   */
  private async commitUpdate(
    plan: EntityUpdatePlan,
  ): Promise<FollowedWrite[] | undefined> {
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
    try {
      return await this.projectionStore.withDirtyInputs(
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
        async (transaction, markDirty) => {
          await this.followers.assertCurrent(transaction, plan);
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
          const previously = await assertStaysOnTheSite(
            transaction,
            this.entityRegistry,
            plan,
          );
          if (
            !readsCurrentAudience(
              this.entityRegistry,
              entity,
              options,
              previously,
            )
          )
            throw new StaleEntityUpdateError();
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
              ...changedBy(options?.eventContext?.actor),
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
          if (Number(updateResult.rowsAffected) === 0) {
            if (precondition)
              throw new EntityWriteConflictError(
                precondition.entityType,
                precondition.entityId,
              );
            if (options?.expectedContentHash !== undefined)
              throw new StaleEntityUpdateError();
            // Deleted or renamed since it was planned: nothing was saved.
            throw new EntityNotFoundError(entity);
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
          return this.followers.follow(
            transaction,
            { ...entity, metadata },
            previously,
            markDirty,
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
  }

  private async afterUpdateCommit(
    plan: EntityUpdatePlan,
    followers: readonly FollowedWrite[],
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
    await this.followers.announce(followers);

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

  /** Say that a file came from an entry too; see EntityFollowers. */
  public addFileOrigin(request: AddFileOriginRequest): Promise<void> {
    return this.followers.addFileOrigin(request);
  }

  /** Hold stored versions and quotes to their entries; see EntityFollowers. */
  public holdFollowersToEntries(): Promise<StoredRecordRepair> {
    return this.followers.holdAll();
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
      try {
        const result = await this.updateEntity({
          entity,
          ...(stagedAsset !== undefined && { stagedAsset }),
          ...(options !== undefined && { options }),
        });
        return { ...result, created: false };
      } catch (error) {
        // Deleted or renamed since the check: it is created after all.
        if (!(error instanceof EntityNotFoundError)) throw error;
      }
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
