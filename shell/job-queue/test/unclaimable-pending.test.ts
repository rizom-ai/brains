import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { JobQueueService } from "../src/job-queue-service";
import type { JobHandler, JobOptions, JobQueueDbConfig } from "../src/types";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const OLD = "0.2.0-alpha.612";
const NEW = "0.2.0-alpha.613";

const payloadSchema = z.object({ name: z.string() });
const handler: JobHandler<string, { name: string }> = {
  validateAndParse: (data) => {
    const parsed = payloadSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  },
  process: async () => undefined,
};

/**
 * Pending jobs the running brain never claims: a newer version queued them
 * (deploy, then roll back), or their plugin left brain.yaml.
 */
describe("pending jobs this brain cannot claim", () => {
  let config: JobQueueDbConfig;
  let cleanup: () => Promise<void>;
  const services: JobQueueService[] = [];

  function brain(version: string, types: string[]): JobQueueService {
    const service = JobQueueService.createFresh(
      { ...config, brainVersion: version },
      createSilentLogger(),
    );
    types.forEach((type) => service.registerHandler(type, handler));
    services.push(service);
    return service;
  }

  function enqueue(
    service: JobQueueService,
    type: string,
    options: Partial<JobOptions> = {},
  ): Promise<string> {
    return service.enqueue({
      type,
      data: { name: "work" },
      options: {
        source: "test",
        metadata: { operationType: "data_processing" },
        ...options,
      },
    });
  }

  beforeEach(async () => {
    const database = await createTestJobQueueDatabase();
    config = database.config;
    cleanup = database.cleanup;
  });

  afterEach(async () => {
    services.splice(0).forEach((service) => service.close());
    await cleanup();
  });

  for (const deduplication of ["skip", "coalesce"] as const) {
    it(`does not ${deduplication} a request into a job a newer version queued`, async () => {
      const keyed = { deduplication, deduplicationKey: "site-rebuild" };
      const rolledBack = brain(NEW, ["test:job"]);
      const stuck = await enqueue(rolledBack, "test:job", keyed);
      const current = brain(OLD, ["test:job"]);

      const asked = await enqueue(current, "test:job", keyed);

      expect(asked).not.toBe(stuck);
      // Its own pending job, not the newer one, takes the next request.
      expect(await enqueue(current, "test:job", keyed)).toBe(asked);
      expect((await current.dequeue())?.id).toBe(asked);
      expect(await current.dequeue()).toBeNull();
      expect(await current.getStatus(stuck)).toMatchObject({
        status: "pending",
      });
    });
  }

  it("still joins a job its own or an older version queued", async () => {
    const keyed: Partial<JobOptions> = {
      deduplication: "skip",
      deduplicationKey: "site-rebuild",
    };
    const older = brain(OLD, ["test:job"]);
    const first = await enqueue(older, "test:job", keyed);
    const current = brain(NEW, ["test:job"]);

    expect(await enqueue(current, "test:job", keyed)).toBe(first);
    expect(await enqueue(current, "test:job", keyed)).toBe(first);
  });

  it("refuses a request for a type no plugin declares instead of joining its leftover job", async () => {
    const keyed: Partial<JobOptions> = {
      deduplication: "skip",
      deduplicationKey: "check",
    };
    const withPlugin = brain(OLD, ["test:job", "removed:job"]);
    await enqueue(withPlugin, "removed:job", keyed);
    const withoutPlugin = brain(OLD, ["test:job"]);

    await expect(enqueue(withoutPlugin, "removed:job", keyed)).rejects.toThrow(
      "No job type declared: removed:job",
    );
  });

  it("reports jobs it cannot claim apart from the pending work it can run", async () => {
    const rolledBack = brain(NEW, ["test:job", "removed:job"]);
    await enqueue(rolledBack, "test:job");
    const withPlugin = brain(OLD, ["test:job", "removed:job"]);
    await enqueue(withPlugin, "removed:job");
    const current = brain(OLD, ["test:job"]);

    expect(await current.getDiagnostics()).toMatchObject({
      totals: { pending: 2 },
      unclaimablePending: 2,
    });
    expect(await current.dequeue()).toBeNull();
    // Nothing here is work this brain can settle.
    await current.waitForIdle({ quietMs: 0, timeoutMs: 500 });

    const own = await enqueue(current, "test:job");
    expect(await current.getDiagnostics()).toMatchObject({
      totals: { pending: 3 },
      unclaimablePending: 2,
    });
    expect((await current.dequeue())?.id).toBe(own);
  });

  it("counts every pending job as claimable for the version that queued it", async () => {
    const current = brain(NEW, ["test:job"]);
    await enqueue(brain(OLD, ["test:job"]), "test:job");
    await enqueue(current, "test:job");

    expect(await current.getDiagnostics()).toMatchObject({
      totals: { pending: 2 },
      unclaimablePending: 0,
    });
  });

  it("counts a validation-only process's declared types as claimable", async () => {
    const web = JobQueueService.createFresh(
      { ...config, brainVersion: OLD },
      createSilentLogger(),
      { handlerRegistrationMode: "validation-only" },
    );
    services.push(web);
    web.registerHandler("test:job", handler);
    await enqueue(web, "test:job");

    expect(await web.getDiagnostics()).toMatchObject({
      totals: { pending: 1 },
      unclaimablePending: 0,
    });
  });
});
