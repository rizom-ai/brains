import {
  writeStored,
  type WriteStoredResult,
} from "@brains/utils/write-stored";

interface Rows<T> {
  get(key: string): Promise<T | null>;
  setIfNotExists(key: string, value: T): Promise<boolean>;
  compareAndSet(key: string, expected: T, value: T): Promise<boolean>;
}

/** One value the brain keeps, which another process may write as well. */
export interface StoredValue<T> {
  get(): Promise<T | null>;
  /** Write `value` only while the store still holds `expected`. */
  swap(expected: T | null, value: T): Promise<boolean>;
}

export function storedValue<T>(rows: Rows<T>, key: string): StoredValue<T> {
  return {
    get: () => rows.get(key),
    swap: (expected, value) =>
      expected === null
        ? rows.setIfNotExists(key, value)
        : rows.compareAndSet(key, expected, value),
  };
}

/** `writeStored` for one value: `change` is made on the current one. */
export function changeStored<T>(
  { get, swap }: StoredValue<T>,
  change: (current: T) => T | undefined,
): Promise<WriteStoredResult<T>> {
  return writeStored(
    { get, compareAndSet: (_, expected, value) => swap(expected, value) },
    "",
    change,
  );
}
