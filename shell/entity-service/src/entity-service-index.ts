import { SHELL_CHANNELS } from "@brains/contracts";
import type { IJobQueueService } from "@brains/job-queue";
import type { Logger } from "@brains/utils/logger";
import { sql } from "drizzle-orm";
import type { EmbeddingDB } from "./db/embedding-db";
import type { EntityMutations } from "./entity-mutations";
import { awaitIndexReadiness, indexReadinessStatus } from "./index-readiness";
import { embeddings } from "./schema/embeddings";
import type {
  BaseEntity,
  EmbeddingBackfillResult,
  EntityReadText,
  EntityRegistry as IEntityRegistry,
  IndexReadinessOptions,
  IndexReadinessStatus,
  StoreEmbeddingData,
} from "./types";

export interface EntityServiceIndexDeps {
  initialize: () => Promise<void>;
  embeddingDb: EmbeddingDB;
  entityRegistry: IEntityRegistry;
  entityMutations: EntityMutations;
  jobQueueService: IJobQueueService;
  logger: Logger;
}

/**
 * What the entity service's search index holds beside the entities: their
 * embeddings, the text read from their files, and whether it is all there.
 */
export class EntityServiceIndex {
  private readonly initialize: () => Promise<void>;
  private readonly embeddingDb: EmbeddingDB;
  private readonly entityRegistry: IEntityRegistry;
  private readonly entityMutations: EntityMutations;
  private readonly jobQueueService: IJobQueueService;
  private readonly logger: Logger;
  private indexReady = false;

  constructor(deps: EntityServiceIndexDeps) {
    this.initialize = deps.initialize;
    this.embeddingDb = deps.embeddingDb;
    this.entityRegistry = deps.entityRegistry;
    this.entityMutations = deps.entityMutations;
    this.jobQueueService = deps.jobQueueService;
    this.logger = deps.logger;
  }

  public async storeEmbedding(data: StoreEmbeddingData): Promise<boolean> {
    await this.initialize();
    return this.entityMutations.embeddingIndex.store(data);
  }

  public async backfillMissingEmbeddings(): Promise<EmbeddingBackfillResult> {
    await this.initialize();
    this.indexReady = false;
    return this.entityMutations.embeddingIndex.backfillMissing();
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

  public isIndexReady(): boolean {
    return this.indexReady;
  }

  public async awaitIndexReady(
    options: IndexReadinessOptions,
  ): Promise<IndexReadinessStatus> {
    await this.initialize();
    const status = await awaitIndexReadiness(
      async () => {
        const status = await this.getIndexReadinessStatus();
        if (!status.ready && status.activeEmbeddingJobs === 0)
          await this.entityMutations.embeddingIndex.askForUnattended();
        return status;
      },
      options,
      this.logger,
    );
    if (status.ready) this.indexReady = true;
    return status;
  }

  public async getIndexReadinessStatus(): Promise<IndexReadinessStatus> {
    const [activeJobs, stats] = await Promise.all([
      this.jobQueueService.getActiveJobs([SHELL_CHANNELS.embedding]),
      this.entityMutations.embeddingIndex.getIndexStats(),
    ]);
    return indexReadinessStatus(activeJobs.length, stats);
  }

  public async countEmbeddings(): Promise<number> {
    await this.initialize();
    const result = await this.embeddingDb
      .select({ count: sql<number>`count(*)` })
      .from(embeddings);
    return result[0]?.count ?? 0;
  }
}
