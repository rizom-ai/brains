import { SHELL_CHANNELS } from "@brains/contracts";
import type { IJobQueueService, JobInfo } from "@brains/job-queue";
import type { Logger } from "@brains/utils/logger";
import type { RetryScope } from "@brains/utils/retry-backoff";
import { z } from "@brains/utils/zod";
import { and, eq, sql } from "drizzle-orm";
import type { EntityDB } from "./db";
import type { EmbeddingDB } from "./db/embedding-db";
import type { EntityTransaction } from "./projection-transaction-runner";
import { embeddings } from "./schema/embeddings";
import { entities } from "./schema/entities";
import { readHashes } from "./entity-read-text";
import type {
  EmbeddingBackfillResult,
  EmbeddingFailureReference,
  EmbeddingIndexStats,
  EmbeddingJobData,
  EntityJobOptions,
  EntityMutationResult,
  EntityRegistry,
  StoreEmbeddingData,
} from "./types";

const failedEmbeddingJobDataSchema = z.object({
  id: z.string().min(1),
  entityType: z.string().min(1),
  contentHash: z.string().min(1),
});

function parseEmbeddingFailureReference(
  job: JobInfo,
): EmbeddingFailureReference | null {
  try {
    const data = failedEmbeddingJobDataSchema.parse(JSON.parse(job.data));
    return {
      entityId: data.id,
      entityType: data.entityType,
      contentHash: data.contentHash,
    };
  } catch {
    // Unreadable job data yields no reference and cannot suppress a retry.
    return null;
  }
}

function embeddingRetryKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function embeddingReferenceKey(reference: EmbeddingFailureReference): string {
  return `${reference.entityType}:${reference.entityId}:${reference.contentHash}`;
}

interface EmbeddingBackfillCandidate {
  id: string;
  entityType: string;
  contentHash: string;
}

/**
 * Where an entity's embedding stands, read from the entity, the index and the
 * failed jobs. Nothing stores it.
 */
type EmbeddingEntryState = "embedded" | "missing" | "stale" | "failed";

function embeddingEntryState(entry: {
  contentHash: string;
  embeddedHash: string | undefined;
  /** Embedding this content was given up on. */
  failed: boolean;
}): EmbeddingEntryState {
  if (entry.embeddedHash === entry.contentHash) return "embedded";
  if (entry.failed) return "failed";
  return entry.embeddedHash === undefined ? "missing" : "stale";
}

interface EmbeddingBackfillCandidates extends EmbeddingIndexStats {
  tableMissing: boolean;
  skipped: number;
  rowsToBackfill: EmbeddingBackfillCandidate[];
  /** Entities whose embedding failed for good at their current content. */
  failedRows: EmbeddingBackfillCandidate[];
}

/**
 * Embedding jobs run ahead of default-priority work (0): the readiness gate
 * holds chat until the index is built, and derivations such as FAQ or topic
 * passes can take minutes each on a local model.
 */
const EMBEDDING_JOB_PRIORITY = -10;

export interface EnqueueEmbeddingInput
  extends Omit<EmbeddingJobData, "id">, EntityJobOptions {
  entityId: string;
}

export interface EmbeddingIndexCoordinatorOptions {
  entityDb: EntityDB;
  embeddingDb: EmbeddingDB;
  embeddingDbPath: string;
  entityRegistry: EntityRegistry;
  jobQueueService: IJobQueueService;
  logger: Logger;
  embeddingsEnabled: boolean;
  /**
   * Retries embedding enqueues the job queue refuses. Without it a refusal
   * is thrown to the mutation's caller, after the entity is committed.
   */
  retries?: RetryScope | undefined;
}

/** Owns recoverable embedding persistence, queueing, and readiness statistics. */
export class EmbeddingIndexCoordinator {
  private readonly entityDb: EntityDB;
  private readonly embeddingDb: EmbeddingDB;
  private readonly embeddingDbPath: string;
  private readonly entityRegistry: EntityRegistry;
  private readonly jobQueueService: IJobQueueService;
  private readonly logger: Logger;
  private readonly embeddingsEnabled: boolean;
  private readonly retries: RetryScope | undefined;

  public constructor(options: EmbeddingIndexCoordinatorOptions) {
    this.entityDb = options.entityDb;
    this.embeddingDb = options.embeddingDb;
    this.embeddingDbPath = options.embeddingDbPath;
    this.entityRegistry = options.entityRegistry;
    this.jobQueueService = options.jobQueueService;
    this.logger = options.logger;
    this.embeddingsEnabled = options.embeddingsEnabled;
    this.retries = options.retries;
  }

  /**
   * Keep a renamed entity's embedding under its new id. The text it was
   * made from did not change, so nothing is embedded again.
   */
  public async renameEmbedding(
    entityType: string,
    from: string,
    to: string,
  ): Promise<void> {
    this.retries?.cancel(embeddingRetryKey(entityType, from));
    await this.deleteEmbedding(entityType, to);
    await this.embeddingDb
      .update(embeddings)
      .set({ entityId: to })
      .where(
        and(
          eq(embeddings.entityType, entityType),
          eq(embeddings.entityId, from),
        ),
      );
  }

