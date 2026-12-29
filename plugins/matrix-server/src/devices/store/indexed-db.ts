import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { DeviceDatabase } from "./device-database";
import { decodeKey, encodeKey, encodeOptionalKey } from "./key-encoding";
import { StoreSchema, type IndexSchema, type KeyPath } from "./store-schema";
import { decodeValue, encodeValue } from "./value-encoding";

/**
 * The part of IndexedDB that the crypto library uses, over a device's own
 * database. Anything outside that part throws, so a new version of the
 * library that needs more fails its tests instead of losing data.
 *
 * Two promises the library relies on hold here: a transaction's requests run
 * in order, with the code that waited for one running before the next; and a
 * transaction completes only after its writes are part of the unit that
 * `DeviceDatabase` then puts on disk as a whole.
 */

type Handler = ((event: StoreEvent) => void) | null;
type Row = Record<string, unknown>;

export class StoreEvent {
  readonly type: string;
  readonly target: unknown;

  constructor(type: string, target: unknown) {
    this.type = type;
    this.target = target;
  }
}

export class StoreVersionChangeEvent extends StoreEvent {
  readonly oldVersion: number;
  readonly newVersion: number;

  constructor(target: unknown, oldVersion: number, newVersion: number) {
    super("upgradeneeded", target);
    this.oldVersion = oldVersion;
    this.newVersion = newVersion;
  }
}

export class StoreKeyRange {
  readonly lower: unknown;
  readonly upper: unknown;
  readonly lowerOpen: boolean;
  readonly upperOpen: boolean;

  constructor(
    lower: unknown,
    upper: unknown,
    lowerOpen: boolean,
    upperOpen: boolean,
  ) {
    this.lower = lower;
    this.upper = upper;
    this.lowerOpen = lowerOpen;
    this.upperOpen = upperOpen;
  }

  static bound(
    lower: unknown,
    upper: unknown,
    lowerOpen = false,
    upperOpen = false,
  ): StoreKeyRange {
    return new StoreKeyRange(lower, upper, lowerOpen, upperOpen);
  }

  static lowerBound(lower: unknown, open = false): StoreKeyRange {
    return new StoreKeyRange(lower, undefined, open, true);
  }

  static upperBound(upper: unknown, open = false): StoreKeyRange {
    return new StoreKeyRange(undefined, upper, true, open);
  }
}

/** A condition on a key column for one key, a range, or everything. */
function condition(
  column: string,
  query: unknown,
): { sql: string; values: Uint8Array[] } {
  if (query === undefined || query === null) return { sql: "", values: [] };
  if (!(query instanceof StoreKeyRange)) {
    return { sql: ` AND ${column} = ?`, values: [encodeKey(query)] };
  }
  const lower =
    query.lower === undefined
      ? undefined
      : {
          sql: ` AND ${column} ${query.lowerOpen ? ">" : ">="} ?`,
          value: encodeKey(query.lower),
        };
  const upper =
    query.upper === undefined
      ? undefined
      : {
          sql: ` AND ${column} ${query.upperOpen ? "<" : "<="} ?`,
          value: encodeKey(query.upper),
        };
  const bounds = [lower, upper].filter((bound) => bound !== undefined);
  return {
    sql: bounds.map((bound) => bound.sql).join(""),
    values: bounds.map((bound) => bound.value),
  };
}

function unsupported(what: string): DOMException {
  return new DOMException(
    `The device store does not support ${what}`,
    "NotSupportedError",
  );
}

export class StoreRequest {
  result: unknown = undefined;
  error: unknown = null;
  readyState: "pending" | "done" = "pending";
  onsuccess: Handler = null;
  onerror: Handler = null;
  transaction: StoreTransaction | null = null;

  succeed(result: unknown): void {
    this.result = result;
    this.readyState = "done";
    this.onsuccess?.(new StoreEvent("success", this));
  }

  fail(error: unknown): void {
    this.result = undefined;
    this.error = error;
    this.readyState = "done";
    this.onerror?.(new StoreEvent("error", this));
  }
}

export class StoreOpenRequest extends StoreRequest {
  onupgradeneeded: ((event: StoreVersionChangeEvent) => void) | null = null;
  onblocked: Handler = null;
}

/** The transactions of one device's database, one at a time and in order. */
export class TransactionQueue {
  private readonly waiting: StoreTransaction[] = [];
  private running: StoreTransaction | undefined;
  private readonly idle: (() => void)[] = [];

