import { and, eq, gt, asc, sql, type SQL } from "drizzle-orm";
import { z } from "@brains/utils/zod";
import { prepareRuntimeStateValue } from "./wire-value";
import { isDeepStrictEqual } from "node:util";
import {
  runtimeStateRecords,
  type RuntimeStateRecord,
} from "./schema/runtime-state";
import type { RuntimeStateDB } from "./db";
import type {
  IRuntimeStateStore,
  RuntimeStateRecordValue,
  RuntimeStateValueSchema,
  RuntimeStateListOptions,
} from "./types";

// Qualified SDK owners include encoded package and declaration identifiers.
const namespacePattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,511}$/;
const maxKeyLength = 512;
const selectedKeys = z.array(z.string().min(1).max(maxKeyLength)).max(500);
const pageLimit = z.number().int().min(1).max(1000);
const keyDecoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export class RuntimeStateStore<T, TInput = T> implements IRuntimeStateStore<
  T,
  TInput
> {
  private readonly db: RuntimeStateDB;
  private readonly namespace: string;
  private readonly schema: RuntimeStateValueSchema<T, TInput>;
  private readonly now: () => Date;

  constructor(
    db: RuntimeStateDB,
    namespace: string,
    schema: RuntimeStateValueSchema<T, TInput>,
    now: () => Date = () => new Date(),
  ) {
    assertValidNamespace(namespace);
    this.db = db;
    this.namespace = namespace;
    this.schema = schema;
    this.now = now;
  }

  async get(key: string): Promise<T | null> {
    const normalizedKey = normalizeKey(key);
    const rows = await this.db
      .select()
      .from(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          eq(runtimeStateRecords.key, normalizedKey),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;
    return this.schema.parse(row.value);
  }

  async has(key: string): Promise<boolean> {
    const normalizedKey = normalizeKey(key);
    const rows = await this.db
      .select({ key: runtimeStateRecords.key })
      .from(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          eq(runtimeStateRecords.key, normalizedKey),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async set(key: string, value: TInput): Promise<void> {
    const normalizedKey = normalizeKey(key);
    const wireValue = prepareRuntimeStateValue(this.schema, value);
    // Drizzle binds a JS null as SQL NULL before its JSON encoder runs.
    const storedValue = wireValue === null ? sql`'null'` : wireValue;
    const timestamp = this.now().getTime();

    await this.db
      .insert(runtimeStateRecords)
      .values({
        namespace: this.namespace,
        key: normalizedKey,
        value: storedValue,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .onConflictDoUpdate({
        target: [runtimeStateRecords.namespace, runtimeStateRecords.key],
        set: {
          value: storedValue,
          updatedAt: timestamp,
        },
      });
  }

  async setIfNotExists(key: string, value: TInput): Promise<boolean> {
    const normalizedKey = normalizeKey(key);
    const wireValue = prepareRuntimeStateValue(this.schema, value);
    const storedValue = wireValue === null ? sql`'null'` : wireValue;
    const timestamp = this.now().getTime();

    const result = await this.db
      .insert(runtimeStateRecords)
      .values({
        namespace: this.namespace,
        key: normalizedKey,
        value: storedValue,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .onConflictDoNothing({
        target: [runtimeStateRecords.namespace, runtimeStateRecords.key],
      });

    return Number(result.rowsAffected) > 0;
  }

  async compareAndSet(
    key: string,
    expected: T,
    value: TInput,
  ): Promise<boolean> {
    const normalizedKey = normalizeKey(key);
    const wireValue = prepareRuntimeStateValue(this.schema, value);
    const [snapshot] = await this.db
      .select({ value: runtimeStateRecords.value })
      .from(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          eq(runtimeStateRecords.key, normalizedKey),
        ),
      )
      .limit(1);
    if (
      !snapshot ||
      !isDeepStrictEqual(this.schema.parse(snapshot.value), expected)
    )
      return false;
    // Compare the exact wire snapshot in SQL, not its parsed output. Another
    // connection changing it after this read makes the atomic update fail.
    const expectedWire = snapshot.value === null ? sql`'null'` : snapshot.value;
    const storedValue = wireValue === null ? sql`'null'` : wireValue;
    const result = await this.db
      .update(runtimeStateRecords)
      .set({ value: storedValue, updatedAt: this.now().getTime() })
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          eq(runtimeStateRecords.key, normalizedKey),
          eq(runtimeStateRecords.value, expectedWire),
        ),
      );
    return Number(result.rowsAffected) === 1;
  }

  async delete(key: string): Promise<boolean> {
    const normalizedKey = normalizeKey(key);
    const result = await this.db
      .delete(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          eq(runtimeStateRecords.key, normalizedKey),
        ),
      );
    return Number(result.rowsAffected) > 0;
  }

  async list(
    options: RuntimeStateListOptions = {},
  ): Promise<RuntimeStateRecordValue<T>[]> {
    const rows = await this.listRows(options);
    return rows.map((row) => ({
      key: row.key,
      value: this.schema.parse(row.value),
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    }));
  }

  async clear(
    options: { keyPrefix?: string | undefined } = {},
  ): Promise<number> {
    // Cleanup must not parse values: old schema versions and corrupt records
    // still need to be removable. One statement also avoids partial deletion.
    const result = await this.db
      .delete(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          keyPrefixCondition(options.keyPrefix),
        ),
      );
    return Number(result.rowsAffected);
  }

  private async listRows(
    options: RuntimeStateListOptions,
  ): Promise<Omit<RuntimeStateRecord, "namespace">[]> {
    const { keyPrefix, afterKey, limit, keys } = options;
    const selected = keys === undefined ? undefined : selectedKeys.parse(keys);
    if (afterKey !== undefined) normalizeKey(afterKey);
    if (limit !== undefined) pageLimit.parse(limit);
    const query = this.db
      .select({
        value: runtimeStateRecords.value,
        createdAt: runtimeStateRecords.createdAt,
        updatedAt: runtimeStateRecords.updatedAt,
        // libsql's text decoder can truncate embedded NULs. Only these
        // exceptional keys need to cross the driver boundary as a blob.
        key: sql`CASE WHEN instr(${runtimeStateRecords.key}, char(0)) > 0
          THEN CAST(${runtimeStateRecords.key} AS BLOB) ELSE ${runtimeStateRecords.key} END`.mapWith(
          (key: string | Uint8Array | ArrayBuffer): string =>
            typeof key === "string" ? key : keyDecoder.decode(key),
        ),
      })
      .from(runtimeStateRecords)
      .where(
        and(
          eq(runtimeStateRecords.namespace, this.namespace),
          // Bind the whole selection once. This keeps the same statement
          // shape for a one-key lookup and a full page of keys.
          selected &&
            sql`${runtimeStateRecords.key} IN (SELECT value FROM json_each(${JSON.stringify(selected)}))`,
          keyPrefixCondition(keyPrefix),
          afterKey !== undefined
            ? gt(runtimeStateRecords.key, afterKey)
            : undefined,
        ),
      )
      .orderBy(asc(runtimeStateRecords.key))
      .$dynamic();
    return limit === undefined ? query : query.limit(limit);
  }
}

function assertValidNamespace(namespace: string): void {
  if (!namespacePattern.test(namespace)) {
    throw new Error(
      `Invalid runtime state namespace: ${namespace}. Use 1-512 alphanumeric, _, ., :, or - characters.`,
    );
  }
}

function normalizeKey(key: string): string {
  if (key.length === 0 || key.length > maxKeyLength) {
    throw new Error("Runtime state keys must be 1-512 characters long");
  }
  return key;
}

function keyPrefixCondition(keyPrefix: string | undefined): SQL | undefined {
  if (keyPrefix === undefined) return undefined;
  normalizeKeyPrefix(keyPrefix);
  // Byte matching keeps wildcard characters literal and preserves embedded NULs.
  return sql`substr(CAST(${runtimeStateRecords.key} AS BLOB), 1, length(CAST(${keyPrefix} AS BLOB))) = CAST(${keyPrefix} AS BLOB)`;
}

function normalizeKeyPrefix(keyPrefix: string): string {
  if (keyPrefix.length > maxKeyLength) {
    throw new Error(
      "Runtime state key prefixes must be 512 characters or shorter",
    );
  }
  return keyPrefix;
}
