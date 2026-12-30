import type {
  IRuntimeStateStore,
  Sealer,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import type { z } from "@brains/utils/zod";

type Store = Pick<
  IRuntimeStateStore<string>,
  "get" | "compareAndSet" | "setIfNotExists"
> & {
  list?: (options: {
    keyPrefix: string;
    afterKey: string | undefined;
    limit: number;
  }) => Promise<readonly { key: string; value: string; updatedAt: Date }[]>;
};
export class RoomVault {
  private readonly store: Store;
  private readonly sealer: Pick<Sealer, "seal" | "open">;
  constructor(store: Store, sealer: Pick<Sealer, "seal" | "open">) {
    this.store = store;
    this.sealer = sealer;
  }
  key(
    kind: "assignment" | "preferences" | "plan" | "review-style",
    scope: string,
  ): string {
    return `${kind}:${sha256Hex(scope)}`;
  }
  async read<T>(
    key: string,
    schema: z.ZodType<T>,
  ): Promise<{ token: string | null; data: T | null }> {
    const token = await this.store.get(key);
    return {
      token,
      data: token
        ? schema.parse(JSON.parse(this.sealer.open(token, key)))
        : null,
    };
  }
  /** As read, where a record that no longer opens counts as none. */
  async readOpen<T>(
    key: string,
    schema: z.ZodType<T>,
  ): Promise<{ token: string | null; data: T | null }> {
    const token = await this.store.get(key);
    return {
      token,
      data: token ? this.opened({ key, value: token }, schema) : null,
    };
  }
  async replace(
    key: string,
    token: string | null,
    data: unknown,
  ): Promise<string | null> {
    const sealed =
      data === null ? "" : this.sealer.seal(JSON.stringify(data), key);
    const ok =
      token === null
        ? await this.store.setIfNotExists(key, sealed)
        : await this.store.compareAndSet(key, token, sealed);
    return ok ? sealed : null;
  }
  async keys(keyPrefix: "plan:" | "assignment:"): Promise<Set<string>> {
    const keys = new Set<string>();
    let afterKey: string | undefined;
    if (this.store.list)
      for (;;) {
        const rows = await this.store.list({
          keyPrefix,
          afterKey,
          limit: 100,
        });
        for (const row of rows) if (row.value) keys.add(row.key);
        if (rows.length < 100) break;
        afterKey = rows.at(-1)?.key;
      }
    return keys;
  }
  private opened<T>(
    { key, value }: { key: string; value: string },
    schema: z.ZodType<T>,
  ): T | null {
    try {
      return schema.parse(JSON.parse(this.sealer.open(value, key)));
    } catch {
      return null; // Sealed with another key, or by an earlier release.
    }
  }
  /** Empty each record that is past; one that no longer opens is told as null. */
  async clear<T>(
    keyPrefix: "assignment:",
    schema: z.ZodType<T>,
    isPast: (data: T | null, updatedAt: number) => boolean,
  ): Promise<void> {
    if (!this.store.list) return;
    let afterKey: string | undefined;
    for (;;) {
      const rows = await this.store.list({
        keyPrefix,
        afterKey,
        limit: 100,
      });
      for (const row of rows) {
        if (!row.value) continue;
        if (isPast(this.opened(row, schema), row.updatedAt.getTime()))
          await this.replace(row.key, row.value, null);
      }
      if (rows.length < 100) return;
      afterKey = rows.at(-1)?.key;
    }
  }
}