  add(transaction: StoreTransaction): void {
    this.waiting.push(transaction);
    this.next();
  }

  ended(): void {
    this.running = undefined;
    this.next();
  }

  /** Resolves when every transaction added so far has ended. */
  async settled(): Promise<void> {
    if (!this.running) return;
    await new Promise<void>((resolve) => this.idle.push(resolve));
  }

  private next(): void {
    if (this.running) return;
    this.running = this.waiting.shift();
    if (this.running) this.running.begin();
    else for (const resolve of this.idle.splice(0)) resolve();
  }
}

interface Operation {
  request: StoreRequest;
  run: () => unknown;
}

export type StoreTransactionState =
  "waiting" | "running" | "committing" | "aborting" | "ended";

/**
 * A transaction waits for its turn. What was asked of it before it commits
 * still runs; nothing does once it aborts.
 */
export const storeTransactionMachine: StateMachine<
  StoreTransactionState,
  "begin" | "commit" | "abort" | "end"
> = defineStateMachine({
  name: "store transaction",
  initial: ["waiting"],
  states: ["waiting", "running", "committing", "aborting", "ended"],
  steps: {
    begin: { from: ["waiting"], to: "running" },
    commit: { from: ["waiting", "running"], to: "committing" },
    abort: {
      from: ["waiting", "running", "committing", "aborting"],
      to: "aborting",
    },
    end: { from: ["running", "committing", "aborting"], to: "ended" },
  },
});

export class StoreTransaction {
  onabort: Handler = null;
  oncomplete: Handler = null;
  onerror: Handler = null;
  error: unknown = null;
  readonly db: StoreDatabase;
  readonly mode: string;
  private readonly scope: readonly string[];
  private readonly operations: Operation[] = [];
  private state: StoreTransactionState = "waiting";
  private readonly onEnd: ((completed: boolean) => void) | undefined;

  constructor(
    db: StoreDatabase,
    mode: string,
    scope: readonly string[],
    onEnd?: (completed: boolean) => void,
  ) {
    this.db = db;
    this.mode = mode;
    this.scope = scope;
    this.onEnd = onEnd;
  }

  objectStore(name: string): StoreObjectStore {
    const reachable =
      this.mode === "versionchange" || this.scope.includes(name);
    if (!reachable || !this.db.schema.has(name)) {
      throw new DOMException(name, "NotFoundError");
    }
    return new StoreObjectStore(this, name);
  }

  commit(): void {
    this.state =
      storeTransactionMachine.next(this.state, "commit") ?? this.state;
  }

  abort(): void {
    const aborting = storeTransactionMachine.next(this.state, "abort");
    if (!aborting) {
      throw new DOMException("The transaction ended", "InvalidStateError");
    }
    this.state = aborting;
  }

  /** Queue an operation; a cursor reuses its request for each step. */
  request(
    run: () => unknown,
    request: StoreRequest = new StoreRequest(),
  ): StoreRequest {
    if (this.state !== "waiting" && this.state !== "running") {
      throw new DOMException(
        "The transaction is over",
        "TransactionInactiveError",
      );
    }
    request.readyState = "pending";
    request.transaction = this;
    this.operations.push({ request, run });
    return request;
  }

  write(run: () => unknown): StoreRequest {
    if (this.mode === "readonly") {
      throw new DOMException("The transaction only reads", "ReadOnlyError");
    }
    return this.request(run);
  }

  begin(): void {
    // One that was committed or aborted while it waited stays that.
    this.state =
      storeTransactionMachine.next(this.state, "begin") ?? this.state;
    if (this.mode !== "readonly") {
      const started = attempt(() =>
        this.db.device.run("SAVEPOINT idb_transaction"),
      );
      if (!started.done) {
        this.error = started.error;
        this.abort();
      }
    }
    this.later();
  }

  /** Callbacks, and promises they settle, run before the next step. */
  private later(): void {
    setImmediate(() => this.step());
  }

  private step(): void {
    if (this.state === "aborting") return this.end(false);
    const operation = this.operations.shift();
    if (!operation) return this.end(true);
    const outcome = attempt(operation.run);
    if (outcome.done) {
      operation.request.succeed(outcome.value);
    } else {
      this.error = outcome.error;
      this.abort();
      operation.request.fail(outcome.error);
    }
    this.later();
  }

