import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { createId } from "@brains/utils/id";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import type { Client } from "@libsql/client";
import { BatchJobManager } from "../src/batch-job-manager";
import { createJobQueueDatabase } from "../src/db";
import { JobQueueRepository } from "../src/job-queue-repository";
import { JobQueueService } from "../src/job-queue-service";
import type { InsertJobQueue } from "../src/schema/job-queue";
import { JOB_STATUS } from "../src/schemas";
import type { JobHandler, JobQueueDbConfig } from "../src/types";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const COMPLETED_RETENTION = 7 * DAY;
const FAILED_RETENTION = 30 * DAY;

type Status = InsertJobQueue["status"];

describe("terminal job retention", () => {
  let config: JobQueueDbConfig;
  let cleanup: () => Promise<void>;
  let client: Client;
  let repository: JobQueueRepository;
  const services: JobQueueService[] = [];

  function open(chunkSize?: number): JobQueueRepository {
    const database = createJobQueueDatabase(config);
    client = database.client;
    return new JobQueueRepository(
      database.db,
      database.client,
      database.url,
      createSilentLogger(),
      chunkSize === undefined ? undefined : { cleanupChunkSize: chunkSize },
    );
  }

  /** A job that reached `status` `age` ago. */
  async function insert(
    status: Status,
    age: number,
    type = "test:job",
  ): Promise<string> {
    const id = createId();
    const at = Date.now() - age;
    const terminal =
      status === JOB_STATUS.COMPLETED || status === JOB_STATUS.FAILED;
    await repository.insert({
      id,
      type,
      data: JSON.stringify({ id }),
      status,
      metadata: { operationType: "data_processing", rootJobId: id },
      createdAt: at,
      scheduledFor: at,
      startedAt: status === JOB_STATUS.PENDING ? null : at,
      completedAt: terminal ? at : null,
      result: status === JOB_STATUS.COMPLETED ? { ok: true } : null,
      lastError: status === JOB_STATUS.FAILED ? "boom" : null,
    });
    return id;
  }

  async function remaining(ids: Record<string, string>): Promise<string[]> {
    const present = await Promise.all(
      Object.entries(ids).map(async ([name, id]) =>
        (await repository.getStatus(id)) ? name : null,
      ),
    );
    return present.filter((name): name is string => name !== null).sort();
  }

  function service(): JobQueueService {
    const created = JobQueueService.createFresh(config, createSilentLogger());
    services.push(created);
    return created;
  }

  beforeEach(async () => {
    const database = await createTestJobQueueDatabase();
    config = database.config;
    cleanup = database.cleanup;
    repository = open();
  });

  afterEach(async () => {
    services.splice(0).forEach((created) => created.close());
    client.close();
    await cleanup();
  });

  it("deletes terminal jobs past their retention and nothing else", async () => {
    const ids = {
      oldCompleted: await insert(JOB_STATUS.COMPLETED, COMPLETED_RETENTION + 1),
      recentCompleted: await insert(JOB_STATUS.COMPLETED, DAY),
      oldFailed: await insert(JOB_STATUS.FAILED, FAILED_RETENTION + 1),
      // Past the completed retention, inside the failed one.
      recentFailed: await insert(JOB_STATUS.FAILED, COMPLETED_RETENTION + DAY),
      oldPending: await insert(JOB_STATUS.PENDING, FAILED_RETENTION * 2),
      oldProcessing: await insert(JOB_STATUS.PROCESSING, FAILED_RETENTION * 2),
    };

    expect(
      await repository.cleanup(COMPLETED_RETENTION, FAILED_RETENTION),
    ).toBe(2);
    expect(await remaining(ids)).toEqual([
      "oldPending",
      "oldProcessing",
      "recentCompleted",
      "recentFailed",
    ]);
  });

  it("keeps the failed jobs of the types named as lasting state", async () => {
    const ids = {
      kept: await insert(JOB_STATUS.FAILED, FAILED_RETENTION * 2, "kept:job"),
      keptCompleted: await insert(
        JOB_STATUS.COMPLETED,
        FAILED_RETENTION * 2,
        "kept:job",
      ),
      other: await insert(JOB_STATUS.FAILED, FAILED_RETENTION * 2),
    };

    expect(
      await repository.cleanup(COMPLETED_RETENTION, FAILED_RETENTION, [
        "kept:job",
      ]),
    ).toBe(2);
    expect(await remaining(ids)).toEqual(["kept"]);
  });

  it("deletes a large backlog in bounded chunks", async () => {
    client.close();
    repository = open(2);
    const backlog = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        insert(JOB_STATUS.COMPLETED, COMPLETED_RETENTION + 1),
      ),
    );
    const write = spyOn(repository, "write");

    expect(
      await repository.cleanup(COMPLETED_RETENTION, FAILED_RETENTION),
    ).toBe(backlog.length);
    // Two full chunks, then the short one that ends the sweep.
    expect(write.mock.calls.map(([name]) => name)).toEqual([
      "cleanup",
      "cleanup",
      "cleanup",
    ]);
    expect(await remaining(Object.fromEntries(backlog.entries()))).toEqual([]);
  });

  it("keeps the failed jobs of a handler that reads them as state", async () => {
    const handler: JobHandler = {
      validateAndParse: (data) => data,
      process: async () => undefined,
    };
    const queue = service();
    queue.registerHandler("kept:job", { ...handler, retainFailures: true });
    queue.registerHandler("test:job", handler);
    const ids = {
      kept: await insert(JOB_STATUS.FAILED, FAILED_RETENTION * 2, "kept:job"),
      other: await insert(JOB_STATUS.FAILED, FAILED_RETENTION * 2),
    };

    expect(await queue.cleanup(COMPLETED_RETENTION, FAILED_RETENTION)).toBe(1);
    expect(await remaining(ids)).toEqual(["kept"]);
  });

  it("sweeps on the batch manager's schedule, from start until stop", async () => {
    const queue = service();
    const sweep = spyOn(queue, "cleanup");
    const ids = {
      oldCompleted: await insert(JOB_STATUS.COMPLETED, COMPLETED_RETENTION + 1),
      recentCompleted: await insert(JOB_STATUS.COMPLETED, DAY),
      oldFailed: await insert(JOB_STATUS.FAILED, FAILED_RETENTION + 1),
      recentFailed: await insert(JOB_STATUS.FAILED, COMPLETED_RETENTION + DAY),
      oldPending: await insert(JOB_STATUS.PENDING, FAILED_RETENTION * 2),
    };

    const program = Effect.gen(function* () {
      const clock = yield* TestClock.testClockWith(Effect.succeed);
      const manager = BatchJobManager.createFresh(queue, createSilentLogger(), {
        clock,
      });
      try {
        // Not registered before the service lifecycle starts it.
        yield* TestClock.adjust(2 * HOUR);
        yield* Effect.yieldNow;
        expect(sweep).not.toHaveBeenCalled();

        yield* Effect.promise(() => manager.start());
        yield* Effect.yieldNow;
        yield* TestClock.adjust(HOUR);
        yield* Effect.yieldNow;
        expect(sweep).toHaveBeenCalledTimes(1);
        expect(sweep).toHaveBeenCalledWith(
          COMPLETED_RETENTION,
          FAILED_RETENTION,
        );
        yield* Effect.promise(() =>
          waitUntil(
            async () => (await repository.getStatus(ids.oldFailed)) === null,
            "the sweep to delete expired jobs",
          ),
        );

        // stop() drains the sweep in flight and unregisters the schedule.
        yield* Effect.promise(() => manager.stop());
        yield* TestClock.adjust(5 * HOUR);
        yield* Effect.yieldNow;
        expect(sweep).toHaveBeenCalledTimes(1);
      } finally {
        yield* Effect.promise(() => manager.stop());
      }
    }).pipe(Effect.provide(TestClock.layer()));
    await Effect.runPromise(program);

    expect(await remaining(ids)).toEqual([
      "oldPending",
      "recentCompleted",
      "recentFailed",
    ]);
  });
});
