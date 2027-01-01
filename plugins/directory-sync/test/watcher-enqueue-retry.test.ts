import { describe, expect, it, mock } from "bun:test";
import { createMockServicePluginContext } from "@brains/plugins/test";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { RetryScope } from "@brains/utils/retry-backoff";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import { setupFileWatcher } from "../src/lib/auto-sync";
import type { JobRequest } from "../src/types";

type JobQueueCallback = (job: JobRequest) => Promise<string | undefined>;

/** The watcher's queue callback, as setupFileWatcher hands it over. */
function captureCallback(
  context: ReturnType<typeof createMockServicePluginContext>,
  retries: RetryScope,
  status?: Parameters<typeof setupFileWatcher>[3],
): JobQueueCallback {
  const captured: { callback?: JobQueueCallback } = {};
  setupFileWatcher(
    context,
    {
      setJobQueueCallback: (callback): void => {
        captured.callback = callback;
      },
    },
    "/tmp/brain-data",
    status,
    retries,
  );
  if (!captured.callback) throw new Error("No job queue callback set");
  return captured.callback;
}

const fileChange: JobRequest = {
  type: "directory-import",
  data: { paths: ["/tmp/brain-data/note/a.md"] },
};

describe("watched file changes when recording status fails", () => {
  it("still queues the change when it cannot start a status run", async () => {
    const context = createMockServicePluginContext();
    context.jobs.enqueueBatch.mockResolvedValue("batch");
    const retries = new RetryScope({ logger: createSilentLogger() });
    const attachBatch = mock(async () => {});
    const callback = captureCallback(context, retries, {
      startRun: async () => {
        throw new Error("Status unavailable");
      },
      attachBatch,
      failRun: async () => {},
    });

    try {
      expect(await callback(fileChange)).toBe("batch");
      expect(context.jobs.enqueueBatch).toHaveBeenCalledTimes(1);
      expect(attachBatch).not.toHaveBeenCalled();
    } finally {
      await retries.dispose();
    }
  });

  it("retries attaching the admitted batch without enqueueing it again", async () => {
    const context = createMockServicePluginContext();
    context.jobs.enqueueBatch.mockResolvedValue("batch");
    const retries = new RetryScope({
      firstDelayMs: 10,
      logger: createSilentLogger(),
    });
    const attachBatch = mock(async (_runId: string, _batchId: string) => {});
    attachBatch.mockRejectedValueOnce(new Error("Status unavailable"));
    const callback = captureCallback(context, retries, {
      startRun: async () => "run",
      attachBatch,
      failRun: async () => {},
    });

    try {
      const batchId = await callback(fileChange);
      await waitUntil(
        () => attachBatch.mock.calls.length === 2,
        "batch attachment",
      );
      expect(attachBatch.mock.calls).toEqual([
        ["run", "batch"],
        ["run", "batch"],
      ]);
      expect(context.jobs.enqueueBatch).toHaveBeenCalledTimes(1);
      expect(batchId).toBe("batch");
    } finally {
      await retries.dispose();
    }
  });
});

describe("watched file changes the queue refuses", () => {
  // A watched change is seen once: dropped, the file is not imported until
  // it changes again or the brain restarts.
  it("queues a refused change once the queue admits it", async () => {
    const context = createMockServicePluginContext();
    const retries = new RetryScope({
      firstDelayMs: 10,
      logger: createSilentLogger(),
    });
    context.jobs.enqueueBatch.mockImplementationOnce(async () => {
      throw new Error("Failed to acquire atomic enqueue transaction");
    });
    const callback = captureCallback(context, retries);

    expect(await callback(fileChange)).toBeUndefined();
    await waitUntil(
      () => context.jobs.enqueueBatch.mock.calls.length === 2,
      "the refused change to be queued",
    );
    await retries.dispose();

    expect(context.jobs.enqueueBatch.mock.calls[1]?.[0]).toEqual([
      {
        type: "directory-import",
        data: { paths: ["/tmp/brain-data/note/a.md"] },
      },
    ]);
  });

  it("stops retrying a refused change when its generation stops", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const context = createMockServicePluginContext();
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const retries = new RetryScope({
          clock,
          firstDelayMs: 10,
          logger: createSilentLogger(),
        });
        context.jobs.enqueueBatch.mockRejectedValue(
          new Error("Failed to acquire atomic enqueue transaction"),
        );
        const callback = captureCallback(context, retries);
        yield* Effect.promise(() => callback(fileChange));
        yield* clock.adjust(10);
        yield* Effect.promise(() => retries.dispose());
        yield* clock.adjust(100);
        expect(context.jobs.enqueueBatch).toHaveBeenCalledTimes(2);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});
