import { internalFullScope } from "./internal-scope";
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
import type { EntityDB } from "./db";
import type {
  RecordWithGroups,
  ArtifactRequest,
  ArtifactReview,
} from "./entity-service-types";
import { dbUrlToPath, type EmbeddingDB } from "./db/embedding-db";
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
import { EntitySerializer } from "./entity-serializer";
import type { SharingRecord, SharingTarget } from "./entity-sharing";
import { EntityQueries } from "./entity-queries";
import { EntityMutations } from "./entity-mutations";
import type { ReserveUnusedArtifact } from "./entity-deletion";
import { EntityMaintenance } from "./entity-maintenance";
import { reviewArtifact } from "./artifact-review";
import { expiredStubPage } from "./generation-retention";
import type {
  EntityReadText,
  RestatedEntity,
  StoredRecordRepair,
  StoredFormRewrite,
} from "./types";
import { storedFileExtension } from "./yaml-storage";
import type { EntityContentForm } from "./entity-write-contracts";
import {
  entityMutationReceiptKeySchema,
  type EntityMutationReceipt,
  type EntityMutationReceiptKey,
} from "./entity-mutation-receipt";
import { ProjectionStore } from "./projection-store";
import { EntityExportStore } from "./entity-export-store";
import { SqliteAssetRepository } from "./sqlite-asset-repository";
import { ContentResolver } from "./lib/content-resolver";
import { EntityDatabases } from "./entity-databases";
import { projectionStoragePolicy } from "./projection-storage-policy";
import { declaredPublishGates } from "./entity-read-policy";
import { awaitIndexReadiness, indexReadinessStatus } from "./index-readiness";
import { EntityServiceGroupings } from "./entity-service-groupings";
import { EntityServiceWrites } from "./entity-service-writes";
import { EntityServiceReads } from "./entity-service-reads";
import { EntityJobHandlers } from "./entity-job-handlers";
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
  /** Guarded cleanup is disabled without a chat reservation. */
  reserveChatArtifact?: ReserveUnusedArtifact;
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
  private expiryCursor = 0;
  private embeddingDb: EmbeddingDB;
  private readonly databases: EntityDatabases;
  // Assigned inside the constructor's try block: null until that succeeds, so
  // initialize() reports the failure instead of awaiting undefined.
  private dbInitPromise: Promise<void> | null = null;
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
  private maintenance: EntityMaintenance;
  private readonly projectionStore: ProjectionStore;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly entityExportStore: EntityExportStore;
  private contentResolver: ContentResolver;
  private readonly groupings: EntityServiceGroupings;
  private readonly writes: EntityServiceWrites;
  private readonly reads: EntityServiceReads;
  private jobHandlers: EntityJobHandlers | undefined;
  private indexReady = false;

  /**
   * Close the underlying database connections.
   */
  public close(): void {
    this.groupings.close();
    // A row left behind expires; releaseDatabaseLease() is the clean stop.
    this.databases.stopDatabaseLease();
    // Stops every pending retry now; an admitted enqueue settles on its own.
    void this.embeddingRetries.dispose();
    let firstError: unknown;
    let failed = false;
    try {
      this.jobHandlers?.unregister();
    } catch (error) {
      firstError = error;
      failed = true;
    }
    try {
      this.databases.close();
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
    this.logger = (options.logger ?? ConsoleLogger.getInstance()).child(
      "EntityService",
    );
    this.databases = new EntityDatabases(
      options.dbConfig,
      options.embeddingDbConfig,
      this.logger,
    );
    this.db = this.databases.db;
    this.embeddingDb = this.databases.embeddingDb;
    const searchDb = this.databases.searchDb;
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
      projectionStoragePolicy(
        options,
        this.assetRepository,
        () => this.entitySerializer,
      ),
      inContentRepo,
    );

    try {
      this.entityRegistry = options.entityRegistry;
      this.groupings = new EntityServiceGroupings({
        db: this.db,
        entityRegistry: this.entityRegistry,
        initialize: (): Promise<void> => this.initialize(),
        logger: this.logger,
      });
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
        searchDb,
        options.embeddingService,
        this.entitySerializer,
        this.logger,
        embeddingsEnabled,
        () => declaredPublishGates(this.entityRegistry),
        () => this.entityRegistry.getAllEntityTypes(),
        (hits) =>
          readTextsOf(
            searchDb,
            hits
              .filter(
                (hit) =>
                  this.entityRegistry.getAdapter(hit.entityType).readText !==
                  undefined,
              )
              .map((hit) => hit.contentHash),
          ),
        this.entityRegistry,
      );
      this.entityMutations = new EntityMutations({
        db: this.db,
        entityRegistry: this.entityRegistry,
        entitySerializer: this.entitySerializer,
        entityQueries: this.entityQueries,
        jobQueueService: this.jobQueueService,
        reserveChatArtifact: options.reserveChatArtifact,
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
        embeddingDbPath: dbUrlToPath(options.embeddingDbConfig.url),
        embeddingsEnabled,
        embeddingRetries: this.embeddingRetries,
      });
      this.maintenance = new EntityMaintenance({
        entityRegistry: this.entityRegistry,
        entityQueries: this.entityQueries,
        entityMutations: this.entityMutations,
        logger: this.logger,
        read: (entityType, id, reason): Promise<BaseEntity | null> =>
          this.getEntity({
            entityType,
            id,
            visibilityScope: internalFullScope(reason),
          }),
        update: async (entity): Promise<void> => {
          await this.updateEntity({
            entity,
            options: { carriesNoReadContent: true },
          });
        },
      });
      this.contentResolver = new ContentResolver(this.logger);
      const initialize = (): Promise<void> => this.initialize();
      this.writes = new EntityServiceWrites({
        initialize,
        entityRegistry: this.entityRegistry,
        entitySerializer: this.entitySerializer,
        entityQueries: this.entityQueries,
        entityMutations: this.entityMutations,
        assetRepository: this.assetRepository,
        groupings: this.groupings,
        logger: this.logger,
      });
      this.reads = new EntityServiceReads({
        initialize,
        db: this.db,
        entityRegistry: this.entityRegistry,
        entitySerializer: this.entitySerializer,
        entityQueries: this.entityQueries,
        entitySearch: this.entitySearch,
        contentResolver: this.contentResolver,
        entityService: this,
      });

      this.jobHandlers = new EntityJobHandlers(this.jobQueueService);
      this.jobHandlers.register({
        embedding:
          (options.embeddingsEnabled ?? true)
            ? EmbeddingJobHandler.createFresh(
                this,
                options.embeddingService,
                options.messageBus,
              )
            : undefined,
        // Reading feeds full-text search as well, which runs without embeddings.
        readText: new ReadTextJobHandler(async (data) => {
          await this.initialize();
          await this.entityMutations.fileText.read(data);
        }),
      });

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
        this.jobHandlers?.unregister();
      } catch {
        // Preserve the construction failure after attempting all cleanup.
      }
      try {
        this.databases.close();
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
    await this.databases.initializeDatabase(
      embeddingDbConfig,
      embeddingIdentity,
      (write) => this.projectionStore.runSqliteWrite(write),
    );
    // Orphaned uploads are harmless until swept — failure is non-fatal.
    try {
      await this.assetRepository.sweepOrphanUploads();
    } catch (error) {
      this.logger.warn("Failed to sweep orphaned asset uploads", error);
    }
  }

  /** Release this process's database lease; see EntityDatabases. */
  public async releaseDatabaseLease(): Promise<void> {
    await this.databases.releaseDatabaseLease();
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

  public createEntity<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writes.createEntity(request);
  }

  public createEntityFromMarkdown(
    request: CreateEntityFromMarkdownRequest,
  ): Promise<EntityMutationResult> {
    return this.writes.createEntityFromMarkdown(request);
  }

  public updateEntity<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
  ): Promise<EntityMutationResult> {
    return this.writes.updateEntity(request);
  }

  public async getEntityMutationReceipt(
    key: EntityMutationReceiptKey,
  ): Promise<EntityMutationReceipt | null> {
    const captured = entityMutationReceiptKeySchema.parse(key);
    await this.initialize();
    return this.entityMutations.getEntityMutationReceipt(captured);
  }

  public applyEntityMutationOnce(
    request: ApplyEntityMutationOnceRequest,
  ): Promise<EntityMutationReceipt> {
    return this.writes.applyEntityMutationOnce(request);
  }

  public foldEntity(request: FoldEntityRequest): Promise<EntityMutationResult> {
    return this.writes.foldEntity(request);
  }

  public renameEntity(
    request: RenameEntityRequest,
  ): Promise<RenameEntityResult> {
    return this.writes.renameEntity(request);
  }

  public deleteEntity(request: DeleteEntityRequest): Promise<boolean> {
    return this.writes.deleteEntity(request);
  }

  public async listRecordsWithGroups(): Promise<RecordWithGroups[]> {
    await this.initialize();
    return this.entityQueries.listRecordsWithGroups();
  }

  public purgeEntityType(entityType: string): Promise<number> {
    return this.writes.purgeEntityType(entityType);
  }

  public upsertEntity<T extends BaseEntity>(
    request: UpsertEntityRequest<T>,
  ): Promise<EntityMutationResult & { created: boolean }> {
    return this.writes.upsertEntity(request);
  }

  public async storeEmbedding(data: StoreEmbeddingData): Promise<void> {
    await this.initialize();
    return this.entityMutations.storeEmbedding(data);
  }

  public reconcileProjectionTargets(
    targets: readonly ProjectionChangedTarget[],
  ): Promise<void> {
    return this.writes.reconcileProjectionTargets(targets);
  }

  public async backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult> {
    await this.initialize();
    this.indexReady = false;
    return this.entityMutations.backfillMissingEmbeddings();
  }

  public async reviewArtifact(
    request: ArtifactRequest,
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<ArtifactReview | null> {
    await this.initialize();
    return reviewArtifact(
      this.db,
      this.entityRegistry,
      this.entitySerializer,
      this.entityQueries,
      this.jobQueueService,
      request,
      mentionedInChat,
    );
  }

  public async expireGenerationStubs(
    mentionedInChat: (id: string) => Promise<boolean>,
  ): Promise<number> {
    await this.initialize();
    const page = await expiredStubPage(this.db, this.expiryCursor);
    if (!page.length) {
      this.expiryCursor = 0;
      return 0;
    }
    // A retry can be queued against the same id before its first write.
    const active = await this.jobQueueService.getActiveJobs();
    let removed = 0;
    for (const { cursor, entityType, id, generationStub } of page) {
      // If a check fails, resume at the next item, not past the whole page.
      this.expiryCursor = cursor;
      if (!generationStub || !this.entityRegistry.hasEntityType(entityType))
        continue;
      if (
        active.some((job) => job.data.includes(id)) ||
        (await mentionedInChat(id))
      )
        continue;
      if (
        await this.deleteEntity({
          entityType,
          id,
          options: { expiredStub: generationStub },
        })
      )
        removed++;
    }
    return removed;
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

  public async rewriteRetiredFields(): Promise<StoredRecordRepair> {
    await this.initialize();
    return this.maintenance.rewriteRetiredFields();
  }

  public async reconcileDeclaredMetadata(): Promise<{ reconciled: number }> {
    await this.initialize();
    return this.maintenance.reconcileDeclaredMetadata();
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
    return this.maintenance.rewriteStoredForms();
  }

  public async applyFixedVisibility(): Promise<StoredRecordRepair> {
    await this.initialize();
    return this.maintenance.applyFixedVisibility();
  }

  public isIndexReady(): boolean {
    return this.indexReady;
  }

  public async awaitIndexReady(
    options: IndexReadinessOptions,
  ): Promise<IndexReadinessStatus> {
    await this.initialize();
    const status = await awaitIndexReadiness(
      () => this.getIndexReadinessStatus(),
      options,
      this.logger,
    );
    if (status.ready) this.indexReady = true;
    return status;
  }

  public async getIndexReadinessStatus(): Promise<IndexReadinessStatus> {
    const [activeJobs, stats] = await Promise.all([
      this.jobQueueService.getActiveJobs([SHELL_CHANNELS.embedding]),
      this.entityMutations.getEmbeddingIndexStats(),
    ]);
    return indexReadinessStatus(activeJobs.length, stats);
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
    return this.reads.getEntity(request, schema);
  }

  public sharingTarget(
    record: SharingRecord,
    prepare = false,
  ): Promise<SharingTarget | null> {
    return this.reads.sharingTarget(record, prepare);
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
  public readGrantedEntity(grant: SharingTarget): Promise<BaseEntity | null> {
    return this.reads.readGrantedEntity(grant);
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
    return this.reads.getEntityRaw(request, schema);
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
    return this.reads.listEntities(request, schema);
  }

  public async queryEntityHierarchy(
    request: QueryEntityHierarchyRequest,
  ): Promise<EntityHierarchyPage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    return this.entityQueries.queryEntityHierarchy(request);
  }

  public areGroupingsReady(): boolean {
    return this.groupings.areGroupingsReady();
  }

  public reprojectRegisteredGroupings(): Promise<void> {
    return this.groupings.reprojectRegisteredGroupings();
  }

  public ensureGroupingsReady(): Promise<boolean> {
    return this.groupings.ensureGroupingsReady();
  }

  public async queryGroupingCatalog(
    request: QueryGroupingCatalogRequest,
  ): Promise<EntityGroupingCatalog> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingCatalog(request);
  }

  public async queryGroupingMembers(
    request: QueryGroupingMembersRequest,
  ): Promise<EntityGroupingMembers> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingMembers(request);
  }

  public async queryGroupingUsage(
    request: QueryGroupingUsageRequest,
  ): Promise<EntityGroupingUsage> {
    request.signal?.throwIfAborted();
    await this.initialize();
    await this.groupings.beforeGroupingRead();
    return this.entityQueries.queryGroupingUsage(request);
  }

  public countEntities(request: CountEntitiesRequest): Promise<number> {
    return this.reads.countEntities(request);
  }

  public async getEntityCounts(
    visibilityScope?: ContentVisibility,
    keptTargets?: readonly SharingTarget[],
  ): Promise<Array<{ entityType: string; count: number }>> {
    await this.initialize();
    return this.entityQueries.getEntityCounts(visibilityScope, keptTargets);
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
    return this.reads.search(request, schema);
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

  public getEntityReadForm(type: string): EntityContentForm {
    return this.entitySerializer.writesDocument(type, undefined)
      ? "document"
      : "body";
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