  private end(finished: boolean): void {
    this.state = storeTransactionMachine.take(this.state, "end");
    const completed = this.release(finished);
    for (const { request } of this.operations.splice(0)) {
      request.fail(new DOMException("The transaction ended", "AbortError"));
    }
    if (completed) this.oncomplete?.(new StoreEvent("complete", this));
    else this.onabort?.(new StoreEvent("abort", this));
    this.onEnd?.(completed);
    this.db.transactions.ended();
  }

  /** Keep the transaction's writes for the unit, or take them back. */
  private release(finished: boolean): boolean {
    const { device } = this.db;
    if (this.mode === "readonly") return finished;
    // A stopped store took everything back already.
    if (device.failure) return false;
    const released = attempt(() => {
      if (!finished) device.run("ROLLBACK TO idb_transaction");
      device.run("RELEASE idb_transaction");
      if (!finished) this.db.reload();
    });
    return finished && released.done;
  }
}

function attempt(
  run: () => unknown,
): { done: true; value: unknown } | { done: false; error: unknown } {
  try {
    return { done: true, value: run() };
  } catch (error) {
    // Not lost: it goes to the request that asked and aborts its transaction.
    return { done: false, error };
  }
}

/** Reads an object store and an index have in common. */
abstract class StoreRows {
  protected abstract readonly transactionOf: StoreTransaction;
  /** Rows as `position` (what they are ordered by), `key` and `value`. */
  protected abstract readonly select: string;
  protected abstract readonly position: string;
  protected abstract readonly key: string;
  protected abstract readonly names: readonly string[];

  get(query: unknown): StoreRequest {
    return this.rows(query, 1, ([row]) => row && valueOf(row));
  }

  getAll(query?: unknown, count?: number): StoreRequest {
    return this.rows(query, count, (rows) => rows.map(valueOf));
  }

  getAllKeys(query?: unknown, count?: number): StoreRequest {
    return this.rows(query, count, (rows) =>
      rows.map((row) => decodeKey(bytes(row["key"]))),
    );
  }

  count(query?: unknown): StoreRequest {
    const { sql, values } = condition(this.position, query);
    return this.transactionOf.request(
      () =>
        this.device.all(
          `SELECT count(*) AS count FROM (${this.select}${sql})`,
          ...this.names,
          ...values,
        )[0]?.["count"],
    );
  }

  openCursor(query?: unknown, direction = "next"): StoreRequest {
    if (direction !== "next") throw unsupported(`direction ${direction}`);
    const { sql, values } = condition(this.position, query);
    const request = new StoreRequest();
    const order = `ORDER BY ${this.position}, ${this.key} LIMIT 1`;
    const step = (after?: Row): void => {
      this.transactionOf.request(() => {
        const [row] = after
          ? this.device.all(
              `${this.select}${sql} AND (${this.position}, ${this.key}) > (?, ?) ${order}`,
              ...this.names,
              ...values,
              bytes(after["position"]),
              bytes(after["key"]),
            )
          : this.device.all(
              `${this.select}${sql} ${order}`,
              ...this.names,
              ...values,
            );
        return row
          ? new StoreCursorWithValue(this.store, request, row, step)
          : null;
      }, request);
    };
    step();
    return request;
  }

  protected abstract readonly store: StoreObjectStore;

  protected get device(): DeviceDatabase {
    return this.transactionOf.db.device;
  }

  private rows(
    query: unknown,
    count: number | undefined,
    answer: (rows: Row[]) => unknown,
  ): StoreRequest {
    const { sql, values } = condition(this.position, query);
    return this.transactionOf.request(() =>
      answer(
        this.device.all(
          `${this.select}${sql} ORDER BY ${this.position}, ${this.key} LIMIT ?`,
          ...this.names,
          ...values,
          count === undefined || count === 0 ? -1 : count,
        ),
      ),
    );
  }
}

export class StoreObjectStore extends StoreRows {
  readonly transaction: StoreTransaction;
  readonly name: string;
  protected readonly transactionOf: StoreTransaction;
  protected readonly select =
    "SELECT key AS position, key, value FROM idb_record WHERE store = ?";
  protected readonly position = "key";
  protected readonly key = "key";
  protected readonly names: readonly string[];
  protected readonly store: StoreObjectStore = this;
  /** The store's name among those of all the device's databases. */
  private readonly path: string;

