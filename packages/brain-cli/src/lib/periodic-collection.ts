/**
 * How often an app role collects its garbage in full. A full collection of a
 * brain's heap takes ~30 ms; JSC otherwise lets an import burst's garbage grow
 * the heap by ~300 MB before collecting, and the pages it took stay resident.
 */
export const PERIODIC_COLLECTION_INTERVAL_MS = 30_000;

type IntervalTimer = ReturnType<typeof setInterval>;

export interface PeriodicCollectionClock {
  setInterval(callback: () => void, intervalMs: number): IntervalTimer;
  clearInterval(handle: IntervalTimer): void;
}

const defaultClock: PeriodicCollectionClock = {
  setInterval: (callback, intervalMs) => setInterval(callback, intervalMs),
  clearInterval: (handle) => clearInterval(handle),
};

/**
 * Collect garbage in full on an interval, so a web or worker role's memory
 * returns to what it holds rather than to what its last burst allocated. The
 * timer never keeps the process alive. Returns what stops it.
 */
export function startPeriodicCollection(
  collect: (full: boolean) => void = (full) => Bun.gc(full),
  clock: PeriodicCollectionClock = defaultClock,
): () => void {
  const timer = clock.setInterval(
    () => collect(true),
    PERIODIC_COLLECTION_INTERVAL_MS,
  );
  timer.unref();
  return (): void => clock.clearInterval(timer);
}