  /** The search connection's attachment isn't visible on the transaction's
   * connection. Attach once here so the index rolls back with the rows. */
  public async deleteInTransaction(
    transaction: EntityTransaction,
    targets: readonly { entityType: string; id: string }[],
  ): Promise<void> {
    await transaction.run(sql`ATTACH DATABASE ${this.embeddingDbPath} AS emb`);
    for (const { entityType, id } of targets) {
      await transaction.run(
        sql`DELETE FROM emb.embeddings WHERE entity_type = ${entityType} AND entity_id = ${id}`,
      );
    }
  }

  public cancelRetry(entityType: string, entityId: string): void {
    this.retries?.cancel(embeddingRetryKey(entityType, entityId));
  }

  public async deleteEmbedding(
    entityType: string,
    entityId: string,
  ): Promise<void> {
    this.cancelRetry(entityType, entityId);
    await this.embeddingDb
      .delete(embeddings)
      .where(
        and(
          eq(embeddings.entityType, entityType),
          eq(embeddings.entityId, entityId),
        ),
      );
  }

  public async store(data: StoreEmbeddingData): Promise<void> {
    await this.embeddingDb
      .insert(embeddings)
      .values({
        entityId: data.entityId,
        entityType: data.entityType,
        embedding: data.embedding,
        contentHash: data.contentHash,
      })
      .onConflictDoUpdate({
        target: [embeddings.entityId, embeddings.entityType],
        set: {
          embedding: data.embedding,
          contentHash: data.contentHash,
        },
      });
  }

  /**
   * Carry an embedding over to a row's new content hash, when what it
   * embeds is unchanged: only an embedding of the old content moves, so a
   * newer one, or none, is left for the backfill to find.
   */
  public async retag(
    entityType: string,
    entityId: string,
    from: string,
    to: string,
  ): Promise<void> {
    await this.embeddingDb
      .update(embeddings)
      .set({ contentHash: to })
      .where(
        and(
          eq(embeddings.entityType, entityType),
          eq(embeddings.entityId, entityId),
          eq(embeddings.contentHash, from),
        ),
      );
  }

  public async backfillMissing(): Promise<EmbeddingBackfillResult> {
    if (!this.embeddingsEnabled) {
      this.logger.debug(
        "Skipping embedding backfill; semantic indexing is disabled",
      );
      return { queued: 0, skipped: 0 };
    }

    const candidates = await this.getBackfillCandidates();
    if (candidates.tableMissing) {
      this.logger.debug("Skipping embedding backfill; entities table missing");
      return { queued: 0, skipped: 0 };
    }

    // The backfill runs at start: an embedding that failed for good, as in a
    // provider outage, is retried once per start.
    let queued = 0;
    let skipped = candidates.skipped - candidates.failedRows.length;
    for (const row of [
      ...candidates.rowsToBackfill,
      ...candidates.failedRows,
    ]) {
      const result = await this.enqueue({
        entityId: row.id,
        entityType: row.entityType,
        contentHash: row.contentHash,
        operation: "update",
      });
      if (result.jobId) queued++;
      else skipped++;
    }

    return { queued, skipped };
  }

  public async getIndexStats(): Promise<EmbeddingIndexStats> {
    const candidates = await this.getBackfillCandidates();
    return {
      missingEmbeddings: candidates.missingEmbeddings,
      staleEmbeddings: candidates.staleEmbeddings,
      failedEmbeddings: candidates.failedEmbeddings,
      embeddableEntities: candidates.embeddableEntities,
      embeddedEntities: candidates.embeddedEntities,
    };
  }

  public async enqueue(
    input: EnqueueEmbeddingInput,
  ): Promise<EntityMutationResult> {
    const {
      entityId,
      entityType,
      contentHash,
      operation,
      restated,
      priority,
      maxRetries,
      eventContext,
    } = input;

    const entityConfig = this.entityRegistry.getEntityTypeConfig(entityType);
    if (!this.embeddingsEnabled || entityConfig.embeddable === false) {
      this.logger.debug(
        `Skipping embedding for ${
          this.embeddingsEnabled
            ? "non-embeddable entity type"
            : "disabled indexing"
        }: ${entityType}:${entityId}`,
      );
      return { entityId, jobId: "", skipped: false, contentHash };
    }

    const jobData: EmbeddingJobData = {
      id: entityId,
      entityType,
      contentHash,
      operation,
      ...(restated && { restated }),
    };
    const enqueueJob = (): Promise<string> =>
      this.jobQueueService.enqueue({
        type: SHELL_CHANNELS.embedding,
        data: jobData,
        options: {
          priority: priority ?? EMBEDDING_JOB_PRIORITY,
          ...(maxRetries !== undefined && { maxRetries }),
          source: "entity-service",
          deduplication: "coalesce",
          deduplicationKey: `embedding:${entityType}:${entityId}:${contentHash}`,
          metadata: {
            operationType: "data_processing",
            operationTarget: entityId,
            ...(eventContext?.interfaceType
              ? {
                  interfaceType: eventContext.interfaceType,
                  requestedByInterface: eventContext.interfaceType,
                }
              : {}),
            ...(eventContext?.actor
              ? {
                  requestedByActor: eventContext.actor,
                  ...(eventContext.actor.kind === "user"
                    ? { requestedByUserId: eventContext.actor.userId }
                    : {}),
                }
              : {}),
            silent: true,
          },
        },
      });

    // The job queue refuses an enqueue while another process holds its write
    // lock past the enqueue budget. The entity is committed by now, so the
    // mutation resolves with no job id and the embedding is enqueued again in
    // the background: one retry per entity, the latest content winning. A
    // retry still pending when the process exits is lost; the startup
    // backfill (backfillMissing) then finds that entity's embedding missing or
    // stale and enqueues it, so it stays the crash-safety net. An outbox would
    // replace both, but the job queue lives in a separate database by design.
    const key = embeddingRetryKey(entityType, entityId);
    let jobId: string;
    try {
      jobId = await enqueueJob();
    } catch (error) {
      if (!this.retries) throw error;
      void this.retries.retry(
        enqueueJob,
        error,
        `queue the embedding for ${key}`,
        key,
      );
      return { entityId, jobId: "", skipped: false, contentHash };
    }
    // A queued embedding of newer content replaces an older pending retry.
    this.retries?.cancel(key);
    this.logger.debug(
      `Queued embedding job for ${entityType}:${entityId} (job: ${jobId})`,
    );
    return { entityId, jobId, skipped: false, contentHash };
  }

