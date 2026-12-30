import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { JobQueueService } from "../src/job-queue-service";
import type { JobHandler, JobInfo } from "../src/types";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const payloadSchema = z.object({ name: z.string() });
const handler: JobHandler<string, { name: string }> = {
  validateAndParse: (data) => payloadSchema.safeParse(data).data ?? null,
  process: async () => undefined,
};

/**
 * Work that must not be done twice under one key: a job run again after a
 * restart asks for its follow-up again, by which time the first may be
 * waiting, running or done.
 */
describe("a job queued once under its key", () => {
  let queue: JobQueueService;
  let cleanup: () => Promise<void>;

  beforeEach(async () => {
    const database = await createTestJobQueueDatabase();
    queue = JobQueueService.createFresh(database.config, createSilentLogger());
    queue.registerHandler("test:job", handler);
    cleanup = async (): Promise<void> => {
      queue.close();
      await database.cleanup();
    };
  });

  afterEach(async () => {
    await cleanup();
  });

  function ask(deduplicationKey?: string): Promise<string> {
    return queue.enqueue({
      type: "test:job",
      data: { name: "work" },
      options: {
        source: "test",
        metadata: { operationType: "data_processing" },
        maxRetries: 0,
        deduplication: "once",
        ...(deduplicationKey !== undefined && { deduplicationKey }),
      },
    });
  }

  async function claim(): Promise<JobInfo> {
    const job = await queue.dequeue();
    if (!job) throw new Error("Nothing is queued");
    return job;
  }

  it("is the one job for its key while it waits, runs and is done", async () => {
    const first = await ask("cover");
    expect(await ask("cover")).toBe(first);

    const job = await claim();
    expect(await ask("cover")).toBe(first);

    await queue.complete(job.id, undefined, job.attemptId ?? undefined);
    expect(await ask("cover")).toBe(first);
    expect(await queue.dequeue()).toBeNull();
  });

  it("is not queued again after it failed for good", async () => {
    const first = await ask("cover");
    const job = await claim();
    await queue.fail(job.id, new Error("Refused"), job.attemptId ?? undefined);

    expect(await ask("cover")).toBe(first);
    expect(await queue.getStatus(first)).toMatchObject({ status: "failed" });
  });

  it("leaves another key's job its own", async () => {
    expect(await ask("cover")).not.toBe(await ask("graphic"));
  });

  it("needs a key", async () => {
    expect(
      await ask().then(
        () => "queued",
        (error: unknown) => (error instanceof Error ? error.message : ""),
      ),
    ).toBe("A job queued once needs a deduplication key");
  });
});
