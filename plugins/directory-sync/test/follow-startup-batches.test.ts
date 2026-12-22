import { describe, expect, it } from "bun:test";
import { deferred } from "@brains/utils/deferred";
import { followBatches, type StartupBatchWatch } from "../src/lib/initial-sync";

type Status = Awaited<ReturnType<StartupBatchWatch["getBatchStatus"]>>;
type BatchEvent = Parameters<
  Parameters<StartupBatchWatch["onBatchEvent"]>[0]
>[0];

const status = (
  value: "pending" | "processing" | "completed" | "failed",
  errors: string[] = [],
): Status => ({
  batchId: "b1",
  totalOperations: 1,
  completedOperations: value === "completed" ? 1 : 0,
  failedOperations: value === "failed" ? 1 : 0,
  errors,
  status: value,
});

/**
 * The shared queue as each ask finds it, in turn (the last answer stays), and
 * the batch events the worker paired with this process tells of: none,
 * unless a test sends one.
 */
function watch(answers: Status[]): {
  watch: StartupBatchWatch;
  asked: () => number;
  send: (event: BatchEvent) => void;
} {
  let asks = 0;
  const listeners = new Set<(event: BatchEvent) => void>();
  return {
    watch: {
      onBatchEvent: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getBatchStatus: async (): Promise<Status> => {
        const answer = answers[Math.min(asks, answers.length - 1)] ?? null;
        asks += 1;
        return answer;
      },
    },
    asked: () => asks,
    send: (event): void => {
      for (const listener of listeners) listener(event);
    },
  };
}

// In a rolling deploy the previous container's worker shares the job queue:
// it may run the import this process queued, and its batch events reach only
// its own web process.
describe("following the startup import", () => {
  it("settles on a batch another process's worker completed, of which no event reaches this one", async () => {
    const queue = watch([status("processing"), status("completed")]);

    expect(await followBatches(queue.watch, ["b1"], 5)).toEqual({
      success: true,
    });
  });

  it("fails with the errors of a batch another process's worker failed", async () => {
    const queue = watch([
      status("processing"),
      status("failed", ["note/tea.md: unreadable"]),
    ]);

    expect(await followBatches(queue.watch, ["b1"], 5)).toEqual({
      success: false,
      error: "note/tea.md: unreadable",
    });
  });

  it("stops asking the queue once every batch has settled", async () => {
    const queue = watch([status("processing"), status("completed")]);
    await followBatches(queue.watch, ["b1"], 5);
    const asked = queue.asked();

    await Bun.sleep(30);

    expect(queue.asked()).toBe(asked);
  });

  it("stops polling an unfinished batch without reporting an outcome", async () => {
    const queue = watch([status("processing"), status("completed")]);
    const controller = new AbortController();
    const outcome = followBatches(queue.watch, ["b1"], 10, controller.signal);
    await Bun.sleep(0);
    controller.abort();
    queue.send({ id: "b1", status: "completed" });
    expect(await outcome).toBeUndefined();
    await Bun.sleep(30);
    expect(queue.asked()).toBe(1);
  });

  it("joins a status read already in progress but ignores its late result", async () => {
    const queue = watch([]);
    const read = deferred();
    queue.watch.getBatchStatus = async (): Promise<Status> => {
      await read.promise;
      return status("completed");
    };
    const controller = new AbortController();
    const outcome = followBatches(
      queue.watch,
      ["b1"],
      60_000,
      controller.signal,
    );
    let stopped = false;
    void outcome.then(() => {
      stopped = true;
    });
    controller.abort();
    await Promise.resolve();
    expect(stopped).toBe(false);
    read.resolve();
    expect(await outcome).toBeUndefined();
  });

  it("settles at once on the event of its own process's worker", async () => {
    const queue = watch([status("processing")]);
    const outcome = followBatches(queue.watch, ["b1"], 60_000);

    queue.send({ id: "b1", status: "completed" });

    expect(await outcome).toEqual({ success: true });
  });
});
