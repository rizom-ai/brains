import { Database, SQLiteError, type Statement } from "bun:sqlite";
import { chmodSync, closeSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { SerialQueue } from "@brains/utils/serial-queue";

/** Another process has the store open: during a deploy, the previous brain. */
export class StoreBusyError extends Error {
  constructor() {
    super("Another process holds this device store");
  }
}

/** What the file holds is no longer a store that can be used. */
export class StoreDamagedError extends Error {
  constructor(options?: ErrorOptions) {
    super("The device store is damaged", options);
  }
}

/**
 * This process cannot go on: a store could not be written, or the crypto
 * library crashed or did not answer. The library's memory, shared by every
 * device here, may be ahead of the disk, so nothing more is written and the
 * process starts afresh from what is on disk.
 */
export class DeviceProcessError extends Error {}

export class StoreClosedError extends Error {
  constructor() {
    super("The device store closed");
  }
}

export interface DeviceDatabaseOptions {
  path: string;
  /** The longest one unit of work may take. */
  unitLimitMs?: number | undefined;
  /** Told right before and after each commit; the crash tests stop there. */
  onCommit?: ((moment: "before" | "after") => void) | undefined;
}

type Value = string | number | Uint8Array | null;
type Row = Record<string, unknown>;

const DEFAULT_UNIT_LIMIT_MS = 30_000;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS app(name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS idb_database(name TEXT PRIMARY KEY, version INTEGER NOT NULL, stores TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS idb_record(store TEXT NOT NULL, key BLOB NOT NULL, value BLOB NOT NULL, PRIMARY KEY(store, key)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS idb_index(store TEXT NOT NULL, name TEXT NOT NULL, index_key BLOB NOT NULL, key BLOB NOT NULL, PRIMARY KEY(store, name, index_key, key)) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS idb_index_by_record ON idb_index(store, key);
`;

/**
 * One person's device store: one private SQLite file that one process at a
 * time may have open. Everything is written in units that are on disk, or not
 * written at all, once `unit` returns.
 */
export class DeviceDatabase {
  private readonly database: Database;
  private readonly statements = new Map<string, Statement<Row, Value[]>>();
  private readonly units = new SerialQueue();
  private readonly unitLimitMs: number;
  private readonly onCommit: (moment: "before" | "after") => void;
  private stopped: Error | undefined;
  private closed = false;
  /** Resolves when the transactions a unit started have ended. */
  settled: () => Promise<void> = () => Promise.resolve();

  constructor(options: DeviceDatabaseOptions) {
    this.unitLimitMs = options.unitLimitMs ?? DEFAULT_UNIT_LIMIT_MS;
    this.onCommit = options.onCommit ?? ((): void => undefined);
    mkdirSync(dirname(options.path), { recursive: true, mode: 0o700 });
    // SQLite gives its log the permissions of the file itself.
    closeSync(openSync(options.path, "a", 0o600));
    chmodSync(options.path, 0o600);
    this.database = new Database(options.path, { strict: true });
    try {
      // Exclusive before the log: the lock is then held until the file closes.
      this.database.run("PRAGMA locking_mode = EXCLUSIVE");
      this.database.run("PRAGMA journal_mode = WAL");
      // Every commit is on disk before it returns.
      this.database.run("PRAGMA synchronous = FULL");
      this.database.run("PRAGMA secure_delete = ON");
      this.database.run("PRAGMA cache_size = -1024");
      this.database.run("PRAGMA wal_autocheckpoint = 500");
      this.database.run("BEGIN IMMEDIATE");
      this.database.run(SCHEMA);
      this.database.run("COMMIT");
      const check = this.all("PRAGMA quick_check(1)")[0];
      if (check?.["quick_check"] !== "ok") throw new StoreDamagedError();
    } catch (error) {
      this.release();
      throw openingError(error);
    }
  }

  /** Why nothing is written any more, if so. */
  get failure(): Error | undefined {
    return this.stopped;
  }

  /**
   * Run `work` as one unit, after the units before it: all it writes reaches
   * the disk before its result is given back, or none of it does.
   */
  unit<T>(work: () => Promise<T> | T): Promise<T> {
    if (this.closed) {
      return Promise.reject(new StoreClosedError());
    }
    return this.units.run(async () => {
      if (this.stopped) throw this.stopped;
      this.begin();
      const outcome = await this.withinLimit(work).then(
        (value) => ({ done: true as const, value }),
        (error: unknown) => ({ done: false as const, error }),
      );
      if (!this.failure) await this.settled();
      if (!outcome.done) {
        // The library writes what must stay even when it answers with an
        // error, as after a message it could not read.
        this.commit();
        throw outcome.error;
      }
      this.commit();
      return outcome.value;
    });
  }

  /** Rows of one statement, prepared once. */
  all(sql: string, ...values: Value[]): Row[] {
    return this.prepared(sql).all(...values);
  }

  /** Write; a write that fails stops the store. */
  run(sql: string, ...values: Value[]): void {
    try {
      this.prepared(sql).run(...values);
    } catch (error) {
      this.stop("The device store cannot be written", error);
      throw error;
    }
  }

  private stop(reason: string, cause?: unknown): void {
    this.stopped ??= new DeviceProcessError(reason, { cause });
  }

  read(name: string): string | undefined {
    const value = this.all("SELECT value FROM app WHERE name = ?", name)[0]?.[
      "value"
    ];
    return typeof value === "string" ? value : undefined;
  }

  /** Keep or, without a value, forget what the device itself remembers. */
  write(values: Record<string, string | undefined>): Promise<void> {
    return this.unit(() => {
      for (const [name, value] of Object.entries(values)) {
        if (value === undefined) {
          this.run("DELETE FROM app WHERE name = ?", name);
        } else {
          this.run("INSERT OR REPLACE INTO app VALUES (?, ?)", name, value);
        }
      }
    });
  }

  /** Empty the store for another device. */
  wipe(): Promise<void> {
    return this.unit(() => {
      for (const table of ["app", "idb_database", "idb_record", "idb_index"]) {
        this.run(`DELETE FROM ${table}`);
      }
    });
  }

  /** Let the running units end, then give the store up; `last` runs between. */
  async close(last?: () => void): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.units.idle();
    last?.();
    this.stopped ??= new StoreClosedError();
    this.release();
  }

  private prepared(sql: string): Statement<Row, Value[]> {
    const known = this.statements.get(sql);
    if (known) return known;
    const statement = this.database.prepare<Row, Value[]>(sql);
    this.statements.set(sql, statement);
    return statement;
  }

  private async withinLimit<T>(work: () => Promise<T> | T): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        this.stop("The crypto library did not answer in time");
        reject(this.stopped);
      }, this.unitLimitMs);
    });
    try {
      return await Promise.race([Promise.resolve().then(work), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  private begin(): void {
    try {
      this.database.run("BEGIN IMMEDIATE");
    } catch (error) {
      this.stop("The device store cannot be written", error);
      throw this.stopped;
    }
  }

  private commit(): void {
    if (this.stopped) {
      this.rollback();
      throw this.stopped;
    }
    this.onCommit("before");
    try {
      this.database.run("COMMIT");
    } catch (error) {
      this.stop("The device store cannot be written", error);
      this.rollback();
      throw this.stopped;
    }
    this.onCommit("after");
  }

  private rollback(): void {
    if (this.database.inTransaction) this.database.run("ROLLBACK");
  }

  private release(): void {
    for (const statement of this.statements.values()) statement.finalize();
    this.statements.clear();
    this.database.close();
  }
}

function openingError(error: unknown): unknown {
  if (!(error instanceof SQLiteError)) return error;
  if (error.code?.startsWith("SQLITE_BUSY")) return new StoreBusyError();
  return error.code?.startsWith("SQLITE_CORRUPT") ||
    error.code === "SQLITE_NOTADB"
    ? new StoreDamagedError({ cause: error })
    : error;
}