  private async getBackfillCandidates(): Promise<EmbeddingBackfillCandidates> {
    if (!(await this.hasEntityTable())) {
      return {
        tableMissing: true,
        skipped: 0,
        rowsToBackfill: [],
        failedRows: [],
        missingEmbeddings: 0,
        staleEmbeddings: 0,
        failedEmbeddings: 0,
        embeddableEntities: 0,
        embeddedEntities: 0,
      };
    }

    const failedEmbeddingKeys = await this.getFailedEmbeddingKeys();
    // An entry of a type no loaded plugin registers, left by one that was
    // loaded once, is not indexed: nothing can embed or search it.
    const entityRows = (
      await this.entityDb
        .select({
          id: entities.id,
          entityType: entities.entityType,
          contentHash: entities.contentHash,
        })
        .from(entities)
    ).filter((row) => this.entityRegistry.hasEntityType(row.entityType));
    const embeddingRows = await this.embeddingDb
      .select({
        entityId: embeddings.entityId,
        entityType: embeddings.entityType,
        contentHash: embeddings.contentHash,
      })
      .from(embeddings);

    // A type found by its file's text has something to embed only once read.
    const readsFiles = (type: string): boolean =>
      this.entityRegistry.getAdapter(type).readText !== undefined;
    const read = entityRows.some((row) => readsFiles(row.entityType))
      ? await readHashes(this.entityDb)
      : new Set<string>();

    const embeddingHashes = new Map<string, string>();
    for (const row of embeddingRows) {
      embeddingHashes.set(`${row.entityType}:${row.entityId}`, row.contentHash);
    }

    const entries = entityRows
      .filter(
        (row) =>
          this.entityRegistry.getEntityTypeConfig(row.entityType).embeddable !==
            false &&
          (!readsFiles(row.entityType) || read.has(row.contentHash)),
      )
      .map((row) => ({
        row,
        state: embeddingEntryState({
          contentHash: row.contentHash,
          embeddedHash: embeddingHashes.get(`${row.entityType}:${row.id}`),
          failed: failedEmbeddingKeys.has(
            embeddingReferenceKey({
              entityId: row.id,
              entityType: row.entityType,
              contentHash: row.contentHash,
            }),
          ),
        }),
      }));
    const rowsIn = (
      ...states: readonly EmbeddingEntryState[]
    ): EmbeddingBackfillCandidate[] =>
      entries
        .filter(({ state }) => states.includes(state))
        .map(({ row }) => row);
    const rowsToBackfill = rowsIn("missing", "stale");
    const failedRows = rowsIn("failed");

    return {
      tableMissing: false,
      skipped: entityRows.length - rowsToBackfill.length,
      rowsToBackfill,
      failedRows,
      missingEmbeddings: rowsIn("missing").length,
      staleEmbeddings: rowsIn("stale").length,
      failedEmbeddings: failedRows.length,
      embeddableEntities: entries.length,
      embeddedEntities: rowsIn("embedded").length,
    };
  }

  private async getFailedEmbeddingKeys(): Promise<Set<string>> {
    const failedJobs = await this.jobQueueService.getFailedJobs([
      SHELL_CHANNELS.embedding,
    ]);
    const failedEmbeddingKeys = new Set<string>();
    for (const job of failedJobs) {
      const reference = parseEmbeddingFailureReference(job);
      if (reference) {
        failedEmbeddingKeys.add(embeddingReferenceKey(reference));
      }
    }
    return failedEmbeddingKeys;
  }

  private async hasEntityTable(): Promise<boolean> {
    const rows = await this.entityDb.all<{ name: string }>(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'entities'`,
    );
    return rows.length > 0;
  }
}
