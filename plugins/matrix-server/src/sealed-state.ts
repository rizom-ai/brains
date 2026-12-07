import type { Sealer } from "@brains/plugins";
import type { ZodType } from "@brains/utils/zod";

interface KeyedStore<T> {
  get(key: string): Promise<T | null>;
  set(key: string, value: T): Promise<void>;
}

/**
 * A store that keeps the named string fields sealed by the shell. A value
 * stored before encryption reads as it is and is sealed the next time it is
 * saved, which the brain does on every start.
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
      return value === null
        ? null
        : mapFields(value, (field) => sealer.open(field));
    },
    set: (key, value): Promise<void> =>
      store.set(
        key,
        mapFields(value, (field) => sealer.seal(field)),
      ),
  };
}
