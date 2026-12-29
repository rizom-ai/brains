import { describe, expect, it } from "bun:test";
import { DirectorySyncRuntime } from "../src/lib/directory-sync-runtime";

describe("DirectorySyncRuntime", () => {
  it("releases an acquired resource exactly once", async () => {
    const runtime = new DirectorySyncRuntime();
    const releases: string[] = [];

    const resource = await runtime.acquire(
      () => Promise.resolve("watcher"),
      (value) => {
        releases.push(value);
        return Promise.resolve();
      },
    );

    expect(resource).toBe("watcher");
    await runtime.close();
    await runtime.close();
    expect(releases).toEqual(["watcher"]);
  });

  it("preserves acquisition and release error identity", async () => {
    const acquisitionRuntime = new DirectorySyncRuntime();
    const acquisitionError = new Error("watcher start failed");
    let receivedAcquisitionError: unknown;
    try {
      await acquisitionRuntime.acquire(
        () => Promise.reject(acquisitionError),
        () => Promise.resolve(),
      );
    } catch (error) {
      receivedAcquisitionError = error;
    }
    expect(receivedAcquisitionError).toBe(acquisitionError);
    await acquisitionRuntime.close();

    const releaseRuntime = new DirectorySyncRuntime();
    const releaseError = new Error("watcher stop failed");
    await releaseRuntime.acquire(
      () => Promise.resolve("watcher"),
      () => Promise.reject(releaseError),
    );
    let receivedReleaseError: unknown;
    try {
      await releaseRuntime.close();
    } catch (error) {
      receivedReleaseError = error;
    }
    expect(receivedReleaseError).toBe(releaseError);
  });

  it("ends a replaced schedule and finishes the run it already started", async () => {
    const runtime = new DirectorySyncRuntime();
    const finish = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    let runs = 0;
    let aborted = false;
    let finished = false;
    const stop = runtime.schedulePeriodic(5, async (signal) => {
      runs += 1;
      started.resolve();
      await finish.promise;
      aborted = signal.aborted;
      finished = true;
    });
    await started.promise;
    stop();
    finish.resolve();
    await Bun.sleep(50);
    expect({ runs, aborted, finished }).toEqual({
      runs: 1,
      aborted: false,
      finished: true,
    });
    await runtime.close();
  });

  it("rejects acquisition after closure", async () => {
    const runtime = new DirectorySyncRuntime();
    await runtime.close();

    let receivedError: unknown;
    try {
      await runtime.acquire(
        () => Promise.resolve("watcher"),
        () => Promise.resolve(),
      );
    } catch (error) {
      receivedError = error;
    }
    expect(receivedError).toBeInstanceOf(Error);
    if (!(receivedError instanceof Error)) {
      throw new Error("Expected runtime acquisition to fail");
    }
    expect(receivedError.message).toBe("Directory sync runtime is closed");
  });
});