  constructor(transaction: StoreTransaction, name: string) {
    super();
    this.transaction = transaction;
    this.transactionOf = transaction;
    this.name = name;
    this.path = `${transaction.db.name}/${name}`;
    this.names = [this.path];
  }

  put(value: unknown, key?: unknown): StoreRequest {
    return this.save(value, key, () => undefined);
  }

  /** As `put`, for a key that must not be there yet. */
  add(value: unknown, key?: unknown): StoreRequest {
    return this.save(value, key, (encodedKey) => {
      const [taken] = this.device.all(
        "SELECT key FROM idb_record WHERE store = ? AND key = ?",
        this.path,
        encodedKey,
      );
      if (taken) throw new DOMException("The key exists", "ConstraintError");
    });
  }

  private save(
    value: unknown,
    key: unknown,
    check: (encodedKey: Uint8Array) => void,
  ): StoreRequest {
    const { keyPath, indexes } = this.schema;
    const recordKey = keyPath === null ? key : valueAt(value, keyPath);
    const encodedKey = encodeKey(recordKey);
    // Copied now: the caller may change the value before the write runs.
    const encodedValue = encodeValue(value);
    const entries = [...indexes].flatMap(([name, index]) => {
      const indexKey = encodeOptionalKey(valueAt(value, index.keyPath));
      return indexKey ? [{ name, index, indexKey }] : [];
    });
    return this.transaction.write(() => {
      check(encodedKey);
      this.dropIndexEntries(encodedKey);
      this.device.run(
        "INSERT OR REPLACE INTO idb_record VALUES (?, ?, ?)",
        this.path,
        encodedKey,
        encodedValue,
      );
      for (const { name, index, indexKey } of entries) {
        this.addIndexEntry(name, index, indexKey, encodedKey);
      }
      return recordKey;
    });
  }

  delete(query: unknown): StoreRequest {
    const { sql, values } = condition("key", query);
    return this.transaction.write(() => {
      const rows = this.device.all(
        `SELECT key FROM idb_record WHERE store = ?${sql}`,
        this.path,
        ...values,
      );
      for (const row of rows) {
        const key = bytes(row["key"]);
        this.dropIndexEntries(key);
        this.device.run(
          "DELETE FROM idb_record WHERE store = ? AND key = ?",
          this.path,
          key,
        );
      }
      return undefined;
    });
  }

  clear(): StoreRequest {
    return this.transaction.write(() => {
      this.erase();
      return undefined;
    });
  }

  index(name: string): StoreIndex {
    if (!this.schema.indexes.has(name)) {
      throw new DOMException(name, "NotFoundError");
    }
    return new StoreIndex(this, name);
  }

  createIndex(
    name: string,
    keyPath: KeyPath,
    options?: { unique?: boolean; multiEntry?: boolean } | null,
  ): StoreIndex {
    if (options?.multiEntry) throw unsupported("indexes with many entries");
    const index = { keyPath, unique: options?.unique ?? false };
    this.schema.indexes.set(name, index);
    this.transaction.db.saveSchema();
    const rows = this.device.all(
      "SELECT key, value FROM idb_record WHERE store = ?",
      this.path,
    );
    for (const row of rows) {
      const indexKey = encodeOptionalKey(valueAt(valueOf(row), keyPath));
      if (indexKey) {
        this.addIndexEntry(name, index, indexKey, bytes(row["key"]));
      }
    }
    return new StoreIndex(this, name);
  }

  erase(): void {
    this.device.run("DELETE FROM idb_index WHERE store = ?", this.path);
    this.device.run("DELETE FROM idb_record WHERE store = ?", this.path);
  }

  private get schema(): {
    keyPath: KeyPath | null;
    indexes: Map<string, IndexSchema>;
  } {
    return this.transaction.db.schema.require(this.name);
  }

  private dropIndexEntries(key: Uint8Array): void {
    if (this.schema.indexes.size === 0) return;
    this.device.run(
      "DELETE FROM idb_index WHERE store = ? AND key = ?",
      this.path,
      key,
    );
  }

  private addIndexEntry(
    name: string,
    index: IndexSchema,
    indexKey: Uint8Array,
    key: Uint8Array,
  ): void {
    const taken =
      index.unique &&
      this.device.all(
        "SELECT key FROM idb_index WHERE store = ? AND name = ? AND index_key = ? LIMIT 1",
        this.path,
        name,
        indexKey,
      ).length > 0;
    if (taken) throw new DOMException(name, "ConstraintError");
    this.device.run(
      "INSERT INTO idb_index VALUES (?, ?, ?, ?)",
      this.path,
      name,
      indexKey,
      key,
    );
  }
}

