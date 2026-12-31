import { afterEach, beforeEach, expect, it } from "bun:test";
import {
  notePeerContent,
  peerContentRead,
  trackPeerContent,
} from "@brains/operation-context";
import {
  createMockProgressReporter,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { JobResult, StaysHereRefusal } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { JobQueueService } from "../src/job-queue-service";
import { JobQueueWorker } from "../src/job-queue-worker";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const jobSchema = z.object({
  reads: z.string().optional(),
  refused: z.enum(["thrown", "raised again", "returned"]).optional(),
  answers: z.string().optional(),
});
const refusal = StaysHereRefusal.of({ entityType: "note", id: "page" }, [
  "third.example",
]);

let cleanup: () => Promise<void>;
let service: JobQueueService;
let worker: JobQueueWorker;
/** What each job had read when it came to write. */
let written: string[][];

beforeEach(async () => {
  const db = await createTestJobQueueDatabase();
  cleanup = db.cleanup;
  service = JobQueueService.createFresh(db.config, createSilentLogger());
  written = [];
  service.registerHandler("test:write", {
    validateAndParse: (data) => jobSchema.parse(data),
    process: async (data): Promise<unknown> => {
      const { reads, refused, answers } = jobSchema.parse(data);
      if (answers) return { success: false, error: answers, refused: true };
      if (refused === "thrown") throw refusal;
      if (refused === "raised again")
        throw new Error("Write failed", { cause: refusal });
      if (refused === "returned") return JobResult.failure(refusal);
      if (reads) notePeerContent([reads]);
      written.push(peerContentRead());
      return undefined;
    },
  });
  worker = JobQueueWorker.createFresh(
    service,
    {
      start: (): void => undefined,
      stop: async (): Promise<void> => undefined,
      createProgressReporter: () => createMockProgressReporter(),
      emitJobCompletion: async (): Promise<void> => undefined,
      emitJobFailure: async (): Promise<void> => undefined,
      handleJobStatusChange: async (): Promise<void> => undefined,
    },
    createSilentLogger(),
    { concurrency: 1, pollInterval: 5 },
  );
});

afterEach(async () => {
  await worker.stop();
  service.close();
  await cleanup();
});

const enqueue = (data: z.output<typeof jobSchema>): Promise<string> =>
  service.enqueue({
    type: "test:write",
    data,
    options: {
      source: "test",
      metadata: { operationType: "data_processing" },
    },
  });

it("keeps what every job reads of other brains, for that job alone", async () => {
  await enqueue({ reads: "third.example" });
  await enqueue({});
  await trackPeerContent(
    () => enqueue({ reads: "third.example" }),
    ["fourth.example"],
  );

  await worker.start();
  await waitUntil(() => written.length === 3, "every job ran");

  expect(written.sort((a, b) => a.length - b.length)).toEqual([
    [],
    ["third.example"],
    ["fourth.example", "third.example"],
  ]);
});

it.each(["thrown", "raised again", "returned"] as const)(
  "says why a refused write was not made, and does not try it again (%s)",
  async (refused) => {
    const id = await enqueue({ refused });
    await worker.start();
    await waitUntil(
      async () => (await service.getStatus(id))?.status === "failed",
      "the job was answered",
    );

    expect(await service.getStatus(id)).toMatchObject({
      retryCount: 0,
      lastError: refusal.publicMessage,
      lastErrorPublic: {
        code: "invalid_input",
        message: refusal.publicMessage,
      },
    });
  },
);

it("does not try again what a job refuses for a reason of its own", async () => {
  const id = await enqueue({ answers: "Somebody was here first" });
  await worker.start();
  await waitUntil(
    async () => (await service.getStatus(id))?.status === "failed",
    "the job was answered",
  );

  expect(await service.getStatus(id)).toMatchObject({
    retryCount: 0,
    lastError: "Somebody was here first",
    lastErrorPublic: {
      code: "invalid_input",
      message: "Somebody was here first",
    },
  });
});
