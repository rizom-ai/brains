/**
 * A change to a stored value that never passes over another writer's: the
 * write is conditional on the value it was made from, and when that has
 * changed the change is made again on the current one. `writeOnCurrent` does
 * the same for an entity.
 */
export interface StoredValues<T, TInput = T> {
  get(key: string): Promise<T | null>;
  /** Replace the value only while it still equals `expected`. */
  compareAndSet(key: string, expected: T, value: TInput): Promise<boolean>;
}

export type WriteStoredResult<T, TInput = T> =
  | { readonly outcome: "written"; readonly value: TInput }
  /** The change did not apply to the value now stored. */
  | { readonly outcome: "dropped"; readonly value: T }
  | { readonly outcome: "gone" };

const DEFAULT_ATTEMPTS = 5;

/**
 * `change` gives the new value, or undefined when it no longer applies. It
 * may run more than once, so it does nothing but work out the value.
 */
export async function writeStored<T, TInput = T>(
  store: StoredValues<T, TInput>,
  key: string,
  change: (current: T) => TInput | undefined,
  attempts: number = DEFAULT_ATTEMPTS,
): Promise<WriteStoredResult<T, TInput>> {
  const current = await store.get(key);
  if (current === null) return { outcome: "gone" };
  const value = change(current);
  if (value === undefined) return { outcome: "dropped", value: current };
  if (await store.compareAndSet(key, current, value)) {
    return { outcome: "written", value };
  }
  if (attempts <= 1) {
    throw new Error("The stored value kept changing while it was written");
  }
  return writeStored(store, key, change, attempts - 1);
}