export class StoreIndex extends StoreRows {
  readonly name: string;
  readonly objectStore: StoreObjectStore;
  protected readonly transactionOf: StoreTransaction;
  protected readonly select =
    "SELECT entry.index_key AS position, entry.key, record.value FROM idb_index entry JOIN idb_record record ON record.store = entry.store AND record.key = entry.key WHERE entry.store = ? AND entry.name = ?";
  protected readonly position = "entry.index_key";
  protected readonly key = "entry.key";
  protected readonly names: readonly string[];
  protected readonly store: StoreObjectStore;

  constructor(objectStore: StoreObjectStore, name: string) {
    super();
    this.objectStore = objectStore;
    this.store = objectStore;
    this.name = name;
    this.transactionOf = objectStore.transaction;
    this.names = [
      `${objectStore.transaction.db.name}/${objectStore.name}`,
      name,
    ];
  }
}

export class StoreCursor {
  readonly key: unknown;
  readonly primaryKey: unknown;
  readonly request: StoreRequest;
  private readonly store: StoreObjectStore;
  private readonly row: Row;
  private readonly step: (after: Row) => void;

  constructor(
    store: StoreObjectStore,
    request: StoreRequest,
    row: Row,
    step: (after: Row) => void,
  ) {
    this.store = store;
    this.request = request;
    this.row = row;
    this.step = step;
    this.key = decodeKey(bytes(row["position"]));
    this.primaryKey = decodeKey(bytes(row["key"]));
  }

  continue(key?: unknown): void {
    if (key !== undefined) throw unsupported("skipping a cursor to a key");
    this.step(this.row);
  }

  update(value: unknown): StoreRequest {
    return this.store.put(value, this.primaryKey);
  }

  delete(): StoreRequest {
    return this.store.delete(this.primaryKey);
  }
}

export class StoreCursorWithValue extends StoreCursor {
  readonly value: unknown;

  constructor(
    store: StoreObjectStore,
    request: StoreRequest,
    row: Row,
    step: (after: Row) => void,
  ) {
    super(store, request, row, step);
    this.value = valueOf(row);
  }
}

/** A list of names as the browser gives one. */
class StoreNames extends Array<string> {
  item(index: number): string | null {
    return this[index] ?? null;
  }

  contains(name: string): boolean {
    return this.includes(name);
  }
}

/** One of the library's databases, within a device's own. */
export class StoreDatabase {
  onversionchange: Handler = null;
  onclose: Handler = null;
  onabort: Handler = null;
  onerror: Handler = null;
  readonly name: string;
  readonly device: DeviceDatabase;
  readonly transactions: TransactionQueue;
  schema: StoreSchema;
  private upgrade: StoreTransaction | undefined;
  private closed = false;

  constructor(
    name: string,
    device: DeviceDatabase,
    transactions: TransactionQueue,
  ) {
    this.name = name;
    this.device = device;
    this.transactions = transactions;
    this.schema = StoreSchema.load(device, name);
  }

  get version(): number {
    return this.schema.version;
  }

  get objectStoreNames(): StoreNames {
    return new StoreNames(...this.schema.names());
  }

  transaction(
    scope: string | Iterable<string>,
    mode = "readonly",
  ): StoreTransaction {
    if (this.closed) {
      throw new DOMException("The database is closed", "InvalidStateError");
    }
    const names = typeof scope === "string" ? [scope] : [...scope];
    const missing = names.find((name) => !this.schema.has(name));
    if (missing !== undefined) {
      throw new DOMException(missing, "NotFoundError");
    }
    const transaction = new StoreTransaction(this, mode, names);
    this.transactions.add(transaction);
    return transaction;
  }

  createObjectStore(
    name: string,
    options?: { keyPath?: KeyPath | null; autoIncrement?: boolean } | null,
  ): StoreObjectStore {
    if (options?.autoIncrement) throw unsupported("keys made by the store");
    const upgrade = this.requireUpgrade();
    this.schema.add(name, options?.keyPath ?? null);
    this.saveSchema();
    return new StoreObjectStore(upgrade, name);
  }

