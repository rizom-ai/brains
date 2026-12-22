import type { Sealer } from "@brains/sdk/internal/service-runtime";
import type { ZodType } from "@brains/utils/zod";

interface KeyedStore<T> {
  get(key: string): Promise<T | null>;
  set(key: string, value: T): Promise<void>;
  setIfNotExists(key: string, value: T): Promise<boolean>;
}

/**
 * A store that keeps the named string fields sealed by the shell. A row
 * written before the brain encrypted its Matrix keys is read as it is once
 * and saved back sealed straight away, so it never stays in plain text; a
 * field sealed for another purpose or deployment still throws.
 */
export function sealedFields<T extends object>(
  store: KeyedStore<T>,
  sealer: Sealer,
  fields: readonly string[],
  schema: ZodType<T>,
): KeyedStore<T> {
  const mapFields = (value: T, map: (field: string) => string): T =>
    schema.parse(
      Object.fromEntries(
        Object.entries(value).map(([name, field]) => [
          name,
          fields.includes(name) && typeof field === "string"
            ? map(field)
            : field,
        ]),
      ),
    );
  return {
    get: async (key): Promise<T | null> => {
      const value = await store.get(key);
      if (value === null) return null;
      const earlier = Object.entries(value).some(
        ([name, field]) =>
          fields.includes(name) &&
          typeof field === "string" &&
          !sealer.isSealed(field),
      );
      if (!earlier) return mapFields(value, (field) => sealer.open(field));
      // Written before encryption: plain fields are taken as they are.
      const opened = mapFields(value, (field) =>
        sealer.isSealed(field) ? sealer.open(field) : field,
      );
      await store.set(
        key,
        mapFields(opened, (field) => sealer.seal(field)),
      );
      return opened;
    },
    set: (key, value): Promise<void> =>
      store.set(
        key,
        mapFields(value, (field) => sealer.seal(field)),
      ),
    setIfNotExists: (key, value): Promise<boolean> =>
      store.setIfNotExists(
        key,
        mapFields(value, (field) => sealer.seal(field)),
      ),
  };
}
