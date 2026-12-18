import { internalFullScope } from "./internal-scope";
import { deleteEntityFts, insertEntityFts } from "./entity-fts";
import type { Channel } from "@brains/contracts";
import { broadcastChannel } from "@brains/messaging-service";
import {
  entityCreatedChannel,
  fileTextReadChannel,
  entityDeletedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
  type EntityChangePayload,
} from "./entity-event-channels";
import type { EntityDB } from "./db";
import { EntityMutationReceiptStore } from "./entity-mutation-receipt-store";
import {
  EntityMutationAlreadyAppliedError,
  type EntityMutationReceipt,
  type EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import { snapshotEntityMutation } from "./entity-mutation-request";
import type { EmbeddingDB } from "./db/embedding-db";
import type {
  AssetTransaction,
  SqliteAssetRepository,
  StagedUpload,
} from "./sqlite-asset-repository";
import type {
  BaseEntity,
  EntityJobOptions,
  EntityMutationEventContext,
  EntityMutationResult,
  EmbeddingBackfillResult,
  EmbeddingIndexStats,
  StoreEmbeddingData,
  EntityEventBus,
  DeleteEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  CreateEntityOptions,
  CreateEntityRequest,
  UpdateEntityRequest,
  UpdateEntityOptions,
  FoldEntityRequest,
  ApplyEntityMutationOnceRequest,
  UpsertEntityRequest,
  EntityRegistry,
  EntityMutationAdmission,
} from "./types";
import type { RestatedEntity, StoredFormRewrite } from "./types";
import { framedDocument, type EntitySerializer } from "./entity-serializer";

import { normalizeEntityRow, type EntityData } from "./entity-data";
import { getErrorMessage } from "@brains/utils/error";
import type { EntityQueries } from "./entity-queries";
import type {
  MarkProjectionDirtyInput,
  ProjectionStore,
} from "./projection-store";
import type {
  EntityExportStore,
  EntityExportTransaction,
} from "./entity-export-store";
import type { IJobQueueService } from "@brains/job-queue";
import { createId } from "@brains/utils/id";
import { z } from "@brains/utils/zod";
import type { Logger } from "@brains/utils/logger";
import { computeContentHash } from "@brains/utils/hash";
import { indexedText, readTextOf } from "./entity-read-text";
import { FileTextIndex } from "./file-text-index";
import { entities } from "./schema/entities";
import { sharingKeyForUpdate } from "./entity-sharing";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import {
  EmbeddingIndexCoordinator,
  type EnqueueEmbeddingInput,
} from "./embedding-index-coordinator";
import type { EntityTransaction } from "./projection-transaction-runner";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import {
  entityWriteConditionSchema,
  EntityWriteConflictError,
} from "./entity-write-contracts";
import {
  assertEntityWriteCondition,
  type EntityWritePrecondition,
} from "./entity-write-state";
import { entityRevision, stableJson } from "./entity-revision";
import {
  isSchemaPhaseValidationError,
  toEntityValidationError,
} from "./errors";

/** Rows a quiet rewrite reads at once. */
const STORED_FORM_REWRITE_PAGE = 200;

/** Shared by ordinary mutations and atomic projection upserts. */
export async function validatePersist(
  registry: EntityRegistry,
  entity: BaseEntity,
  operation: "create" | "update",
): Promise<void> {
  try {
    assertFixedVisibility(registry, entity);
    await registry.getPersistValidator(entity.entityType)?.(entity, {
      operation,
    });
  } catch (error) {
    // A validator that finds the content itself invalid says so with a
    // schema-phase error, which sync quarantines; any other refusal is a live
    // policy, which sync retries.
    if (isSchemaPhaseValidationError(error)) throw error;
    throw toEntityValidationError(entity.entityType, error, "persist") ?? error;
  }
}

/** A type with a fixed visibility stores its records at that one only. */
function assertFixedVisibility(
  registry: EntityRegistry,
  entity: BaseEntity,
): void {
  const fixed = registry.getEntityTypeConfig(entity.entityType).fixedVisibility;
  if (fixed === undefined || entity.visibility === fixed) return;
  throw new z.ZodError([
    {
      code: "custom",
      path: ["visibility"],
      input: entity.visibility,
      message: `A ${entity.entityType} is always ${fixed}; it cannot be stored as ${entity.visibility}.`,
    },
  ]);
}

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

class StaleEntityUpdateError extends Error {}

const foldSourceSchema = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  expectedRevision: z.string().min(1),
});
interface FoldRemoval {
  condition: EntityWritePrecondition & { expectedRevision: string };
  prior: BaseEntity;
}

/** What the final in-transaction checks see of an entity about to be written. */
interface EntityWriteGuard {
  /** Carries the final ID. */
  entity: BaseEntity;
  markdown: string;
  metadata: Record<string, unknown>;
  contentHash: string;
  stagedUpload: StagedUpload | undefined;
  options: Pick<UpdateEntityOptions, "signal" | "beforeWrite"> | undefined;
  assertGroupingsCurrent: () => Promise<void>;
}

