import { describe, expect, it, mock } from "bun:test";
import {
  PERIODIC_COLLECTION_INTERVAL_MS,
  startPeriodicCollection,
} from "../src/lib/periodic-collection";

describe("an app role's periodic collection", () => {
  it("collects garbage in full on an interval until it is stopped", () => {
    let tick = (): void => {};
    const collect = mock((_full: boolean): void => {});
    // A real timer that never fires on its own, so the test drives the ticks.
    const timer = setInterval(() => {}, 1_000_000);
    const cleared: unknown[] = [];

    const stop = startPeriodicCollection(collect, {
      setInterval: (callback, intervalMs) => {
        tick = callback;
        expect(intervalMs).toBe(PERIODIC_COLLECTION_INTERVAL_MS);
        return timer;
      },
      clearInterval: (handle) => {
        cleared.push(handle);
        clearInterval(handle);
      },
    });

    expect(collect).not.toHaveBeenCalled();
    tick();
    tick();
    // In full: a lazy collection leaves an import burst's garbage resident.
    expect(collect.mock.calls).toEqual([[true], [true]]);
    // It never keeps a process alive that would otherwise exit.
    expect(timer.hasRef()).toBe(false);

    stop();
    expect(cleared).toEqual([timer]);
  });

  it("collects every thirty seconds", () => {
    expect(PERIODIC_COLLECTION_INTERVAL_MS).toBe(30_000);
  });
});
