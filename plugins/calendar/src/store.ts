/**
 * What the calendar keeps between runs that is no record: an address's
 * secret, a subscription, what another calendar held when last read. The
 * part of a service's runtime state it uses.
 */
export interface Kept<TValue> {
  get(key: string): Promise<TValue | null>;
  set(key: string, value: TValue): Promise<void>;
  /** Writes only when the key is absent; true when it wrote. */
  setIfNotExists(key: string, value: TValue): Promise<boolean>;
  /** Replaces the value only while it still reads as `expected`. */
  compareAndSet(key: string, expected: TValue, value: TValue): Promise<boolean>;
  delete(key: string): Promise<boolean>;
  list(options?: {
    readonly limit?: number | undefined;
  }): Promise<readonly { readonly key: string; readonly value: TValue }[]>;
  clear(): Promise<number>;
}
