import { SHELL_CHANNELS } from "@brains/contracts";
import { assetRefSchema, type AssetRef } from "@brains/assets";
import type { IJobQueueService } from "@brains/job-queue";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { and, eq, inArray } from "drizzle-orm";
import type { EntityDB } from "./db";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import { deleteEntityFts, insertEntityFts } from "./entity-fts";
import {
  indexedText,
  isFileReadingSettled,
  readTextOf,
  recordFileText,
  recordReadFailure,
  settledReadHashes,
} from "./entity-read-text";
import type { EntityRegistry } from "./types";
import type { EntityTransaction } from "./projection-transaction-runner";
import { entities } from "./schema/entities";
import type { EntityReadText, EntityTextReader } from "./types";

/** Reads run behind embeddings: they feed them, and a person waits on neither. */
const READ_TEXT_JOB_PRIORITY = -20;

/** What a read of one file needs: the file, named by its entries' content hash. */
export interface ReadTextJobData {
  contentHash: string;
}

/** An entry as the index sees it. */
interface FileEntry {
  entityType: string;
  entityId: string;
  content: string;
  contentHash: string;
  metadata: Record<string, unknown>;
}

export interface FileTextIndexOptions {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  jobQueueService: IJobQueueService;
  embeddingIndex: EmbeddingIndexCoordinator;
  runTransaction: <T>(
    work: (transaction: EntityTransaction) => Promise<T>,
  ) => Promise<T>;
  /** Runs one autocommit write in turn with the database's transactions. */
  runWrite: <T>(write: () => Promise<T>) => Promise<T>;
  readAsset: (ref: AssetRef) => Promise<Uint8Array>;
  logger: Logger;
  now?: () => number;
  /** Told of the entries whose file was read and has text. */
  onRead?: (
    entries: ReadonlyArray<{ entityType: string; entityId: string }>,
  ) => Promise<void>;
}

/**
 * Keeps the text read from stored files and indexes the entries found by
 * it: a type that declares a reader is searched by its file's text, never by
 * its content. One reading serves every entry that names the same file.
 */
export class FileTextIndex {
  private readonly options: FileTextIndexOptions;
  private readonly now: () => number;

  public constructor(options: FileTextIndexOptions) {
    this.options = options;
    this.now = options.now ?? Date.now;
  }

  private readerOf(entityType: string): EntityTextReader | undefined {
    return this.options.entityRegistry.getAdapter(entityType).readText;
  }

  private readerTypes(): string[] {
    return this.options.entityRegistry
      .getAllEntityTypes()
      .filter((type) => this.readerOf(type) !== undefined);
  }

  /** Whether the entry is found by its file's text: its type reads files, and this one. */
  private reads(entry: Pick<FileEntry, "entityType" | "metadata">): boolean {
    return this.readerOf(entry.entityType)?.appliesTo(entry.metadata) === true;
  }

  /** What is known of an entry's file text; nothing for an entry not found by it. */
  public async textOf(entry: {
    entityType: string;
    contentHash: string;
    metadata: Record<string, unknown>;
  }): Promise<EntityReadText | undefined> {
    if (!this.reads(entry)) return undefined;
    return readTextOf(this.options.db, entry.contentHash);
  }

  /**
   * After a write commits: an entry whose file has not been read asks for a
   * reading. One already read was indexed by the write itself.
   */
  public async afterWrite(entry: Omit<FileEntry, "entityId">): Promise<void> {
    if (!this.reads(entry) || !isAssetRef(entry.content)) return;
    const known = await readTextOf(this.options.db, entry.contentHash);
    if (isFileReadingSettled(known?.status ?? "unread")) return;
    await this.enqueue(entry.contentHash);
  }

  /**
   * At startup: ask once for every file an entry is found by that has no
   * reading, or whose last one failed.
   */
  public async backfillMissing(): Promise<{ queued: number }> {
    const types = this.readerTypes();
    if (types.length === 0) return { queued: 0 };
    const settled = await settledReadHashes(this.options.db);
    const rows = await this.options.db
      .select({
        entityType: entities.entityType,
        content: entities.content,
        contentHash: entities.contentHash,
        metadata: entities.metadata,
      })
      .from(entities)
      .where(inArray(entities.entityType, types));
    const hashes = new Set(
      rows
        .filter(
          (row) =>
            !settled.has(row.contentHash) &&
            isAssetRef(row.content) &&
            this.reads(row),
        )
        .map((row) => row.contentHash),
    );
    await Promise.all([...hashes].map((hash) => this.enqueue(hash)));
    return { queued: hashes.size };
  }

