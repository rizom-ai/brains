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
import { z } from "@brains/utils/zod";
import { JobQueueService } from "../src/job-queue-service";
import { JobQueueWorker } from "../src/job-queue-worker";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const jobSchema = z.object({ reads: z.string().optional() });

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
    process: async (data): Promise<void> => {
      const { reads } = jobSchema.parse(data);
      if (reads) notePeerContent([reads]);
      written.push(peerContentRead());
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
