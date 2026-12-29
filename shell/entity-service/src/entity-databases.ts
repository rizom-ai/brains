import type { Client } from "@libsql/client";
import { applySqlitePragmas } from "@brains/db";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { createEntityDatabase, ensureFtsTable, type EntityDB } from "./db";
import {
  createEmbeddingDatabase,
  migrateEmbeddingDatabase,
  attachEmbeddingDatabase,
  dbUrlToPath,
  type EmbeddingDB,
} from "./db/embedding-db";
import { finishPortfolioIndexMove } from "./db/portfolio-index-move";
import {
  acquireDatabaseLease,
  type DatabaseLeaseConflictError,
  type HeldDatabaseLease,
} from "./database-lease";
import type { EmbeddingIdentity } from "./embedding-types";
import type { EntityDbConfig } from "./types";

/**
 * The entity service's three connections: the entity database, a second
 * connection to it for search, and the embedding database. Opens them,
 * prepares them (pragmas, this process's lease, FTS, the embedding schema
 * and its ATTACH), and closes them.
 */
export class EntityDatabases {
  public readonly db: EntityDB;
  public readonly searchDb: EntityDB;
  public readonly embeddingDb: EmbeddingDB;
  private readonly dbClient: Client;
  private readonly dbUrl: string;
  private readonly searchDbClient: Client;
  private readonly embeddingDbClient: Client;
  private readonly logger: Logger;
  private readonly onLeaseLost: (conflict: DatabaseLeaseConflictError) => void;
  /** This process's lease on a local database file, held while it runs. */
  private databaseLease: HeldDatabaseLease | undefined;

  constructor(
    dbConfig: EntityDbConfig,
    embeddingDbConfig: EntityDbConfig,
    logger: Logger,
    onLeaseLost?: (conflict: DatabaseLeaseConflictError) => void,
  ) {
    this.logger = logger;
    this.onLeaseLost =
      onLeaseLost ??
      ((conflict): void =>
        logger.error("Lost the entity database lease", {
          error: conflict.message,
        }));
    const { db, client, url } = createEntityDatabase(dbConfig);
    this.db = db;
    this.dbClient = client;
    this.dbUrl = url;

    let searchDbClient: Client | undefined;
    try {
      // Search has a dedicated connection because libSQL replaces a client's
      // connection after every transaction, losing connection-local ATTACHes.
      const search = createEntityDatabase(dbConfig);
      searchDbClient = search.client;
      this.searchDb = search.db;
      this.searchDbClient = search.client;

      // Set up separate embedding database
      const emb = createEmbeddingDatabase(embeddingDbConfig);
      this.embeddingDb = emb.db;
      this.embeddingDbClient = emb.client;
    } catch (error) {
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

  /** Close every connection, attempting each; the first failure is thrown. */
  public close(): void {
    let firstError: unknown;
    let failed = false;
    try {
      this.embeddingDbClient.close();
    } catch (error) {
      firstError = error;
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

  /** Stop renewing the lease and keep its row, which then expires. */
  public stopDatabaseLease(): void {
    this.databaseLease?.stop();
  }

  /**
   * Stop renewing this process's database lease and delete it: the clean
   * stop that tells offline maintenance the brain is gone. Call before close.
   */
  public async releaseDatabaseLease(): Promise<void> {
    await this.databaseLease?.release();
  }

  public async initializeDatabase(
    embeddingDbConfig: EntityDbConfig,
    embeddingIdentity: EmbeddingIdentity,
    runWrite: <TResult>(write: () => Promise<TResult>) => Promise<TResult>,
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
        runWrite,
        onRenewalProblem: (problem) =>
          this.logger.warn("Could not renew the entity database lease", {
            error: getErrorMessage(problem),
          }),
        onLost: this.onLeaseLost,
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
    const indexPath = dbUrlToPath(embeddingDbConfig.url);
    await finishPortfolioIndexMove(this.dbClient, indexPath);
    await attachEmbeddingDatabase(this.searchDbClient, indexPath);
  }
}

/** A database file on this machine's disks, not in memory or remote. */
function isLocalDatabaseFile(url: string): boolean {
  if (!url.startsWith("file:")) return false;
  const path = url.slice("file:".length);
  return path !== ":memory:" && !path.startsWith(":memory:?") && path !== "";
}