  deleteObjectStore(name: string): void {
    const store = this.requireUpgrade().objectStore(name);
    store.erase();
    this.schema.remove(name);
    this.saveSchema();
  }

  close(): void {
    this.closed = true;
  }

  saveSchema(): void {
    this.schema.save(this.device, this.name);
  }

  /** The schema as it is after an upgrade was taken back. */
  reload(): void {
    this.schema = StoreSchema.load(this.device, this.name);
  }

  /** Bring the database to `version`, letting the library change it. */
  raise(version: number, request: StoreOpenRequest): void {
    const before = this.version;
    const upgrade = new StoreTransaction(
      this,
      "versionchange",
      [],
      (completed) => {
        this.upgrade = undefined;
        request.transaction = null;
        if (completed) request.succeed(this);
        else request.fail(new DOMException("Upgrade aborted", "AbortError"));
      },
    );
    // Runs as the transaction's first step, so its writes belong to it.
    upgrade.request(() => {
      this.upgrade = upgrade;
      this.schema.version = version;
      this.saveSchema();
      request.result = this;
      request.readyState = "done";
      request.transaction = upgrade;
      request.onupgradeneeded?.(
        new StoreVersionChangeEvent(request, before, version),
      );
      return undefined;
    });
    this.transactions.add(upgrade);
  }

  private requireUpgrade(): StoreTransaction {
    if (!this.upgrade) {
      throw new DOMException("Not upgrading", "InvalidStateError");
    }
    return this.upgrade;
  }
}

/** Opens the library's databases inside the store of the device they are for. */
export class StoreFactory {
  private readonly devices = new Map<
    string,
    { device: DeviceDatabase; transactions: TransactionQueue }
  >();

  /** Databases named after `name` live in this device's store from now on. */
  attach(name: string, device: DeviceDatabase): void {
    const transactions = new TransactionQueue();
    device.settled = (): Promise<void> => transactions.settled();
    this.devices.set(name, { device, transactions });
  }

  detach(name: string): void {
    this.devices.delete(name);
  }

  open(name: string, version?: number): StoreOpenRequest {
    const request = new StoreOpenRequest();
    // The caller sets its handlers after this returns.
    setImmediate(() => {
      const outcome = attempt(() => this.database(name));
      if (!outcome.done) return request.fail(outcome.error);
      const { value: database } = outcome;
      if (!(database instanceof StoreDatabase)) return;
      const wanted = version ?? (database.version || 1);
      if (wanted < database.version) {
        return request.fail(
          new DOMException("The store is newer", "VersionError"),
        );
      }
      if (wanted === database.version) return request.succeed(database);
      return database.raise(wanted, request);
    });
    return request;
  }

  private database(name: string): StoreDatabase {
    // The library adds its own endings, as in "<name>::matrix-sdk-crypto". A
    // store holds one device, so within it only the ending is kept.
    const [owner = "", ...ending] = name.split("::");
    const held = this.devices.get(owner);
    if (!held) throw new DOMException(name, "NotFoundError");
    return new StoreDatabase(ending.join("::"), held.device, held.transactions);
  }
}

function valueAt(value: unknown, path: KeyPath): unknown {
  if (Array.isArray(path)) return path.map((entry) => valueAt(value, entry));
  if (path === "") return value;
  return path
    .split(".")
    .reduce<unknown>(
      (at, name) =>
        typeof at === "object" && at !== null
          ? Reflect.get(at, name)
          : undefined,
      value,
    );
}

function valueOf(row: Row): unknown {
  return decodeValue(bytes(row["value"]));
}

function bytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  throw new Error("The device store holds a damaged row");
}

/** Give the crypto library this IndexedDB as the one it finds. */
export function installIndexedDb(): StoreFactory {
  const factory = new StoreFactory();
  Object.assign(globalThis, {
    indexedDB: factory,
    IDBCursor: StoreCursor,
    IDBCursorWithValue: StoreCursorWithValue,
    IDBDatabase: StoreDatabase,
    IDBFactory: StoreFactory,
    IDBIndex: StoreIndex,
    IDBKeyRange: StoreKeyRange,
    IDBObjectStore: StoreObjectStore,
    IDBOpenDBRequest: StoreOpenRequest,
    IDBRequest: StoreRequest,
    IDBTransaction: StoreTransaction,
    IDBVersionChangeEvent: StoreVersionChangeEvent,
  });
  return factory;
}
