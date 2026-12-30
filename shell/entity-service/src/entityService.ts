import { internalFullScope } from "./internal-scope";
import type { EntityDB } from "./db";
import { dbUrlToPath, type EmbeddingDB } from "./db/embedding-db";
import type {
  EntityDbConfig,
  BaseEntity,
  EntityService as IEntityService,
  EntityEventBus,
  EntityMutationAdmission,
  EntityRegistry as IEntityRegistry,
} from "./types";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import { RetryScope } from "@brains/utils/retry-backoff";
import type { EmbeddingIdentity, IEmbeddingService } from "./embedding-types";
import type { IJobQueueService } from "@brains/job-queue";
import { EmbeddingJobHandler } from "./handlers/embeddingJobHandler";
import { ReadTextJobHandler } from "./handlers/readTextJobHandler";
import { readTextsOf } from "./entity-read-text";
import { EntitySearch } from "./entity-search";
import { TextSimilarity } from "./text-similarity";
import { EntitySerializer } from "./entity-serializer";
import { EntityQueries } from "./entity-queries";
import { EntityMutations } from "./entity-mutations";
import type { ReserveUnusedArtifact } from "./entity-deletion";
import { EntityMaintenance } from "./entity-maintenance";
import { ProjectionStore } from "./projection-store";
import { EntityExportStore } from "./entity-export-store";
import { SqliteAssetRepository } from "./sqlite-asset-repository";
import { ContentResolver } from "./lib/content-resolver";
import type { DatabaseLeaseConflictError } from "./database-lease";
import { EntityDatabases } from "./entity-databases";
import { projectionStoragePolicy } from "./projection-storage-policy";
import { declaredPublishGates } from "./entity-read-policy";
import { EntityServiceGroupings } from "./entity-service-groupings";
import { EntityServiceWrites } from "./entity-service-writes";
import { EntityServiceReads } from "./entity-service-reads";
import { EntityServiceProjections } from "./entity-service-projections";
import { EntityServiceIndex } from "./entity-service-index";
import { EntityServiceCleanup } from "./entity-service-cleanup";
import { EntityServiceSurface } from "./entity-service-surface";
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
  /**
   * Offline maintenance holds the entity database, after this process stalled
   * long enough for its lease to lapse. The caller must stop using it.
   */
  onDatabaseLeaseLost?: (conflict: DatabaseLeaseConflictError) => void;
}

/**
 * EntityService coordinates entity operations by delegating to:
 * - EntityQueries: database read operations
 * - EntityMutations: database write operations
 * - EntitySearch: vector similarity search
 * - EntitySerializer: markdown serialization
 * - ContentResolver: entity reference resolution
 */

export class EntityService
  extends EntityServiceSurface
  implements IEntityService
{
  private db: EntityDB;
  private embeddingDb: EmbeddingDB;
  private readonly databases: EntityDatabases;
  // Assigned inside the constructor's try block: null until that succeeds, so
  // initialize() reports the failure instead of awaiting undefined.
  private dbInitPromise: Promise<void> | null = null;
  /** Background retries of refused embedding enqueues; close() stops them. */
  private readonly embeddingRetries: RetryScope;
  protected entityRegistry: IEntityRegistry;
  private logger: Logger;
  protected jobQueueService: IJobQueueService;

  private entitySearch: EntitySearch;
  protected readonly similarity?: TextSimilarity;
  protected entitySerializer: EntitySerializer;
  private entityQueries: EntityQueries;
  private entityMutations: EntityMutations;
  protected maintenance: EntityMaintenance;
  protected readonly projectionStore: ProjectionStore;
  protected readonly assetRepository: SqliteAssetRepository;
  private readonly entityExportStore: EntityExportStore;
  private contentResolver: ContentResolver;
  protected readonly groupings: EntityServiceGroupings;
  protected readonly writes: EntityServiceWrites;
  protected readonly reads: EntityServiceReads;
  private jobHandlers: EntityJobHandlers | undefined;
  protected readonly projections: EntityServiceProjections;
  protected readonly index: EntityServiceIndex;
  protected readonly cleanup: EntityServiceCleanup;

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
    super();
    this.logger = (options.logger ?? ConsoleLogger.getInstance()).child(
      "EntityService",
    );
    this.databases = new EntityDatabases(
      options.dbConfig,
      options.embeddingDbConfig,
      this.logger,
      options.onDatabaseLeaseLost,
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
        () => this.entityMutations.followers,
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
        groupings: this.groupings,
        entityService: this,
      });
      this.projections = new EntityServiceProjections({
        initialize,
        projectionStore: this.projectionStore,
        entityMutations: this.entityMutations,
        entityExportStore: this.entityExportStore,
      });
      this.index = new EntityServiceIndex({
        initialize,
        embeddingDb: this.embeddingDb,
        entityRegistry: this.entityRegistry,
        entityMutations: this.entityMutations,
        jobQueueService: this.jobQueueService,
        logger: this.logger,
      });
      this.cleanup = new EntityServiceCleanup({
        initialize,
        db: this.db,
        entityRegistry: this.entityRegistry,
        entitySerializer: this.entitySerializer,
        entityQueries: this.entityQueries,
        jobQueueService: this.jobQueueService,
        getEntity: (request): Promise<BaseEntity | null> =>
          this.getEntity(request),
        updateEntity: (request): ReturnType<EntityService["updateEntity"]> =>
          this.updateEntity(request),
        deleteEntity: (request): Promise<boolean> => this.deleteEntity(request),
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
}