/** A validated, serialized create; its entity carries the final ID. */
interface EntityCreatePlan extends EntityWriteGuard {
  options: CreateEntityOptions | undefined;
  precondition: EntityWritePrecondition | undefined;
  receipt: EntityMutationReceiptKey | undefined;
}

/** A validated, serialized update and the stored row it replaces. */
interface EntityUpdatePlan extends EntityWriteGuard {
  options: UpdateEntityOptions | undefined;
  precondition: EntityWritePrecondition | undefined;
  fold: FoldRemoval | undefined;
  receipt: EntityMutationReceiptKey | undefined;
  previousMetadata: BaseEntity["metadata"];
  /** Every persisted field already matches the stored row. */
  unchanged: boolean;
}

type PreparedEntityUpdate =
  { stale: true; entityId: string } | { stale: false; plan: EntityUpdatePlan };

/** A purged type still has a stored row, but no adapter for the event payload. */
interface EntityDeletePlan extends DeleteEntityRequest {
  stored: EntityData;
  prior: BaseEntity | undefined;
}

/** What a lifecycle event reports about one changed entity. */
interface EntityChange {
  entityType: string;
  entityId: string;
  entity?: BaseEntity | undefined;
  previousMetadata?: BaseEntity["metadata"] | undefined;
  eventContext?: EntityMutationEventContext | undefined;
}