  /**
   * The read job: read the file once, record what it says, then index every
   * entry that names it. A failed read keeps any earlier reading and is
   * thrown for the queue to retry.
   */
  public async read({ contentHash }: ReadTextJobData): Promise<void> {
    const [entry] = await this.entriesOf(this.options.db, contentHash);
    if (!entry) return;
    const known = await readTextOf(this.options.db, contentHash);
    if (!isFileReadingSettled(known?.status ?? "unread")) {
      const reader = this.readerOf(entry.entityType);
      const ref = assetRefSchema.safeParse(entry.content);
      if (!reader || !ref.success) return;
      try {
        const fileText = await reader.read(
          await this.options.readAsset(ref.data),
        );
        await this.options.runWrite(() =>
          recordFileText(this.options.db, contentHash, fileText, this.now()),
        );
      } catch (error) {
        await this.options.runWrite(() =>
          recordReadFailure(
            this.options.db,
            contentHash,
            getErrorMessage(error, "The file could not be read"),
            this.now(),
          ),
        );
        throw error;
      }
    }
    await this.index(contentHash);
  }

  /**
   * Index every entry naming this file by its text, or not at all when it
   * has none, then bring their embeddings in line.
   */
  private async index(contentHash: string): Promise<void> {
    const { entries, text } = await this.options.runTransaction(
      async (transaction) => {
        const named = await this.entriesOf(transaction, contentHash);
        const read = indexedText(await readTextOf(transaction, contentHash));
        // One statement at a time: a transaction runs them in order.
        await named.reduce(async (previous, { entityType, entityId }) => {
          await previous;
          await deleteEntityFts(transaction, entityType, entityId);
          if (read !== undefined)
            await insertEntityFts(transaction, entityType, entityId, read);
        }, Promise.resolve());
        return { entries: named, text: read };
      },
    );
    if (text !== undefined && entries.length > 0)
      await this.options.onRead?.(
        entries.map(({ entityType, entityId }) => ({ entityType, entityId })),
      );
    await Promise.all(
      entries.map(({ entityType, entityId }) =>
        text === undefined
          ? this.options.embeddingIndex.deleteEmbedding(entityType, entityId)
          : this.options.embeddingIndex.enqueue({
              entityType,
              entityId,
              contentHash,
              operation: "update",
            }),
      ),
    );
  }

  /** The entries found by this file's text. */
  private async entriesOf(
    database: Pick<EntityDB, "select">,
    contentHash: string,
  ): Promise<FileEntry[]> {
    const types = this.readerTypes();
    if (types.length === 0) return [];
    const rows = await database
      .select({
        entityType: entities.entityType,
        entityId: entities.id,
        content: entities.content,
        contentHash: entities.contentHash,
        metadata: entities.metadata,
      })
      .from(entities)
      .where(
        and(
          eq(entities.contentHash, contentHash),
          inArray(entities.entityType, types),
        ),
      );
    return rows.filter((row) => this.reads(row));
  }

  private async enqueue(contentHash: string): Promise<void> {
    const data: ReadTextJobData = { contentHash };
    try {
      await this.options.jobQueueService.enqueue({
        type: SHELL_CHANNELS.readText,
        data,
        options: {
          priority: READ_TEXT_JOB_PRIORITY,
          source: "entity-service",
          deduplication: "coalesce",
          deduplicationKey: `read-text:${contentHash}`,
          metadata: {
            operationType: "data_processing",
            operationTarget: contentHash,
            silent: true,
          },
        },
      });
    } catch (error) {
      // The next start asks again for every file without a reading.
      this.options.logger.warn("Could not queue a file reading", {
        contentHash,
        error: getErrorMessage(error, "unknown"),
      });
    }
  }
}

function isAssetRef(content: string): boolean {
  return assetRefSchema.safeParse(content).success;
}
