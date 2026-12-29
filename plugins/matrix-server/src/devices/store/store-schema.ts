import { z } from "@brains/utils/zod";
import type { DeviceDatabase } from "./device-database";

export type KeyPath = string | string[];

export interface IndexSchema {
  keyPath: KeyPath;
  unique: boolean;
}

interface ObjectStoreSchema {
  keyPath: KeyPath | null;
  indexes: Map<string, IndexSchema>;
}

const keyPathSchema = z.union([z.string(), z.array(z.string())]);
const storesSchema = z.record(
  z.string(),
  z.object({
    keyPath: keyPathSchema.nullable(),
    indexes: z.record(
      z.string(),
      z.object({ keyPath: keyPathSchema, unique: z.boolean() }),
    ),
  }),
);

/** The object stores and indexes one of the library's databases has. */
export class StoreSchema {
  version: number;
  private readonly stores: Map<string, ObjectStoreSchema>;

  private constructor(version: number, stores: Map<string, ObjectStoreSchema>) {
    this.version = version;
    this.stores = stores;
  }

  static load(device: DeviceDatabase, name: string): StoreSchema {
    const [row] = device.all(
      "SELECT version, stores FROM idb_database WHERE name = ?",
      name,
    );
    if (!row) return new StoreSchema(0, new Map());
    const stores = storesSchema.parse(JSON.parse(String(row["stores"])));
    return new StoreSchema(
      Number(row["version"]),
      new Map(
        Object.entries(stores).map(([store, { keyPath, indexes }]) => [
          store,
          { keyPath, indexes: new Map(Object.entries(indexes)) },
        ]),
      ),
    );
  }

  save(device: DeviceDatabase, name: string): void {
    const stores = Object.fromEntries(
      [...this.stores].map(([store, { keyPath, indexes }]) => [
        store,
        { keyPath, indexes: Object.fromEntries(indexes) },
      ]),
    );
    device.run(
      "INSERT OR REPLACE INTO idb_database VALUES (?, ?, ?)",
      name,
      this.version,
      JSON.stringify(stores),
    );
  }

  names(): string[] {
    return [...this.stores.keys()].sort();
  }

  has(store: string): boolean {
    return this.stores.has(store);
  }

  require(store: string): ObjectStoreSchema {
    const schema = this.stores.get(store);
    if (!schema) throw new DOMException(store, "NotFoundError");
    return schema;
  }

  add(store: string, keyPath: KeyPath | null): void {
    if (this.has(store)) throw new DOMException(store, "ConstraintError");
    this.stores.set(store, { keyPath, indexes: new Map() });
  }

  remove(store: string): void {
    this.stores.delete(store);
  }
}
