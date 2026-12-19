import { internalFullScope } from "./internal-scope";
import type { PublishGate } from "./published-condition";
import type {
  AssetRef,
  AssetSource,
  AssetStat,
  AssetVerification,
  StageAssetOptions,
  StagedAsset,
} from "@brains/assets";
import type {
  QueryGroupingCatalogRequest,
  QueryGroupingMembersRequest,
  EntityGroupingCatalog,
  EntityGroupingUsage,
  QueryGroupingUsageRequest,
} from "./entity-grouping";
import { SHELL_CHANNELS } from "@brains/contracts";
import { reprojectGroupings } from "./grouping-reprojection";
import { GroupingReprojection } from "./grouping-reprojection-coordinator";
import type { GroupingProjectionTarget } from "./grouping-projection-state";
import { getErrorMessage } from "@brains/utils/error";
import type { Client } from "@libsql/client";
import { applySqlitePragmas } from "@brains/db";
import { createEntityDatabase, ensureFtsTable, type EntityDB } from "./db";
import {
  createEmbeddingDatabase,
  migrateEmbeddingDatabase,
  attachEmbeddingDatabase,
  dbUrlToPath,
  type EmbeddingDB,
} from "./db/embedding-db";
import type {
  EntityDbConfig,
  BaseEntity,
  ContentVisibility,
  SearchResult,
  SearchOptions,
  EntityMutationResult,
  EntityWriteSnapshot,
  StoreEmbeddingData,
  EmbeddingBackfillResult,
  IndexReadinessOptions,
  IndexReadinessStatus,
  EntityService as IEntityService,
  EntityEventBus,
  GetEntityRequest,
  GetEntityRawRequest,
  ProjectionOwnedEntityRequest,
  ListEntitiesRequest,
  QueryEntityHierarchyRequest,
  EntityHierarchyPage,
  EntityGroupingMembers,
  CountEntitiesRequest,
  DeleteEntityRequest,
  RenameEntityRequest,
  RenameEntityResult,
  FoldEntityRequest,
  ApplyEntityMutationOnceRequest,
  EntitySearchRequest,
  SearchWithDistancesRequest,
  SearchQueryVector,
  NearestEntity,
  NearestToEntityRequest,
  ProjectSemanticSpaceRequest,
  SemanticSpaceProjection,
  CreateEntityRequest,
  CreateEntityFromMarkdownRequest,
  UpdateEntityRequest,
  UpsertEntityRequest,
  EntityTypeConfig,
  EntityMutationAdmission,
  BulkMutationInput,
  DurableBulkMutationChildInput,
  DurableBulkMutationRootInput,
  ProjectionBatchRecoveryResult,
  ProjectionBatchRootReader,
  SettleDurableBulkMutationChildInput,
  EntityExportIntent,
  AcknowledgeEntityExportsRequest,
  EntityRegistry as IEntityRegistry,
  EntitySchema,
} from "./types";
import { embeddings } from "./schema/embeddings";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import { sql } from "drizzle-orm";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import { RetryScope } from "@brains/utils/retry-backoff";
import type {
  EmbeddingDocument,
  EmbeddingIdentity,
  IEmbeddingService,
} from "./embedding-types";
import type { IJobQueueService } from "@brains/job-queue";
import { EmbeddingJobHandler } from "./handlers/embeddingJobHandler";
import { ReadTextJobHandler } from "./handlers/readTextJobHandler";
import { readTextsOf } from "./entity-read-text";
import { EntitySearch } from "./entity-search";
import { TextSimilarity } from "./text-similarity";
import { EntitySerializer, framedDocument } from "./entity-serializer";
import {
  currentSharingTarget,
  prepareSharingTarget,
  readGrantedEntityData,
  type SharingRecord,
  type SharingTarget,
} from "./entity-sharing";
import { unwrittenFields } from "./frontmatter-extensions";
import { EntityQueries } from "./entity-queries";
import { EntityMutations, validatePersist } from "./entity-mutations";
import type {
  EntityReadText,
  FixedVisibilityRepair,
  RestatedEntity,
  RetiredFieldRewrite,
  StoredFormRewrite,
} from "./types";
import { storedFileExtension } from "./yaml-storage";
import {
  entityMutationReceiptKeySchema,
  type EntityMutationReceipt,
  type EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import { snapshotEntityMutation } from "./entity-mutation-request";
import { ProjectionStore } from "./projection-store";
import { EntityExportStore } from "./entity-export-store";
import { SqliteAssetRepository } from "./sqlite-asset-repository";
import { ContentResolver, shouldResolveContent } from "./lib/content-resolver";
import { Cause, Effect, Exit } from "@brains/utils/effect";
import { makeIndexReadinessPollingEffect } from "./index-readiness";
import { acquireDatabaseLease, type HeldDatabaseLease } from "./database-lease";

/**
 * Options for creating an EntityService instance
 */
export interface EntityServiceOptions {
  embeddingService: IEmbeddingService;
  /** Disable provider-backed indexing while retaining lexical search. */
  embeddingsEnabled?: boolean | undefined;
  entityRegistry: IEntityRegistry;
  logger?: Logger;
  jobQueueService?: IJobQueueService;
  messageBus?: EntityEventBus;
  mutationAdmission?: EntityMutationAdmission;
  /** Clock used for durable projection-ingress timestamps. */
  projectionNow?: (() => number) | undefined;
  dbConfig: EntityDbConfig;
  /** Embedding database config. Embeddings are stored in a dedicated
   *  database file, separate from entities. */
  embeddingDbConfig: EntityDbConfig;
}

/**
 * EntityService coordinates entity operations by delegating to:
 * - EntityQueries: database read operations
 * - EntityMutations: database write operations
 * - EntitySearch: vector similarity search
 * - EntitySerializer: markdown serialization
 * - ContentResolver: entity reference resolution
 */

export class EntityService implements IEntityService {
  private db: EntityDB;
  private dbClient: Client;
  private dbUrl: string;
  private searchDbClient: Client;
  private embeddingDb: EmbeddingDB;
  private embeddingDbClient: Client;
  // Assigned inside the constructor's try block: null until that succeeds, so
  // initialize() reports the failure instead of awaiting undefined.
  private dbInitPromise: Promise<void> | null = null;
  private readonly groupingReprojection: GroupingReprojection;
  private readonly groupingAbort = new AbortController();
  /** Background retries of refused embedding enqueues; close() stops them. */
  private readonly embeddingRetries: RetryScope;
  private entityRegistry: IEntityRegistry;
  private logger: Logger;
  private jobQueueService: IJobQueueService;

  private entitySearch: EntitySearch;
  private readonly similarity?: TextSimilarity;
  private entitySerializer: EntitySerializer;
  private entityQueries: EntityQueries;
  private entityMutations: EntityMutations;
  private readonly projectionStore: ProjectionStore;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly entityExportStore: EntityExportStore;
  private contentResolver: ContentResolver;
  private embeddingHandlerRegistered = false;
  private readTextHandlerRegistered = false;
  private indexReady = false;
  /** This process's lease on a local database file, held while it runs. */
  private databaseLease: HeldDatabaseLease | undefined;

  /**
   * Close the underlying database connections.
   */
  public close(): void {
    this.groupingAbort.abort(new Error("Entity service is closed"));
    // A row left behind expires; releaseDatabaseLease() is the clean stop.
    this.databaseLease?.stop();
    // Stops every pending retry now; an admitted enqueue settles on its own.
    void this.embeddingRetries.dispose();
    let firstError: unknown;
    let failed = false;
    try {
      if (this.embeddingHandlerRegistered) {
        this.jobQueueService.unregisterHandler(SHELL_CHANNELS.embedding);
        this.embeddingHandlerRegistered = false;
      }
      if (this.readTextHandlerRegistered) {
        this.jobQueueService.unregisterHandler(SHELL_CHANNELS.readText);
        this.readTextHandlerRegistered = false;
      }
    } catch (error) {
      firstError = error;
      failed = true;
    }
    try {
      this.embeddingDbClient.close();
    } catch (error) {
      if (!failed) firstError = error;
      failed = true;
    }
    try {
      this.searchDbClient.close();
    } catch (error) {
      if (!failed) firstError = error;
      failed = true;
    }
    try {
      this.dbClient.close();
    } catch (error) {
      if (!failed) firstError = error;
      failed = true;
    }
    if (failed) throw firstError;
  }

  public static createFresh(options: EntityServiceOptions): EntityService {
    return new EntityService(options);
  }

  private constructor(options: EntityServiceOptions) {
    const { db, client, url } = createEntityDatabase(options.dbConfig);
    this.db = db;
    this.dbClient = client;
    this.dbUrl = url;
    // Staging writes queue behind entity transactions instead of contending
    // with them for SQLite's write lock.
    this.assetRepository = new SqliteAssetRepository(this.db, {
      runWrite: <TResult>(write: () => Promise<TResult>): Promise<TResult> =>
        this.projectionStore.runSqliteWrite(write),
    });
    // A type that declares itself out of the content repo gets no files.
    const inContentRepo = (entityType: string): boolean =>
      !options.entityRegistry.hasEntityType(entityType) ||
      options.entityRegistry.getEntityTypeConfig(entityType).contentRepo !==
        false;
    this.entityExportStore = new EntityExportStore(
      this.db,
      options.projectionNow ?? Date.now,
      inContentRepo,
    );
    this.projectionStore = new ProjectionStore(
      this.db,
      options.mutationAdmission,
      options.projectionNow ?? Date.now,
      {
        assetRepository: this.assetRepository,
        prepareEntity: async (entity, operation): Promise<BaseEntity> => {
          await options.entityRegistry.ensureGroupingsCurrent(
            entity.entityType,
          );
          // Projection intents carry stored rows, not the adapter's typed
          // top-level fields. Restore those for validation but retain the
          // full persisted source and authoritative row identity/policy.
          //
          // Metadata sits between the two: an adapter may declare a required
          // top-level field its `fromMarkdown` does not reconstruct from
          // content, such as a note's `tags`, and carry it in metadata
          // instead. Without this, validating such a type would fail on a
          // field the row actually holds.
          const parsed = this.entitySerializer.deserializeEntity(
            entity.content,
            entity.entityType,
          );
          const validated = options.entityRegistry.validateEntity(
            entity.entityType,
            {
              ...parsed,
              ...entity.metadata,
              ...this.entitySerializer.withoutRetiredFields(entity),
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
          options.entityRegistry.getEntityTypeConfig(entityType)
            .binaryStorage === "asset",
        // A type found by its file's text is never indexed by its content.
        isFullTextSearchable: (entityType): boolean =>
          options.entityRegistry.getEntityTypeConfig(entityType)
            .fullTextSearchable !== false &&
          options.entityRegistry.getAdapter(entityType).readText === undefined,
      },
      inContentRepo,
    );

    let searchDbClient: Client | undefined;
    let embeddingDbClient: Client | undefined;
    try {
      // Search has a dedicated connection because libSQL replaces a client's
      // connection after every transaction, losing connection-local ATTACHes.
      const search = createEntityDatabase(options.dbConfig);
      searchDbClient = search.client;
      this.searchDbClient = search.client;

      // Set up separate embedding database
      const emb = createEmbeddingDatabase(options.embeddingDbConfig);
      embeddingDbClient = emb.client;
      this.embeddingDb = emb.db;
      this.embeddingDbClient = emb.client;

      this.entityRegistry = options.entityRegistry;
      this.groupingReprojection = new GroupingReprojection({
        pending: (): GroupingProjectionTarget[] =>
          this.entityRegistry.getPendingGroupingProjections(),
        complete: (targets): void =>
          this.entityRegistry.completeGroupingProjections(targets),
        refresh: async (): Promise<void> => {
          this.groupingAbort.signal.throwIfAborted();
          await this.initialize();
          await this.entityRegistry.ensureGroupingsCurrent();
        },
        project: (targets): Promise<void> =>
          reprojectGroupings(
            this.db,
            this.entityRegistry,
            targets,
            this.groupingAbort.signal,
          ),
      });
      this.logger = (options.logger ?? ConsoleLogger.getInstance()).child(
        "EntityService",
      );
      this.embeddingRetries = new RetryScope({ logger: this.logger });
      if (!options.jobQueueService) {
        throw new Error(
          "JobQueueService is required for EntityService initialization",
        );
      }
      this.jobQueueService = options.jobQueueService;

      this.entitySerializer = new EntitySerializer(
        this.entityRegistry,
        this.logger,
      );
      this.entityQueries = new EntityQueries({
        db: this.db,
        entityRegistry: this.entityRegistry,
        serializer: this.entitySerializer,
        logger: this.logger,
        embeddingDb: this.embeddingDb,
      });
      const embeddingsEnabled = options.embeddingsEnabled ?? true;
      if (embeddingsEnabled)
        this.similarity = new TextSimilarity(options.embeddingService);
      this.entitySearch = new EntitySearch(
        search.db,
        options.embeddingService,
        this.entitySerializer,
        this.logger,
        embeddingsEnabled,
        () => this.declaredPublishGates(),
        () => this.entityRegistry.getAllEntityTypes(),
        (hits) =>
          readTextsOf(
            search.db,
            hits
              .filter(
                (hit) =>
                  this.entityRegistry.getAdapter(hit.entityType).readText !==
                  undefined,
              )
              .map((hit) => hit.contentHash),
          ),
      );
      this.entityMutations = new EntityMutations({
        db: this.db,
        entityRegistry: this.entityRegistry,
        entitySerializer: this.entitySerializer,
        entityQueries: this.entityQueries,
        jobQueueService: this.jobQueueService,
        logger: this.logger,
        ...(options.messageBus && { messageBus: options.messageBus }),
        ...(options.mutationAdmission && {
          mutationAdmission: options.mutationAdmission,
        }),
        projectionStore: this.projectionStore,
        assetRepository: this.assetRepository,
        entityExportStore: this.entityExportStore,
        projectionNow: options.projectionNow ?? Date.now,
        embeddingDb: this.embeddingDb,
        embeddingsEnabled,
        embeddingRetries: this.embeddingRetries,
      });
      this.contentResolver = new ContentResolver(this.logger);

      if (options.embeddingsEnabled ?? true) {
        const embeddingJobHandler = EmbeddingJobHandler.createFresh(
          this,
          options.embeddingService,
          options.messageBus,
        );
        this.jobQueueService.registerHandler(
          SHELL_CHANNELS.embedding,
          embeddingJobHandler,
        );
        this.embeddingHandlerRegistered = true;
      }
      // Reading feeds full-text search as well, which runs without embeddings.
      this.jobQueueService.registerHandler(
        SHELL_CHANNELS.readText,
        new ReadTextJobHandler(async (data) => {
          await this.initialize();
          await this.entityMutations.fileText.read(data);
        }),
      );
      this.readTextHandlerRegistered = true;

      // Initialize databases (WAL, migrations, ATTACH) — awaited by Shell.initialize()
      this.dbInitPromise = this.initializeDatabase(
        options.embeddingDbConfig,
        options.embeddingService.identity,
      );
      // Failures surface in initialize(); this no-op handler only prevents an
      // unhandled rejection in the window before initialize() awaits.
      this.dbInitPromise.catch(() => {});
    } catch (error) {
      try {
        if (this.embeddingHandlerRegistered) {
          options.jobQueueService?.unregisterHandler(SHELL_CHANNELS.embedding);
          this.embeddingHandlerRegistered = false;
        }
        if (this.readTextHandlerRegistered) {
          options.jobQueueService?.unregisterHandler(SHELL_CHANNELS.readText);
          this.readTextHandlerRegistered = false;
        }
      } catch {
        // Preserve the construction failure after attempting all cleanup.
      }
      try {
        embeddingDbClient?.close();
      } catch {
        // Preserve the construction failure after attempting all cleanup.
      }
      try {
        searchDbClient?.close();
      } catch {
        // Preserve the construction failure after attempting all cleanup.
      }
      try {
        client.close();
      } catch {
        // Preserve the construction failure after attempting all cleanup.
      }
      throw error;
    }
  }

  /**
   * Wait for database initialization (WAL mode, migrations, indexes, ATTACH).
   * Called by Shell.initialize() before plugins load.
   */
  public async initialize(): Promise<void> {
    if (!this.dbInitPromise) {
      throw new Error(
        "Entity service database initialization never started; construction failed",
      );
    }
    await this.dbInitPromise;
  }

  private async initializeDatabase(
    embeddingDbConfig: EntityDbConfig,
    embeddingIdentity: EmbeddingIdentity,
  ): Promise<void> {
    // WAL pragmas are a performance setting — failure is non-fatal
    try {
      await applySqlitePragmas(this.dbClient, this.dbUrl);
    } catch (error) {
      this.logger.warn(
        "Failed to enable WAL mode for entity database (non-fatal)",
        error,
      );
    }
    try {
      await applySqlitePragmas(this.searchDbClient, this.dbUrl);
    } catch (error) {
      this.logger.warn(
        "Failed to configure entity search database (non-fatal)",
        error,
      );
    }
    try {
      await applySqlitePragmas(this.embeddingDbClient, embeddingDbConfig.url);
    } catch (error) {
      this.logger.warn(
        "Failed to enable WAL mode for embedding database (non-fatal)",
        error,
      );
    }

    // Offline maintenance reads this lease to tell the brain runs, from any
    // container sharing the file, and holds its own while it converts it.
    if (isLocalDatabaseFile(this.dbUrl)) {
      this.databaseLease = await acquireDatabaseLease(this.dbClient, {
        role: "brain",
        runWrite: (write) => this.projectionStore.runSqliteWrite(write),
        onRenewalProblem: (problem) =>
          this.logger.warn("Could not renew the entity database lease", {
            error: getErrorMessage(problem),
          }),
      });
    }
    try {
      await this.initializeSchemaAndIndexes(
        embeddingDbConfig,
        embeddingIdentity,
      );
    } catch (error) {
      await this.releaseDatabaseLease().catch(() => undefined);
      throw error;
    }
  }

  /**
   * Stop renewing this process's database lease and delete it: the clean
   * stop that tells offline maintenance the brain is gone. Call before close.
   */
  public async releaseDatabaseLease(): Promise<void> {
    await this.databaseLease?.release();
  }

  private async initializeSchemaAndIndexes(
    embeddingDbConfig: EntityDbConfig,
    embeddingIdentity: EmbeddingIdentity,
  ): Promise<void> {
    // Everything below is required for search/embedding correctness —
    // failures must propagate so Shell.initialize() fails loudly.
    await ensureFtsTable(this.dbClient);
    const migration = await migrateEmbeddingDatabase(
      this.embeddingDbClient,
      embeddingIdentity,
    );
    if (migration.rebuilt) {
      this.logger.info("Embedding model changed; rebuilding the index", {
        from: migration.previous,
        to: embeddingIdentity,
      });
    }
    await attachEmbeddingDatabase(
      this.searchDbClient,
      dbUrlToPath(embeddingDbConfig.url),
    );

    // Orphaned uploads are harmless until swept — failure is non-fatal.
    try {
      await this.assetRepository.sweepOrphanUploads();
    } catch (error) {
      this.logger.warn("Failed to sweep orphaned asset uploads", error);
    }
  }

  // ── Projection coordination ───────────────────────────────────────

  public getProjectionStore(): ProjectionStore {
    return this.projectionStore;
  }

  public async isProjectionOwnedEntity(
    request: ProjectionOwnedEntityRequest,
  ): Promise<boolean> {
    await this.initialize();
    return this.projectionStore.isProjectionOwnedEntity(request);
  }

  public async releaseProjectionOwnership(
    request: ProjectionOwnedEntityRequest,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.releaseProjectionOwnership(request);
  }

  public setProjectionWakeup(wakeup: () => Promise<void>): () => void {
    return this.entityMutations.setProjectionWakeup(wakeup);
  }

  public async listPendingEntityExports(): Promise<EntityExportIntent[]> {
    await this.initialize();
    return this.entityExportStore.list();
  }

  public async hasPendingEntityExports(): Promise<boolean> {
    await this.initialize();
    return this.entityExportStore.hasPending();
  }

  public async acknowledgeEntityExports(
    request: AcknowledgeEntityExportsRequest,
  ): Promise<number> {
    await this.initialize();
    return this.entityExportStore.acknowledge(request.intents);
  }

  public async runBulkMutation<TResult>(
    input: BulkMutationInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    await this.initialize();
    try {
      return await this.projectionStore.runBulkMutation(input, mutation);
    } finally {
      await this.entityMutations.wakeProjectionScheduler();
    }
  }

  public async prepareDurableBulkMutation(
    input: DurableBulkMutationRootInput,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.prepareDurableBulkMutation(input);
  }

  public async finalizeDurableBulkMutationEnqueue(
    operationId: string,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.finalizeDurableBulkMutationEnqueue(operationId);
  }

  public async failDurableBulkMutationEnqueue(
    operationId: string,
  ): Promise<void> {
    await this.initialize();
    await this.projectionStore.failDurableBulkMutationEnqueue(operationId);
  }

  public async runDurableBulkMutationChild<TResult>(
    input: DurableBulkMutationChildInput,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    await this.initialize();
    return this.projectionStore.runDurableBulkMutationChild(input, mutation);
  }

  public async settleDurableBulkMutationChild(
    input: SettleDurableBulkMutationChildInput,
  ): Promise<boolean> {
    await this.initialize();
    const closed =
      await this.projectionStore.settleDurableBulkMutationChild(input);
    if (closed) await this.entityMutations.wakeProjectionScheduler();
    return closed;
  }

  public async recoverProjectionBatches(
    readRoot: ProjectionBatchRootReader,
  ): Promise<ProjectionBatchRecoveryResult> {
    await this.initialize();
    const result =
      await this.projectionStore.recoverProjectionBatches(readRoot);
    if (result.fencedCallbacks + result.releasedDurableRoots > 0) {
      await this.entityMutations.wakeProjectionScheduler();
    }
    return result;
  }

  // ── Mutations ─────────────────────────────────────────────────────

  public async createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.createEntity(request);
      await this.afterGroupingSourceMutation(request.entity.entityType);
      return result;
    });
  }

  public async createEntityFromMarkdown(
    request: CreateEntityFromMarkdownRequest,
  ): Promise<EntityMutationResult> {
    await this.initialize();
    const { input, options } = request;
    await this.entityRegistry.ensureGroupingsCurrent();
    const parsed = this.entitySerializer.deserializeEntity(
      input.markdown,
      input.entityType,
    );

    const result = await this.entityMutations.createEntity({
      entity: {
        ...parsed,
        id: input.id,
        entityType: input.entityType,
        content: input.markdown,
        metadata: parsed.metadata ?? {},
        ...(input.visibility !== undefined
          ? { visibility: input.visibility }
          : {}),
      },
      options: { ...options, contentForm: "document" },
    });
    await this.afterGroupingSourceMutation(input.entityType);
    return result;
  }

  public async updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.updateEntity(request);
      await this.afterGroupingSourceMutation(request.entity.entityType);
      return result;
    });
  }

  public async getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null> {
    const captured = entityMutationReceiptKeySchema.parse(key);
    await this.initialize();
    return this.entityMutations.getEntityMutationReceipt(captured);
  }

  public async applyEntityMutationOnce(
    request: ApplyEntityMutationOnceRequest,
  ): Promise<EntityMutationReceipt> {
    const captured = snapshotEntityMutation(request);
    const stagedAsset =
      captured.operation === "none" ? undefined : captured.request.stagedAsset;
    return this.withStagedAsset(stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result =
        await this.entityMutations.applyEntityMutationOnce(captured);
      if (result.applied && result.receipt.operation !== "none")
        await this.afterGroupingSourceMutation(result.receipt.entityType);
      return result.receipt;
    });
  }

  public async foldEntity(
    request: FoldEntityRequest,
  ): Promise<EntityMutationResult> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.foldEntity(request);
    await this.afterGroupingSourceMutation(request.entity.entityType);
    return result;
  }

  public async renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    await this.initialize();
    if (request.entityType === this.entityRegistry.getGroupingSourceType())
      await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.renameEntity(request);
    if (result.renamed)
      await this.afterGroupingSourceMutation(request.entityType);
    return result;
  }

  public async deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    await this.initialize();
    if (request.entityType === this.entityRegistry.getGroupingSourceType())
      await this.entityRegistry.ensureGroupingsCurrent();
    const result = await this.entityMutations.deleteEntity(request);
    if (result) await this.afterGroupingSourceMutation(request.entityType);
    return result;
  }

  public async purgeEntityType(entityType: string): Promise<number> {
    await this.initialize();
    if (this.entityRegistry.hasEntityType(entityType)) {
      throw new Error(
        `${entityType} is a registered entity type; delete its entities instead`,
      );
    }
    const ids = await this.entityQueries.listStoredIds(entityType);
    return ids.reduce<Promise<number>>(
      async (count, id) =>
        (await count) +
        ((await this.entityMutations.deleteEntity({ entityType, id })) ? 1 : 0),
      Promise.resolve(0),
    );
  }

  public async upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }> {
    return this.withStagedAsset(request.stagedAsset, async () => {
      await this.initialize();
      await this.entityRegistry.ensureGroupingsCurrent();
      const result = await this.entityMutations.upsertEntity(request);
      await this.afterGroupingSourceMutation(request.entity.entityType);
      return result;
    });
  }

  /**
   * A staged handle serves one public mutation, which may try create and then
   * update. Afterwards its upload is discarded unless that mutation published it.
   */
  private async withStagedAsset<TResult>(
    stagedAsset: StagedAsset | undefined,
    mutation: () => Promise<TResult>,
  ): Promise<TResult> {
    if (!stagedAsset) return mutation();
    this.assetRepository.claim(stagedAsset);
    try {
      return await mutation();
    } finally {
      // The sweeper reclaims an upload that cannot be discarded now.
      await this.assetRepository.release(stagedAsset).catch((error) => {
        this.logger.warn("Failed to discard unpublished asset upload", error);
      });
    }
  }

  public async storeEmbedding(data: StoreEmbeddingData): Promise<void> {
    await this.initialize();
    return this.entityMutations.storeEmbedding(data);
  }

  public async reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void> {
    await this.initialize();
    await this.entityMutations.reconcileProjectionTargets(targets);
    const sourceType = this.entityRegistry.getGroupingSourceType();
    if (
      sourceType &&
      targets.some((target) => target.entityType === sourceType)
    ) {
      // Projection preparation does not capture this source's before-state.
      await this.afterGroupingSourceMutation(sourceType, false);
    }
  }

  public async backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult> {
    await this.initialize();
    this.indexReady = false;
    return this.entityMutations.backfillMissingEmbeddings();
  }

  public async backfillMissingReads(): Promise<{ queued: number }> {
    await this.initialize();
    return this.entityMutations.fileText.backfillMissing();
  }

  public async fileTextOf(
    entity: Pick<BaseEntity, "entityType" | "contentHash" | "metadata">,
  ): Promise<EntityReadText | undefined> {
    await this.initialize();
    return this.entityMutations.fileText.textOf(entity);
  }

  public async searchTextOf(entity: BaseEntity): Promise<string | undefined> {
    if (!this.entityRegistry.getAdapter(entity.entityType).readText)
      return entity.content;
    const fileText = await this.fileTextOf(entity);
    return fileText?.status === "read" ? fileText.text : undefined;
  }

  public async rewriteRetiredFields(): Promise<RetiredFieldRewrite> {
    await this.initialize();
    const types = this.entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          unwrittenFields(this.entityRegistry.getEntityTypeConfig(type))
            .length > 0,
      );
    return types.reduce<Promise<RetiredFieldRewrite>>(
      async (total, type) => {
        const sum = await total;
        const one = await this.rewriteType(type);
        return {
          rewritten: sum.rewritten + one.rewritten,
          skipped: sum.skipped + one.skipped,
        };
      },
      Promise.resolve<RetiredFieldRewrite>({ rewritten: 0, skipped: 0 }),
    );
  }

  /**
   * Re-derive the stored metadata of every type whose metadata is its
   * frontmatter from the stored markdown, the metadata column alone. A type
   * converted from an entity plugin class kept its fields in the content
   * and may have stored other metadata; the declaration reads the
   * frontmatter as metadata.
   */
  public async reconcileDeclaredMetadata(): Promise<{ reconciled: number }> {
    await this.initialize();
    const types = this.entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          this.entityRegistry.getAdapter(type).metadataFromFrontmatter === true,
      );
    const reconciled = await types.reduce<Promise<number>>(
      async (total, type) =>
        (await total) +
        (await this.entityQueries.reconcileDeclaredMetadata(type)),
      Promise.resolve(0),
    );
    return { reconciled };
  }

  public async restateEntity(request: {
    entityType: string;
    id: string;
    body: string;
  }): Promise<RestatedEntity | null> {
    await this.initialize();
    return this.entityMutations.restateEntity(request);
  }

  public async rewriteStoredForms(): Promise<StoredFormRewrite> {
    await this.initialize();
    return this.entityRegistry
      .getAllEntityTypes()
      .reduce<Promise<StoredFormRewrite>>(
        async (total, type) => {
          const sum = await total;
          const one = await this.entityMutations.rewriteStoredForms(type);
          return {
            rewritten: sum.rewritten + one.rewritten,
            restated: [...sum.restated, ...one.restated],
          };
        },
        Promise.resolve<StoredFormRewrite>({ rewritten: 0, restated: [] }),
      );
  }

  public async applyFixedVisibility(): Promise<FixedVisibilityRepair> {
    await this.initialize();
    return this.entityRegistry
      .getAllEntityTypes()
      .reduce<Promise<FixedVisibilityRepair>>(
        async (total, type) => {
          const sum = await total;
          const fixed =
            this.entityRegistry.getEntityTypeConfig(type).fixedVisibility;
          if (fixed === undefined) return sum;
          const one = await this.applyVisibilityTo(type, fixed);
          return {
            repaired: sum.repaired + one.repaired,
            skipped: sum.skipped + one.skipped,
          };
        },
        Promise.resolve<FixedVisibilityRepair>({ repaired: 0, skipped: 0 }),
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
  ): Promise<FixedVisibilityRepair> {
    const ids = await this.entityQueries.idsNotAtVisibility(type, visibility);
    const skipped = await ids.reduce<Promise<number>>(async (previous, id) => {
      const count = await previous;
      try {
        const entity = await this.getEntity({
          entityType: type,
          id,
          visibilityScope: internalFullScope("fixed visibility repair"),
        });
        if (entity)
          await this.updateEntity({ entity: { ...entity, visibility } });
        this.logger.info("Moved a stored entity to its type's visibility", {
          entityType: type,
          id,
          from: entity?.visibility,
          to: visibility,
        });
        return count;
      } catch (error) {
        // The record keeps its stored visibility, and saves of it are
        // refused until it moves. Logged so it can be found and repaired.
        this.logger.warn("Stored entity keeps a visibility its type refuses", {
          entityType: type,
          id,
          error: getErrorMessage(error),
        });
        return count + 1;
      }
    }, Promise.resolve(0));
    return { repaired: ids.length - skipped, skipped };
  }

  /** Entities of one type still carrying a retired field, rewritten one by one. */
  private async rewriteType(type: string): Promise<RetiredFieldRewrite> {
    const ids = await this.entityQueries.idsCarryingFrontmatterFields(
      type,
      unwrittenFields(this.entityRegistry.getEntityTypeConfig(type)),
    );
    const skipped = await ids.reduce<Promise<number>>(async (previous, id) => {
      const count = await previous;
      try {
        const entity = await this.getEntity({
          entityType: type,
          id,
          visibilityScope: internalFullScope(
            "retired frontmatter field rewrite migration",
          ),
        });
        // Reads already parse past retired fields; writing re-serializes without them.
        if (entity) await this.updateEntity({ entity });
        return count;
      } catch (error) {
        // An entity its type will not take back keeps its stored content:
        // reads already parse past the retired fields, and an edit that the
        // type accepts writes it without them. Logged so it can be found.
        this.logger.warn("Stored entity keeps its retired fields", {
          entityType: type,
          id,
          error: getErrorMessage(error),
        });
        return count + 1;
      }
    }, Promise.resolve(0));
    return { rewritten: ids.length - skipped, skipped };
  }

  public isIndexReady(): boolean {
    return this.indexReady;
  }

  public async awaitIndexReady(
    options: IndexReadinessOptions,
  ): Promise<IndexReadinessStatus> {
    await this.initialize();
    let probeFailed = false;
    const probe = Effect.tryPromise({
      try: () => this.getIndexReadinessStatus(),
      catch: (error) => error,
    }).pipe(
      Effect.tapError((error) =>
        Effect.sync(() => {
          if (!probeFailed) {
            this.logger.warn(
              "Semantic index readiness check failed; retrying",
              {
                error,
              },
            );
            probeFailed = true;
          }
        }),
      ),
      Effect.tap(() =>
        Effect.sync(() => {
          probeFailed = false;
        }),
      ),
    );
    const polling = makeIndexReadinessPollingEffect(probe, {
      intervalMs: options.intervalMs ?? 250,
      ...(options.timeoutMs !== undefined && {
        timeoutMs: options.timeoutMs,
      }),
    });
    const exit = await Effect.runPromiseExit(polling, {
      ...(options.signal && { signal: options.signal }),
    });

    if (Exit.isFailure(exit)) {
      if (options.signal?.aborted) throw options.signal.reason;
      throw Cause.squash(exit.cause);
    }

    if (exit.value.ready) this.indexReady = true;
    return exit.value;
  }

  public async getIndexReadinessStatus(): Promise<IndexReadinessStatus> {
    const [activeJobs, stats] = await Promise.all([
      this.jobQueueService.getActiveJobs([SHELL_CHANNELS.embedding]),
      this.entityMutations.getEmbeddingIndexStats(),
    ]);
    const activeEmbeddingJobs = activeJobs.length;
    const completeWithoutFailures =
      activeEmbeddingJobs === 0 &&
      stats.missingEmbeddings === 0 &&
      stats.staleEmbeddings === 0;
    const degraded = completeWithoutFailures && stats.failedEmbeddings > 0;

    return {
      ready: completeWithoutFailures,
      degraded,
      activeEmbeddingJobs,
      missingEmbeddings: stats.missingEmbeddings,
      staleEmbeddings: stats.staleEmbeddings,
      failedEmbeddings: stats.failedEmbeddings,
      embeddableEntities: stats.embeddableEntities,
      embeddedEntities: stats.embeddedEntities,
    };
  }

  // ── Reads ─────────────────────────────────────────────────────────

  public async getEntityWriteSnapshot(
    request: GetEntityRequest,
  ): Promise<EntityWriteSnapshot | null> {
    await this.initialize();
    return this.entityQueries.getEntityWriteSnapshot(request);
  }

  /**
   * Durably stage bytes for one later create, update or upsert, which
   * publishes them with the entity reference. Unused uploads are discarded.
   */
  public async stageAsset(
    source: AssetSource,
    options?: StageAssetOptions,
  ): Promise<StagedAsset> {
    await this.initialize();
    return this.assetRepository.stage(source, options);
  }

  /** Discard a staged upload no mutation will publish; a published asset stays. */
  public async discardStagedAsset(asset: StagedAsset): Promise<void> {
    await this.initialize();
    await this.assetRepository.release(asset);
  }

  /** Stream a published asset's chunks in order. */
  public async openAsset(ref: AssetRef): Promise<AsyncIterable<Uint8Array>> {
    await this.initialize();
    return this.assetRepository.openRead(ref);
  }

  public async readAsset(ref: AssetRef): Promise<Uint8Array> {
    await this.initialize();
    return this.assetRepository.read(ref);
  }

  public async statAsset(ref: AssetRef): Promise<AssetStat | null> {
    await this.initialize();
    return this.assetRepository.stat(ref);
  }

  public async verifyAsset(ref: AssetRef): Promise<AssetVerification> {
    await this.initialize();
    return this.assetRepository.verify(ref);
  }

  public async getEntity(request: GetEntityRequest): Promise<BaseEntity | null>;
  public async getEntity<T extends BaseEntity>(
    request: GetEntityRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  public async getEntity(
    request: GetEntityRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    request.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, visibilityScope } = request;
    const entity = await this.getEntityRaw(request);
    if (!entity) {
      return null;
    }

    const resolved = await this.resolveEntityContent(
      entityType,
      entity,
      visibilityScope,
    );
    request.signal?.throwIfAborted();
    return schema ? schema.parse(resolved) : resolved;
  }

  private async resolveEntityContent(
    entityType: string,
    entity: BaseEntity,
    visibilityScope: ContentVisibility | undefined,
  ): Promise<BaseEntity> {
    if (shouldResolveContent(entityType) && entity.content) {
      const result = await this.contentResolver.resolve(
        entity.content,
        this,
        visibilityScope,
      );
      if (result.resolvedCount > 0) {
        return { ...entity, content: result.content };
      }
    }
    return entity;
  }

  public async sharingTarget(
    record: SharingRecord,
    prepare = false,
  ): Promise<SharingTarget | null> {
    await this.initialize();
    return prepare && record.visibility !== "public"
      ? prepareSharingTarget(
          this.db,
          { entityType: record.entityType, entityId: record.id },
          record,
        )
      : currentSharingTarget(this.db, record);
  }

  public async textSimilarity(
    query: string,
    documents: readonly EmbeddingDocument[],
    signal: AbortSignal,
    authorizeBatch: () => Promise<boolean>,
  ): Promise<number[] | undefined> {
    await this.initialize();
    return this.similarity?.scores(query, documents, signal, authorizeBatch);
  }

  /** Return source only. Never follow references using the recipient's grant. */
  public async readGrantedEntity(
    grant: SharingTarget,
  ): Promise<BaseEntity | null> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent(grant.entityType);
    const data = await readGrantedEntityData(this.db, grant);
    return data ? this.entitySerializer.convertToEntity(data, true) : null;
  }

  public async getEntityRaw(
    request: GetEntityRawRequest,
  ): Promise<BaseEntity | null>;
  public async getEntityRaw<T extends BaseEntity>(
    request: GetEntityRawRequest,
    schema: EntitySchema<T>,
  ): Promise<T | null>;
  public async getEntityRaw(
    request: GetEntityRawRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity | null> {
    request.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, id, visibilityScope } = request;
    await this.entityRegistry.ensureGroupingsCurrent(entityType);
    const entityData = await this.entityQueries.getEntityData(
      entityType,
      id,
      visibilityScope,
      request,
      request.publishedOnly
        ? { publishedStatuses: this.publishedStatusesFor(entityType) }
        : undefined,
    );
    if (!entityData) {
      return null;
    }

    const entity = await this.entitySerializer.convertToEntity(
      entityData,
      request.source,
    );
    request.signal?.throwIfAborted();
    return entity && schema ? schema.parse(entity) : entity;
  }

  public async listEntities(
    request: ListEntitiesRequest,
  ): Promise<BaseEntity[]>;
  public async listEntities<T extends BaseEntity>(
    request: ListEntitiesRequest,
    schema: EntitySchema<T>,
  ): Promise<T[]>;
  public async listEntities(
    request: ListEntitiesRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<BaseEntity[]> {
    request.options?.signal?.throwIfAborted();
    await this.initialize();
    const { entityType, options } = request;
    const rows = await this.entityQueries.listEntities(
      entityType,
      options,
      this.publishedStatusesFor(entityType),
    );
    return schema ? rows.map((entity) => schema.parse(entity)) : rows;
  }

  public async queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    return this.entityQueries.queryEntityHierarchy(request);
  }

  public areGroupingsReady(): boolean {
    return (
      !this.groupingAbort.signal.aborted && this.groupingReprojection.isReady()
    );
  }

  public reprojectRegisteredGroupings(): Promise<void> {
    return this.groupingReprojection.run(true);
  }

  public async ensureGroupingsReady(): Promise<boolean> {
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    if (
      !this.areGroupingsReady() &&
      this.entityRegistry.getGroupingSourceType()
    ) {
      // A read may start/retry a local pass, but must not return partial counts.
      void this.groupingReprojection
        .run()
        .catch((error: unknown) => this.reportGroupingScanFailure(error));
    }
    return this.areGroupingsReady();
  }

  private async afterGroupingSourceMutation(
    entityType: string,
    locallyPrepared = true,
  ): Promise<void> {
    if (entityType !== this.entityRegistry.getGroupingSourceType()) return;
    try {
      await this.entityRegistry.ensureGroupingsCurrent(undefined, {
        afterWrite: locallyPrepared,
      });
      await this.groupingReprojection.run();
    } catch (error) {
      // Persistence already succeeded. Do not report the document as unsaved.
      this.groupingReprojection.invalidate();
      this.reportGroupingScanFailure(error);
    }
  }

  private reportGroupingScanFailure(error: unknown): void {
    if (!this.groupingAbort.signal.aborted)
      this.logger.error(
        "Grouping scan failed; grouping reads remain unready until retry",
        { error: getErrorMessage(error) },
      );
  }

  public async queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    if (this.entityRegistry.getGroupingSourceType())
      await this.groupingReprojection.run();
    return this.entityQueries.queryGroupingCatalog(request);
  }

  public async queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    if (this.entityRegistry.getGroupingSourceType())
      await this.groupingReprojection.run();
    return this.entityQueries.queryGroupingMembers(request);
  }

  public async queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.entityRegistry.ensureGroupingsCurrent();
    if (this.entityRegistry.getGroupingSourceType())
      await this.groupingReprojection.run();
    return this.entityQueries.queryGroupingUsage(request);
  }

  public async countEntities(request: CountEntitiesRequest): Promise<number> {
    await this.initialize();
    const { entityType, options } = request;
    return this.entityQueries.countEntities(
      entityType,
      options,
      this.publishedStatusesFor(entityType),
    );
  }

  /**
   * The adapter-declared publish-gate statuses for a type, if any. What
   * "published" means belongs to the entity type — queries consult this
   * instead of the shell hardcoding every plugin's lifecycle vocabulary.
   */
  private declaredPublishGates(): Record<string, PublishGate> {
    return Object.fromEntries(
      this.entityRegistry.getAllEntityTypes().flatMap((entityType) => {
        const statuses = this.publishedStatusesFor(entityType);
        return statuses ? [[entityType, statuses]] : [];
      }),
    );
  }

  private publishedStatusesFor(entityType: string): PublishGate | undefined {
    if (!this.entityRegistry.hasEntityType(entityType)) {
      return undefined;
    }
    const adapter = this.entityRegistry.getAdapter(entityType);
    if (adapter.publishedStatuses) return adapter.publishedStatuses;
    return adapter.unpublishedStatuses
      ? { except: adapter.unpublishedStatuses }
      : undefined;
  }

  public async getEntityCounts(
    visibilityScope?: ContentVisibility,
  ): Promise<Array<{ entityType: string; count: number }>> {
    await this.initialize();
    return this.entityQueries.getEntityCounts(visibilityScope);
  }

  // ── Search ────────────────────────────────────────────────────────

  public async search(
    request: EntitySearchRequest,
  ): Promise<SearchResult<BaseEntity>[]>;
  public async search<T extends BaseEntity>(
    request: EntitySearchRequest,
    schema: EntitySchema<T>,
  ): Promise<SearchResult<T>[]>;
  public async search(
    request: EntitySearchRequest,
    schema?: EntitySchema<BaseEntity>,
  ): Promise<SearchResult<BaseEntity>[]> {
    request.options?.signal?.throwIfAborted();
    await this.initialize();
    const results = await this.entitySearch.search(
      request.query,
      this.withBroadSearchExclusions(request.options),
    );
    request.options?.signal?.throwIfAborted();
    return schema
      ? results.map((result) => ({
          ...result,
          entity: schema.parse(result.entity),
        }))
      : results;
  }

  /**
   * A search naming no types leaves out types that opted out of broad search;
   * a search naming types is taken as asked.
   */
  private withBroadSearchExclusions(
    options: SearchOptions | undefined,
  ): SearchOptions | undefined {
    if (options?.types && options.types.length > 0) return options;
    const optedOut = this.entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          this.entityRegistry.getEntityTypeConfig(type).includeInBroadSearch ===
          false,
      );
    if (optedOut.length === 0) return options;
    return {
      ...options,
      excludeTypes: [...(options?.excludeTypes ?? []), ...optedOut],
    };
  }

  public async searchEntities(
    entityType: string,
    query: string,
    options?: Pick<SearchOptions, "limit">,
  ): Promise<SearchResult[]> {
    await this.initialize();
    return this.entitySearch.searchEntities(entityType, query, options);
  }

  public async embedSearchQuery(
    query: string,
  ): Promise<SearchQueryVector | undefined> {
    await this.initialize();
    return this.entitySearch.embedSearchQuery(query);
  }

  public async searchWithDistances(
    request: SearchWithDistancesRequest,
  ): Promise<
    Array<{ entityId: string; entityType: string; distance: number }>
  > {
    await this.initialize();
    return this.entitySearch.searchWithDistances(request.query, {
      types: request.types,
      maxDistance: request.maxDistance,
    });
  }

  public async nearestToEntity(
    request: NearestToEntityRequest,
  ): Promise<NearestEntity[]> {
    await this.initialize();
    return this.entitySearch.nearestToEntity(request);
  }

  public async projectSemanticSpace(
    request: ProjectSemanticSpaceRequest,
  ): Promise<SemanticSpaceProjection> {
    await this.initialize();
    return this.entitySearch.projectSemanticSpace(request);
  }

  public async countEmbeddings(): Promise<number> {
    await this.initialize();
    const result = await this.embeddingDb
      .select({ count: sql<number>`count(*)` })
      .from(embeddings);
    return result[0]?.count ?? 0;
  }

  // ── Serialization ─────────────────────────────────────────────────

  public serializeEntity(entity: BaseEntity): string {
    return this.entitySerializer.serializeEntity(entity);
  }

  public unknownFrontmatterKeys(
    markdown: string,
    entityType: string,
  ): string[] {
    return this.entitySerializer.unknownFrontmatterKeys(markdown, entityType);
  }

  public deserializeEntity(
    markdown: string,
    entityType: string,
  ): Partial<BaseEntity> {
    return this.entitySerializer.deserializeEntity(markdown, entityType);
  }

  // ── Registry ──────────────────────────────────────────────────────

  public getEntityTypes(): string[] {
    return this.entityRegistry.getAllEntityTypes();
  }

  public hasEntityType(type: string): boolean {
    return this.entityRegistry.hasEntityType(type);
  }

  public fileExtension(type: string): ".md" | ".yaml" {
    return storedFileExtension(
      this.entityRegistry.getEntityTypeConfig(type).storage,
    );
  }

  public getEntityTypeConfig(type: string): EntityTypeConfig {
    return this.entityRegistry.getEntityTypeConfig(type);
  }

  public getWeightMap(): Record<string, number> {
    return this.entityRegistry.getWeightMap();
  }

  // ── Job status ────────────────────────────────────────────────────

  public async getAsyncJobStatus(jobId: string): Promise<{
    status: "pending" | "processing" | "completed" | "failed";
    error?: string;
  } | null> {
    const status = await this.jobQueueService.getStatus(jobId);

    if (!status) {
      return null;
    }

    return {
      status: status.status,
      ...(status.lastError && { error: status.lastError }),
    };
  }
}

/** A database file on this machine's disks, not in memory or remote. */
function isLocalDatabaseFile(url: string): boolean {
  if (!url.startsWith("file:")) return false;
  const path = url.slice("file:".length);
  return path !== ":memory:" && !path.startsWith(":memory:?") && path !== "";
}