/** The type every language version is stored as. */
const TRANSLATION_TYPE = "translation";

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
  private messageBus?: EntityEventBus;
  private mutationAdmission?: EntityMutationAdmission;
  private readonly projectionStore: ProjectionStore;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly entityExportStore: EntityExportStore;
  private readonly projectionNow: () => number;
  private readonly embeddingIndex: EmbeddingIndexCoordinator;
  /** Text read from stored files, for the types found by it. */
  public readonly fileText: FileTextIndex;
  private projectionWakeup: (() => Promise<void>) | undefined;
  private logger: Logger;

  constructor(deps: EntityMutationDeps) {
    this.db = deps.db;
    this.mutationReceipts = new EntityMutationReceiptStore(deps.db);
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.projectionStore = deps.projectionStore;
    this.assetRepository = deps.assetRepository;
    this.entityExportStore = deps.entityExportStore;
    this.projectionNow = deps.projectionNow;
    this.logger = deps.logger.child("EntityMutations");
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
          entries.map((entry) => this.announceFileTextRead(entry)),
        );
      },
    });
    if (deps.messageBus) {
      this.messageBus = deps.messageBus;
    }
    if (deps.mutationAdmission) {
      this.mutationAdmission = deps.mutationAdmission;
    }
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
    try {
      const result =
        mutation.operation === "create"
          ? await this.writeCreatedEntity(mutation.request, key)
          : await this.writeUpdatedEntity(mutation.request, undefined, key);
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
    receipt?: EntityMutationReceiptKey,
  ): Promise<EntityMutationResult> {
    const plan = await this.prepareCreate(request, receipt);

    await this.mutationAdmission?.assertMutationAdmission({
      operation: "create",
      entityType: plan.entity.entityType,
      entityId: plan.entity.id,
    });

    await this.commitCreate(plan);
    return this.afterCreateCommit(plan);
  }

  /** Fill, validate and serialize a create, and resolve its final ID. */
  private async prepareCreate<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
    receipt: EntityMutationReceiptKey | undefined,
  ): Promise<EntityCreatePlan> {
    const { entity, options, stagedAsset } = request;
    options?.signal?.throwIfAborted();
    const condition =
      options?.conditionalWrite &&
      entityWriteConditionSchema.parse(options.conditionalWrite);
    if (
      condition &&
      (condition.expectedRevision !== null ||
        options.deduplicateId ||
        !entity.id)
    ) {
      throw new Error(
        "Conditional creation requires an explicit ID, an absent precondition, and no deduplication",
      );
    }
    const precondition: EntityWritePrecondition | undefined = condition
      ? {
          ...condition,
          entityType: entity.entityType,
          entityId: entity.id ?? "",
        }
      : undefined;
    this.logger.debug(`Creating entity of type: ${entity["entityType"]}`);

    const assertGroupingsCurrent =
      this.entityRegistry.captureGroupingWriteGuard(entity.entityType);
    // A missing ID or timestamp is filled; the content hash is always recomputed.
    const now = new Date().toISOString();
    const current = this.entitySerializer.asDocument(
      this.entitySerializer.withoutRetiredFields(entity),
      options?.contentForm,
    );
    const entityWithDefaults = {
      ...current,
      id: entity.id ?? createId(),
      created: entity.created ?? now,
      updated: entity.updated ?? now,
      contentHash: computeContentHash(current.content),
    };

    const validatedEntity = this.entityRegistry.validateEntity(
      entity["entityType"],
      entityWithDefaults,
    );

    await validatePersist(this.entityRegistry, validatedEntity, "create");
    options?.signal?.throwIfAborted();

    const { markdown, metadata } =
      this.entitySerializer.prepareEntityForStorage(
        validatedEntity,
        validatedEntity.entityType,
      );

    const contentHash = computeContentHash(markdown);
    const stagedUpload = this.resolveStagedUpload(
      validatedEntity.entityType,
      validatedEntity.content,
      markdown,
      stagedAsset,
    );

    const finalId = options?.deduplicateId
      ? await this.resolveUniqueId(
          validatedEntity.id,
          validatedEntity.entityType,
        )
      : validatedEntity.id;

    return {
      entity: { ...validatedEntity, id: finalId },
      options,
      precondition,
      receipt,
      assertGroupingsCurrent,
      markdown,
      metadata,
      contentHash,
      stagedUpload,
    };
  }

  /**
   * Commit the created row with its FTS, both durable journals and its
   * receipt in one transaction.
   */
  private async commitCreate(plan: EntityCreatePlan): Promise<void> {
    const { entity, options, precondition, receipt, markdown, metadata } = plan;
    await this.projectionStore.withDirtyInput(
      this.dirtyUpsert(plan),
      async (transaction) => {
        if (receipt)
          await this.mutationReceipts.assertVacant(transaction, receipt);
        if (precondition)
          await assertEntityWriteCondition(transaction, precondition, entity);
        await this.guardEntityWrite(transaction, plan);
        // Cancellation after this boundary must not split the entity from its journals.
        await transaction.insert(entities).values({
          id: entity.id,
          entityType: entity.entityType,
          content: markdown,
          contentHash: plan.contentHash,
          visibility: entity.visibility,
          metadata,
          created: new Date(entity.created).getTime(),
          updated: new Date(entity.updated).getTime(),
        });
        await this.recordEntityUpsert(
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

    await this.emitEntityEvent(entityCreatedChannel, {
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
        entity,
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
    receipt?: EntityMutationReceiptKey,
  ): Promise<EntityMutationResult> {
    const prepared = await this.prepareUpdate(request, fold, receipt);
    if (prepared.stale) return contentConflict(prepared.entityId);
    const { plan } = prepared;
    if (plan.unchanged) return this.refreshUnchangedEntity(plan);

    await this.mutationAdmission?.assertMutationAdmission({
      operation: "update",
      entityType: plan.entity.entityType,
      entityId: plan.entity.id,
    });

    if ((await this.commitUpdate(plan)) === "stale")
      return contentConflict(plan.entity.id);
    return this.afterUpdateCommit(plan);
  }

  /** The markdown an update replaces, when it is stored. */
  private async storedContent(entity: BaseEntity): Promise<string | undefined> {
    const rows = await this.db
      .select({ content: entities.content })
      .from(entities)
      .where(
        and(
          eq(entities.id, entity.id),
          eq(entities.entityType, entity.entityType),
        ),
      )
      .limit(1);
    return rows.at(0)?.content;
  }

  /**
   * Validate and serialize an update, read the row it replaces, and settle
   * every check that can refuse or skip it before a transaction opens.
   */
  private async prepareUpdate<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
    fold: FoldRemoval | undefined,
    receipt: EntityMutationReceiptKey | undefined,
  ): Promise<PreparedEntityUpdate> {
    const { entity, options, stagedAsset } = request;
    options?.signal?.throwIfAborted();
    const condition =
      options?.conditionalWrite &&
      entityWriteConditionSchema.parse(options.conditionalWrite);
    if (
      condition &&
      (condition.expectedRevision === null ||
        options.expectedContentHash !== undefined)
    ) {
      throw new Error(
        "Conditional replacement requires a revision and cannot combine preconditions",
      );
    }
    const precondition: EntityWritePrecondition | undefined = condition
      ? { ...condition, entityType: entity.entityType, entityId: entity.id }
      : undefined;
    this.logger.debug(
      `Updating entity: ${entity.entityType} with ID ${entity.id}`,
    );

    const assertGroupingsCurrent =
      this.entityRegistry.captureGroupingWriteGuard(entity.entityType);
    // Validate and serialize first to compute the new content hash
    const form = options?.contentForm;
    const written = this.entitySerializer.asDocument(
      this.entitySerializer.withoutRetiredFields(entity),
      form,
    );
    const current = this.entitySerializer.withFrontmatterWrites(
      written,
      this.entitySerializer.carriesFrontmatter(written, form)
        ? await this.storedContent(entity)
        : undefined,
    );
    const updatedEntity = {
      ...current,
      updated: new Date().toISOString(),
      contentHash: computeContentHash(current.content),
    };

    const validatedEntity = this.entityRegistry.validateEntity(
      entity.entityType,
      updatedEntity,
    );

    await validatePersist(this.entityRegistry, validatedEntity, "update");
    options?.signal?.throwIfAborted();

    const stored = this.entitySerializer.keepsStoredFrontmatter(
      validatedEntity,
      form,
    )
      ? await this.storedContent(validatedEntity)
      : undefined;
    const { markdown, metadata } =
      this.entitySerializer.prepareEntityForStorage(
        validatedEntity,
        validatedEntity.entityType,
        stored,
      );

    const contentHash = computeContentHash(markdown);

    // Skip update only when all persisted fields are unchanged. Metadata-only
    // updates can leave serialized markdown/contentHash unchanged for adapters
    // that preserve frontmatter from content, but those DB metadata changes must
    // still persist for filtering/projections.
    const existing = await this.db
      .select({
        contentHash: entities.contentHash,
        visibility: entities.visibility,
        metadata: entities.metadata,
      })
      .from(entities)
      .where(
        and(
          eq(entities.id, validatedEntity.id),
          eq(entities.entityType, validatedEntity.entityType),
        ),
      )
      .limit(1);

    const existingEntity = existing.at(0);

    if (!existingEntity) {
      if (precondition)
        throw new EntityWriteConflictError(
          precondition.entityType,
          precondition.entityId,
        );
      throw new Error(
        `Entity not found: ${validatedEntity.entityType}:${validatedEntity.id}`,
      );
    }

    if (
      options?.expectedContentHash !== undefined &&
      existingEntity.contentHash !== options.expectedContentHash
    ) {
      this.logger.debug(
        `Skipping stale update for ${validatedEntity.entityType}:${validatedEntity.id}`,
      );
      return { stale: true, entityId: validatedEntity.id };
    }

    if (
      fold &&
      (validatedEntity.visibility !== fold.prior.visibility ||
        existingEntity.visibility !== fold.prior.visibility)
    ) {
      throw new EntityWriteConflictError(
        validatedEntity.entityType,
        validatedEntity.id,
      );
    }
    const stagedUpload = this.resolveStagedUpload(
      validatedEntity.entityType,
      validatedEntity.content,
      markdown,
      stagedAsset,
    );

    return {
      stale: false,
      plan: {
        entity: validatedEntity,
        options,
        precondition,
        fold,
        receipt,
        assertGroupingsCurrent,
        markdown,
        metadata,
        contentHash,
        stagedUpload,
        previousMetadata: existingEntity.metadata,
        unchanged:
          !options?.replaceInstance &&
          !precondition &&
          !receipt &&
          existingEntity.contentHash === contentHash &&
          existingEntity.visibility === validatedEntity.visibility &&
          stableJson(existingEntity.metadata) === stableJson(metadata),
      },
    };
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
        await this.bindAssetContent(
          transaction,
          entity.entityType,
          plan.markdown,
          plan.stagedUpload,
        );
        options?.signal?.throwIfAborted();
        await this.pruneFtsIndexIfExcluded(
          transaction,
          entity.id,
          entity.entityType,
        );
        return this.persistEntityExport(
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
      await this.emitEntityEvent(entityUpdatedChannel, {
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
   * after preparation commits nothing and reports "stale".
   */
  private async commitUpdate(
    plan: EntityUpdatePlan,
  ): Promise<"committed" | "stale"> {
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
      await this.projectionStore.withDirtyInputs(
        [
          this.dirtyUpsert(plan),
          ...(fold
            ? [
                this.dirtyDelete(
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
          await this.guardEntityWrite(transaction, plan);
          // Cancellation after this boundary must not split the entity from its journals.
          const updateResult = await transaction
            .update(entities)
            .set({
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
            await this.recordEntityRemoval(
              transaction,
              { entityType: fold.prior.entityType, entityId: fold.prior.id },
              options?.persistenceOrigin,
            );
          }
          await this.recordEntityUpsert(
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
      return "stale";
    }
    return "committed";
  }

  private async afterUpdateCommit(
    plan: EntityUpdatePlan,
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
      await this.emitEntityEvent(entityDeletedChannel, {
        entityType: fold.prior.entityType,
        entityId: fold.prior.id,
        entity: fold.prior,
        eventContext: options?.eventContext,
      });
    this.logger.debug(
      `Updated entity ${entity.entityType}:${entity.id} immediately`,
    );
    await this.versionsFollow(entity);

    await this.emitEntityEvent(entityUpdatedChannel, {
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
   * An entry's language versions, as stored: the `translation` rows named
   * `<type>:<entry id>:<language>`, never those of an entry nested under
   * it. None for a type that translates nothing.
   */
  private async versionsOf(
    entityType: string,
    entityId: string,
    db: Pick<EntityDB, "select"> = this.db,
  ): Promise<Array<{ id: string; visibility: string }>> {
    if (
      entityType === TRANSLATION_TYPE ||
      this.entityRegistry.getEntityTypeConfig(entityType).translatable !== true
    )
      return [];
    const prefix = `${entityType}:${entityId}:`;
    return db
      .select({ id: entities.id, visibility: entities.visibility })
      .from(entities)
      .where(
        and(
          eq(entities.entityType, TRANSLATION_TYPE),
          sql`substr(${entities.id}, 1, ${prefix.length}) = ${prefix}`,
          sql`instr(substr(${entities.id}, ${prefix.length + 1}), ':') = 0`,
        ),
      );
  }

  /** Bring an entry's language versions to its visibility. */
  private async versionsFollow(entity: BaseEntity): Promise<void> {
    const behind = (await this.versionsOf(entity.entityType, entity.id)).filter(
      ({ visibility }) => visibility !== entity.visibility,
    );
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
        await this.updateEntity({
          entity: { ...version, visibility: entity.visibility },
        });
    }, Promise.resolve());
  }

  /** Direct dependents only: each contained entry may have its own versions. */
  private async dependentsOf(
    { entityType: containerType, id: containerId }: DeleteEntityRequest,
    db: Pick<EntityDB, "select"> = this.db,
  ): Promise<DeleteEntityRequest[]> {
    const prefix = `${containerId}:`;
    const containedTypes = [...this.entityRegistry.getContainment()]
      .filter(([, container]) => container === containerType)
      .map(([type]) => type);
    const contents = await Promise.all(
      containedTypes.map(async (type) =>
        (
          await db
            .select({ id: entities.id })
            .from(entities)
            .where(
              and(
                eq(entities.entityType, type),
                sql`substr(${entities.id}, 1, ${prefix.length}) = ${prefix}`,
              ),
            )
        ).map(({ id }) => ({ entityType: type, id })),
      ),
    );
    const versions = await this.versionsOf(containerType, containerId, db);
    return [
      ...contents.flat(),
      ...versions.map(({ id }) => ({ entityType: TRANSLATION_TYPE, id })),
    ];
  }

  /** Admit and snapshot the whole cascade before opening the write transaction. */
  private async planDeletes(
    request: DeleteEntityRequest,
    plans: EntityDeletePlan[],
  ): Promise<void> {
    const plan = await this.prepareDelete(request);
    if (!plan) return;
    const persistenceOrigin = plan.options?.persistenceOrigin;
    for (const dependent of await this.dependentsOf(plan)) {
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
    if (!plans.length || !(await this.commitDelete(plans))) return false;

    for (const { entityType, id } of plans)
      this.embeddingIndex.cancelRetry(entityType, id);
    await this.notifyProjectionScheduler();
    for (const { entityType, id, prior, options } of plans) {
      await this.emitEntityEvent(entityDeletedChannel, {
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
  ): Promise<boolean> {
    try {
      await this.projectionStore.withDirtyInputs(
        plans.map(({ entityType, id, stored }) =>
          this.dirtyDelete(
            { entityType, entityId: id },
            entityRevision(stored),
          ),
        ),
        async (transaction) => {
          for (const plan of plans) {
            const { entityType, id, stored, options } = plan;
            // Children were scheduled before their parents, so anything
            // still here was not part of the admitted deletion.
            if ((await this.dependentsOf(plan, transaction)).length > 0)
              throw new StaleEntityUpdateError();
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
            await this.recordEntityRemoval(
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
    }
    return true;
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
          await this.emitEntityEvent(entityDeletedChannel, {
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
        await this.emitEntityEvent(entityUpdatedChannel, {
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

  /**
   * Bring one type's stored rows to the form it writes now, page by page:
   * a row whose stored document differs from the document a write of it
   * would store is rewritten quietly. Only its content and content hash
   * change; `updated` and metadata stay, no entity event is sent, so no
   * projection or derived job is queued, and the row is marked for export.
   * Its embedding is kept when only the framing changed, else it is
   * embedded again. A row that does not decode is logged and left as
   * stored.
   */
  public async rewriteStoredForms(
    entityType: string,
    after?: string,
  ): Promise<StoredFormRewrite> {
    if (
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage !==
      undefined
    )
      return { rewritten: 0, restated: [] };
    const rows = await this.db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.entityType, entityType),
          after === undefined ? undefined : gt(entities.id, after),
        ),
      )
      .orderBy(asc(entities.id))
      .limit(STORED_FORM_REWRITE_PAGE);
    const page = await rows.reduce<Promise<StoredFormRewrite>>(
      async (total, row) => {
        const sum = await total;
        const outcome = await this.rewriteStoredForm(normalizeEntityRow(row));
        return outcome === "unchanged"
          ? sum
          : {
              rewritten: sum.rewritten + 1,
              restated: [...sum.restated, outcome],
            };
      },
      Promise.resolve<StoredFormRewrite>({ rewritten: 0, restated: [] }),
    );
    const tail = rows.at(-1);
    if (!tail || rows.length < STORED_FORM_REWRITE_PAGE) return page;
    const rest = await this.rewriteStoredForms(
      entityType,
      normalizeEntityRow(tail).id,
    );
    return {
      rewritten: page.rewritten + rest.rewritten,
      restated: [...page.restated, ...rest.restated],
    };
  }

  /** One row's quiet rewrite. */
  private async rewriteStoredForm(
    row: EntityData,
  ): Promise<RestatedEntity | "unchanged"> {
    let canonical: string;
    try {
      canonical = this.entitySerializer.serializeEntity(
        this.entitySerializer.reconstructEntity(row, true),
      );
    } catch (error) {
      this.logger.warn("Stored entity left in its stored form", {
        entityType: row.entityType,
        id: row.id,
        error: getErrorMessage(error),
      });
      return "unchanged";
    }
    if (canonical === row.content) return "unchanged";
    const framingOnly = framedDocument(row.content) === canonical;
    return this.storeRestatement(row, canonical, framingOnly);
  }

  /**
   * Restate one entity with a new body, quietly, as the rewrite on start
   * writes: for a body its codec passes through and something outside it
   * lays out (a site section's template). Nothing when the stored document
   * would not change, or the row changed since it was read.
   */
  public async restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    const [stored] = await this.db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.id, request.id),
          eq(entities.entityType, request.entityType),
        ),
      )
      .limit(1);
    if (!stored) return null;
    const row = normalizeEntityRow(stored);
    const canonical = this.entitySerializer.serializeEntity({
      ...this.entitySerializer.reconstructEntity(row, true),
      content: this.entitySerializer.asDocument(
        { entityType: request.entityType, content: request.body },
        "body",
      ).content,
    });
    if (canonical === row.content) return null;
    const restated = await this.storeRestatement(row, canonical, false);
    return restated === "unchanged" ? null : restated;
  }

  /** A restated document stored quietly: content and hash only, exported. */
  private async storeRestatement(
    row: EntityData,
    canonical: string,
    framingOnly: boolean,
  ): Promise<RestatedEntity | "unchanged"> {
    const contentHash = computeContentHash(canonical);
    // A write since the row was read wins: the rewrite only replaces the
    // document it read.
    const committed = await this.projectionStore.runTransaction(
      async (transaction) => {
        const result = await transaction
          .update(entities)
          .set({ content: canonical, contentHash })
          .where(
            and(
              eq(entities.id, row.id),
              eq(entities.entityType, row.entityType),
              eq(entities.contentHash, row.contentHash),
            ),
          );
        if (Number(result.rowsAffected) === 0) return false;
        await this.syncFtsIndex(transaction, {
          entityId: row.id,
          entityType: row.entityType,
          content: canonical,
          contentHash,
          metadata: row.metadata,
        });
        await this.persistEntityExport(
          transaction,
          {
            entityType: row.entityType,
            entityId: row.id,
            operation: "upsert",
          },
          undefined,
        );
        return true;
      },
    );
    if (!committed) return "unchanged";
    if (framingOnly) {
      await this.embeddingIndex.retag(
        row.entityType,
        row.id,
        row.contentHash,
        contentHash,
      );
    } else {
      await this.enqueueEmbedding(
        {
          entityId: row.id,
          entityType: row.entityType,
          contentHash,
          operation: "update",
          // A restatement: the fresh embedding is not new meaning.
          restated: true,
        },
        undefined,
      );
    }
    return {
      entityType: row.entityType,
      entityId: row.id,
      previousHash: row.contentHash,
      contentHash,
    };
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

  private resolveStagedUpload(
    entityType: string,
    entityContent: string,
    storedContent: string,
    stagedAsset: CreateEntityRequest<BaseEntity>["stagedAsset"],
  ): StagedUpload | undefined {
    const assetBacked =
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage ===
      "asset";
    if (!stagedAsset) return undefined;
    if (!assetBacked) {
      throw new Error(
        `Entity type ${entityType} is not registered for asset-backed storage`,
      );
    }
    if (
      entityContent !== stagedAsset.ref ||
      storedContent !== stagedAsset.ref
    ) {
      throw new Error(
        `Staged asset ${stagedAsset.ref} does not match canonical ${entityType} content`,
      );
    }
    return this.assetRepository.claimedUpload(stagedAsset);
  }

  private async bindAssetContent(
    transaction: AssetTransaction,
    entityType: string,
    storedContent: string,
    stagedUpload?: StagedUpload,
  ): Promise<void> {
    if (
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage !==
      "asset"
    ) {
      return;
    }
    await this.assetRepository.bindEntityContent(
      transaction,
      storedContent,
      stagedUpload,
    );
  }

  /**
   * The last refusals before an entity row is written, inside its transaction:
   * asset binding, the caller's guard over the final persisted fields,
   * cancellation, and grouping currency.
   */
  private async guardEntityWrite(
    transaction: EntityTransaction,
    write: EntityWriteGuard,
  ): Promise<void> {
    const { entity, markdown, contentHash, metadata, options } = write;
    await this.bindAssetContent(
      transaction,
      entity.entityType,
      markdown,
      write.stagedUpload,
    );
    await options?.beforeWrite?.({
      ...entity,
      content: markdown,
      contentHash,
      metadata,
    });
    options?.signal?.throwIfAborted();
    await write.assertGroupingsCurrent();
    options?.signal?.throwIfAborted();
  }

  /** Index, journal and receipt an entity row written in this transaction. */
  private async recordEntityUpsert(
    transaction: EntityTransaction,
    write: {
      operation: "create" | "update";
      entityType: string;
      entityId: string;
      markdown: string;
      contentHash: string;
      metadata: Record<string, unknown>;
    },
    receipt: EntityMutationReceiptKey | undefined,
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    const { operation, entityType, entityId } = write;
    await this.syncFtsIndex(transaction, {
      entityId,
      entityType,
      content: write.markdown,
      contentHash: write.contentHash,
      metadata: write.metadata,
    });
    await this.persistEntityExport(
      transaction,
      { entityType, entityId, operation: "upsert" },
      origin,
    );
    if (receipt)
      await this.mutationReceipts.record(transaction, receipt, {
        operation,
        entityType,
        entityId,
      });
  }

  /** Unindex and journal an entity row deleted in this transaction. */
  private async recordEntityRemoval(
    transaction: EntityTransaction,
    target: { entityType: string; entityId: string },
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    await this.deleteFtsIndex(transaction, target.entityId, target.entityType);
    await this.persistEntityExport(
      transaction,
      { ...target, operation: "delete" },
      origin,
    );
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

  /**
   * Synchronize FTS independently from vector embedding policy. A type found
   * by its file's text is indexed by the text read from the file this row
   * names, or not at all until it is read: a title edit keeps the text, a new
   * file waits for its reading.
   */
  private async syncFtsIndex(
    database: Pick<EntityDB, "run" | "select" | "insert">,
    target: {
      entityId: string;
      entityType: string;
      content: string;
      contentHash: string;
      metadata: Record<string, unknown>;
    },
  ): Promise<void> {
    const { entityId, entityType } = target;
    await this.deleteFtsIndex(database, entityId, entityType);
    const text = await this.indexedContent(database, target);
    if (text === undefined) return;
    await insertEntityFts(database, entityType, entityId, text);
  }

  /** The text a row is found by in full-text search, if any. */
  private async indexedContent(
    database: Pick<EntityDB, "select" | "insert">,
    target: {
      entityType: string;
      content: string;
      contentHash: string;
      metadata: Record<string, unknown>;
    },
  ): Promise<string | undefined> {
    const reader = this.entityRegistry.getAdapter(target.entityType).readText;
    if (reader) {
      if (!reader.appliesTo(target.metadata)) return undefined;
      return indexedText(await readTextOf(database, target.contentHash));
    }
    return this.isFullTextSearchable(target.entityType)
      ? target.content
      : undefined;
  }

  private async pruneFtsIndexIfExcluded(
    database: Pick<EntityDB, "run">,
    entityId: string,
    entityType: string,
  ): Promise<void> {
    if (this.isFullTextSearchable(entityType)) return;
    // Its row holds read text, which an unchanged write leaves as it is.
    if (this.entityRegistry.getAdapter(entityType).readText) return;
    await this.deleteFtsIndex(database, entityId, entityType);
  }

  private async deleteFtsIndex(
    database: Pick<EntityDB, "run">,
    entityId: string,
    entityType: string,
  ): Promise<void> {
    await deleteEntityFts(database, entityType, entityId);
  }

  /** Whether a row's content is its full-text row; a type read from its file indexes the text instead. */
  private isFullTextSearchable(entityType: string): boolean {
    return (
      this.entityRegistry.getEntityTypeConfig(entityType).fullTextSearchable !==
        false &&
      this.entityRegistry.getAdapter(entityType).readText === undefined
    );
  }

  /**
   * Find a unique ID by appending -2, -3, etc. if the base ID already exists.
   */
  private async resolveUniqueId(
    baseId: string,
    entityType: string,
  ): Promise<string> {
    const exists = await this.entityQueries.entityExists(entityType, baseId);

    if (!exists) {
      return baseId;
    }

    // Try suffixes -2, -3, ... up to a reasonable limit
    for (let suffix = 2; suffix <= 100; suffix++) {
      const candidateId = `${baseId}-${suffix}`;
      const taken = await this.entityQueries.entityExists(
        entityType,
        candidateId,
      );

      if (!taken) {
        this.logger.debug(`Deduplicated entity ID: ${baseId} → ${candidateId}`);
        return candidateId;
      }
    }

    // Extremely unlikely fallback: append random suffix
    const fallbackId = `${baseId}-${createId().slice(0, 8)}`;
    this.logger.warn(
      `Could not deduplicate entity ID after 100 attempts, using random suffix: ${fallbackId}`,
    );
    return fallbackId;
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

  /** The projection dirty input that journals an entity row being written. */
  private dirtyUpsert(
    write: Pick<EntityWriteGuard, "entity" | "contentHash" | "metadata">,
  ): MarkProjectionDirtyInput {
    return {
      sourceType: write.entity.entityType,
      sourceId: write.entity.id,
      revision: entityRevision({
        contentHash: write.contentHash,
        metadata: write.metadata,
        visibility: write.entity.visibility,
      }),
      operation: "upsert",
      markedAt: this.projectionNow(),
    };
  }

  /** The projection dirty input that journals the removal of `revision`. */
  private dirtyDelete(
    target: { entityType: string; entityId: string },
    revision: string,
  ): MarkProjectionDirtyInput {
    return {
      sourceType: target.entityType,
      sourceId: target.entityId,
      revision: `deleted:${revision}`,
      operation: "delete",
      markedAt: this.projectionNow(),
    };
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

    const revision = entityRevision({
      contentHash: priorData.contentHash,
      metadata: priorData.metadata,
      visibility: priorData.visibility,
    });
    try {
      await this.projectionStore.withDirtyInputs(
        [
          this.dirtyDelete({ entityType, entityId: id }, revision),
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
          await transaction
            .insert(entities)
            .values({ ...row, id: newId, sharingKey: null });
          await transaction
            .delete(entities)
            .where(
              and(eq(entities.entityType, entityType), eq(entities.id, id)),
            );
          await this.recordEntityRemoval(
            transaction,
            { entityType, entityId: id },
            options?.persistenceOrigin,
          );
          await this.recordEntityUpsert(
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
    await this.emitEntityRenamed({
      entityType,
      entityId: newId,
      previousId: id,
      entity,
      eventContext: options?.eventContext,
    });
    return { renamed: true };
  }

  private async emitEntityRenamed(
    change: EntityChange & { previousId: string },
  ): Promise<void> {
    if (!this.messageBus) return;
    const { entityType, entityId, previousId, entity, eventContext } = change;
    try {
      await broadcastChannel(
        this.messageBus,
        entityRenamedChannel,
        {
          entityType,
          entityId,
          previousId,
          ...(eventContext?.conversationId
            ? { conversationId: eventContext.conversationId }
            : {}),
          ...(eventContext?.channelId
            ? { channelId: eventContext.channelId }
            : {}),
          ...(eventContext?.runId ? { runId: eventContext.runId } : {}),
          ...(eventContext?.toolCallId
            ? { toolCallId: eventContext.toolCallId }
            : {}),
          ...(eventContext?.actor ? { actor: eventContext.actor } : {}),
          ...(eventContext?.interfaceType
            ? { interfaceType: eventContext.interfaceType }
            : {}),
          ...(entity ? { entity: { ...entity } } : {}),
        },
        "entity-service",
      );
    } catch (error) {
      // As for every lifecycle event: delivery is a wake-up, and the durable
      // journals carry the change without it.
      this.logger.error(
        `Failed to publish ${entityRenamedChannel.name} for ${entityType}:${entityId}`,
        error,
      );
    }
  }

  /**
   * Broadcast an entity lifecycle event via the message bus
   */
  /** Say an entry is found by its file's text, for what describes or uses it. */
  private async announceFileTextRead(entry: {
    entityType: string;
    entityId: string;
  }): Promise<void> {
    if (!this.messageBus) return;
    try {
      await broadcastChannel(
        this.messageBus,
        fileTextReadChannel,
        entry,
        "entity-service",
      );
    } catch (error) {
      // The reading is stored; what listens catches up at its next start.
      this.logger.error(
        `Failed to publish ${fileTextReadChannel.name} for ${entry.entityType}:${entry.entityId}`,
        error,
      );
    }
  }

  private async emitEntityEvent(
    channel: Channel<EntityChangePayload>,
    change: EntityChange,
  ): Promise<void> {
    if (!this.messageBus) {
      return;
    }

    const { entityType, entityId, entity, previousMetadata, eventContext } =
      change;
    this.logger.debug(`Emitting ${channel.name} for ${entityType}:${entityId}`);

    const payload: EntityChangePayload = {
      entityType,
      entityId,
      ...(eventContext?.conversationId
        ? { conversationId: eventContext.conversationId }
        : {}),
      ...(eventContext?.channelId ? { channelId: eventContext.channelId } : {}),
      ...(eventContext?.runId ? { runId: eventContext.runId } : {}),
      ...(eventContext?.toolCallId
        ? { toolCallId: eventContext.toolCallId }
        : {}),
      ...(eventContext?.actor ? { actor: eventContext.actor } : {}),
      ...(eventContext?.interfaceType
        ? { interfaceType: eventContext.interfaceType }
        : {}),
      ...(entity ? { entity: { ...entity } } : {}),
      ...(previousMetadata ? { previousMetadata } : {}),
    };

    try {
      await broadcastChannel(
        this.messageBus,
        channel,
        payload,
        "entity-service",
      );
    } catch (error) {
      // Lifecycle delivery is a wake-up optimization. The durable export and
      // projection journals remain available for startup/periodic recovery.
      this.logger.error(
        `Failed to publish ${channel.name} for ${entityType}:${entityId}`,
        error,
      );
    }
  }

  private async persistEntityExport(
    transaction: EntityExportTransaction,
    target: {
      entityType: string;
      entityId: string;
      operation: "upsert" | "delete";
    },
    origin: EntityJobOptions["persistenceOrigin"],
  ): Promise<void> {
    if (origin === "directory-sync") {
      await this.entityExportStore.clear(transaction, target);
      return;
    }
    await this.entityExportStore.record(transaction, {
      ...target,
      markedAt: this.projectionNow(),
    });
  }
}
