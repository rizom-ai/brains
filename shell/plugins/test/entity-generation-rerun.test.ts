import { afterEach, describe, expect, it } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { imageGenerateJobContract } from "@brains/contracts";
import {
  JobQueueService,
  type JobHandler,
  type JobQueueEnqueueRequest,
} from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import {
  createMockProgressReporter,
  createSilentLogger,
  createTestDatabase,
  createTestDirectory,
  waitUntil,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createMockShell, type MockShell } from "../src/test/mock-shell";
import { queuedByPackage } from "../src/test/package-job-data";
import { refuseEnqueues } from "../src/test/refuse-enqueues";
import {
  createTemplate,
  defineEntity,
  defineEntityPackage,
  entityRuntime,
  instantiatePluginPackageDefinition,
} from "../src";
import { afterGeneration } from "../src/entity/generation-outcome";
import { isDeclaredEntityType } from "../src/test/declared-entity-type";

/**
 * A generation job that dies after its entity commits and before the queue
 * marks it done is reclaimed and run again under the same job id. The rerun
 * finds its own committed entity and finishes from it: one entity, one
 * follow-up, and nothing generated or queued a second time.
 */

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

const generationTemplate = createTemplate({
  name: "generation",
  description: "Writes a dispatch",
  schema: z.object({ title: z.string() }),
  requiredPermission: "public",
  dataSourceId: "shell:ai-content",
  basePrompt: "Write a dispatch.",
});

interface Counters {
  generated: number;
  followedUp: string[];
  /** How the first follow-up ends: the process dies inside it, or it throws. */
  followUp: "die" | "throw" | "run";
  /** Whether an attempt died inside its follow-up. */
  died: boolean;
  /** The shelf entry the dispatch is linked into, when the test asks for one. */
  linkInto?: string;
  /** What happens elsewhere while the dispatch is being written. */
  whileGenerating?: () => Promise<void>;
}

function counters(followUp: Counters["followUp"]): Counters {
  return { generated: 0, followedUp: [], followUp, died: false };
}

const shelf = defineEntity({
  type: "shelf",
  purpose: "Lists the dispatches it holds.",
  metadata: z.object({ title: z.string(), holds: z.array(z.string()) }),
});

function dispatch(counters: Counters): Parameters<typeof defineEntity>[0] {
  return {
    type: "dispatch",
    purpose: "A dispatch queued for publishing.",
    metadata: z.object({ title: z.string(), status: z.string() }),
    templates: { generation: generationTemplate },
    generation: afterGeneration(
      {
        input: z.object({}),
        generate: async (context) => {
          counters.generated += 1;
          await counters.whileGenerating?.();
          return entityRuntime(context).deduplicated({
            success: true,
            id: "taken",
            body: `Generated ${counters.generated}`,
            metadata: { title: "Taken", status: "queued" },
            resultExtras: { title: "Taken" },
            ...(counters.linkInto !== undefined && {
              linkInto: {
                entityType: "shelf",
                entityId: counters.linkInto,
                list: "holds",
              },
            }),
          });
        },
      },
      async ({ outcome }) => {
        if (!("written" in outcome)) return;
        if (counters.followUp === "die") {
          counters.died = true;
          await new Promise<never>(() => {});
        }
        if (counters.followUp === "throw") {
          throw new Error("The follow-up's queue refused it");
        }
        counters.followedUp.push(outcome.written.entityId);
      },
    ),
  };
}

async function install(counters: Counters): Promise<{
  handler: JobHandler;
  service: EntityService;
  enqueued: JobQueueEnqueueRequest[];
  shell: MockShell;
}> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const plugins = instantiatePluginPackageDefinition(
    defineEntityPackage({
      id: "dispatches",
      entities: [defineEntity(dispatch(counters)), shelf],
    }),
    {},
    { name: "@fixture/dispatches", version: "0.1.0" },
  );
  for (const plugin of plugins) {
    if (isDeclaredEntityType(plugin)) {
      registry.registerEntityType(
        plugin.entityType,
        plugin.schema,
        plugin.adapter,
      );
    }
  }
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: {
      identity: { model: "test:mock", dimensions: 1536, promptRevision: 0 },
      embedQuery: async () => {
        throw new Error("Unexpected embedding");
      },
      embedDocuments: async () => {
        throw new Error("Unexpected embedding");
      },
    },
  });
  await service.initialize();
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
  const shell = createMockShell({ logger, entityService: service });
  for (const plugin of plugins) await plugin.register(shell);
  // The id the generation asks for is taken, so it deduplicates.
  await service.createEntity({
    entity: {
      id: "taken",
      entityType: "dispatch",
      content: "Already here",
      metadata: { title: "Taken", status: "draft" },
    },
  });
  const queue = shell.getJobQueueService();
  const enqueued: JobQueueEnqueueRequest[] = [];
  const enqueue = queue.enqueue.bind(queue);
  queue.enqueue = async (request): Promise<string> => {
    enqueued.push(request);
    return enqueue(request);
  };
  const handler = queue.getHandler("dispatch:generation");
  if (!handler) throw new Error("No dispatch generation");
  return { handler, service, enqueued, shell };
}

function run(
  handler: JobHandler,
  jobId: string,
  entityId?: string,
): Promise<unknown> {
  return handler.process(
    handler.validateAndParse(
      queuedByPackage(
        "@fixture/dispatches:dispatch",
        { coverImage: true },
        { entityId },
      ),
    ),
    jobId,
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

async function generatedDispatches(service: EntityService): Promise<string[]> {
  const stored = await service.listEntities({
    entityType: "dispatch",
    options: { filter: { visibilityScope: "restricted" } },
  });
  return stored
    .map((entity) => entity.id)
    .filter((id) => id !== "taken")
    .sort();
}

function coverImages(enqueued: JobQueueEnqueueRequest[]): unknown[] {
  return enqueued
    .filter((request) => request.type === "image:image-generate")
    .map((request) => ({
      target: Reflect.get(Object(request.data), "targetEntityId"),
      deduplication: request.options?.deduplication,
      deduplicationKey: request.options?.deduplicationKey,
    }));
}

async function queuedDispatches(service: EntityService): Promise<string[]> {
  const queued = await service.listEntities({
    entityType: "dispatch",
    options: {
      filter: { visibilityScope: "restricted", metadata: { status: "queued" } },
    },
  });
  return queued.map((entity) => entity.id).sort();
}

/** The first attempt commits, then dies inside its first follow-up. */
async function killedAfterCommit(
  handler: JobHandler,
  counters: Counters,
  jobId: string,
): Promise<void> {
  void run(handler, jobId);
  await waitUntil(() => counters.died, "the first attempt to die");
  counters.followUp = "run";
}

const deduplicatedCover = (jobId: string): unknown => ({
  target: "taken-2",
  deduplication: "once",
  deduplicationKey: `${jobId}:cover-image`,
});

describe("a deduplicated generation run again under its job id", () => {
  it("finishes a run killed after its commit from the committed entity", async () => {
    const state = counters("die");
    const { handler, service, enqueued } = await install(state);

    await killedAfterCommit(handler, state, "job-killed");
    expect(await generatedDispatches(service)).toEqual(["taken-2"]);
    const result = await run(handler, "job-killed");

    expect(result).toMatchObject({ success: true, entityId: "taken-2" });
    expect(await generatedDispatches(service)).toEqual(["taken-2"]);
    expect(await queuedDispatches(service)).toEqual(["taken-2"]);
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual(["taken-2"]);
    expect(coverImages(enqueued)).toEqual([deduplicatedCover("job-killed")]);
  });

  it("finishes a run whose follow-up failed, when the queue retries it", async () => {
    const state = counters("throw");
    const { handler, service, enqueued } = await install(state);

    const failed = await run(handler, "job-retried");
    expect(failed).toMatchObject({ success: false });
    state.followUp = "run";
    const result = await run(handler, "job-retried");

    expect(result).toMatchObject({ success: true, entityId: "taken-2" });
    expect(await generatedDispatches(service)).toEqual(["taken-2"]);
    expect(await queuedDispatches(service)).toEqual(["taken-2"]);
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual(["taken-2"]);
    expect(coverImages(enqueued)).toEqual([deduplicatedCover("job-retried")]);
  });

  it("queues a cover the queue refused when the queue runs the job again", async () => {
    const state = counters("run");
    const { handler, service, enqueued, shell } = await install(state);
    refuseEnqueues(shell.getJobQueueService(), 1);

    const refused = await run(handler, "job-refused");

    // Not done while its cover is nowhere: the queue tries the job again.
    expect(refused).toMatchObject({ success: false, entityId: "taken-2" });
    expect(coverImages(enqueued)).toEqual([]);

    const result = await run(handler, "job-refused");

    expect(result).toMatchObject({ success: true, entityId: "taken-2" });
    expect(await generatedDispatches(service)).toEqual(["taken-2"]);
    expect(state.generated).toBe(1);
    expect(coverImages(enqueued)).toEqual([deduplicatedCover("job-refused")]);
  });

  it("queues one cover, though the first was drawn before the job ran again", async () => {
    const { handler, shell } = await install(counters("run"));
    const logger = createSilentLogger();
    const database = await createTestDatabase({
      prefix: "brain-generation-jobs-",
      filename: "jobs.db",
      migrate: (url) => migrateJobQueue({ url }, logger),
    });
    const jobs = JobQueueService.createFresh({ url: database.url }, logger);
    try {
      jobs.registerHandler(imageGenerateJobContract.type, {
        validateAndParse: (data): unknown => data,
        process: async (): Promise<void> => undefined,
      });
      // The process dies once the cover is queued, before the job says so.
      let died = false;
      const queue = shell.getJobQueueService();
      queue.enqueue = async (request): Promise<string> => {
        await jobs.enqueue(request);
        died = true;
        return new Promise<never>(() => {});
      };
      void run(handler, "job-killed");
      await waitUntil(() => died, "the first attempt to die");
      const cover = await jobs.dequeue();
      if (!cover) throw new Error("No cover queued");
      await jobs.complete(cover.id, undefined, cover.attemptId ?? undefined);
      queue.enqueue = (request): Promise<string> => jobs.enqueue(request);

      const result = await run(handler, "job-killed");

      expect(result).toMatchObject({ success: true, entityId: "taken-2" });
      expect(await jobs.dequeue()).toBeNull();
    } finally {
      jobs.close();
      await database.cleanup();
    }
  });

  it("repeats nothing when a finished run is run again", async () => {
    const state = counters("run");
    const { handler, service, enqueued } = await install(state);

    const first = await run(handler, "job-finished");
    const second = await run(handler, "job-finished");

    expect(first).toMatchObject({ success: true, entityId: "taken-2" });
    expect(second).toEqual(first);
    expect(await generatedDispatches(service)).toEqual(["taken-2"]);
    expect(await queuedDispatches(service)).toEqual(["taken-2"]);
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual(["taken-2"]);
    expect(coverImages(enqueued)).toEqual([deduplicatedCover("job-finished")]);
  });

  it("still writes a second entity for a second job", async () => {
    const state = counters("run");
    const { handler, service } = await install(state);

    await run(handler, "job-one");
    await run(handler, "job-two");

    expect(await generatedDispatches(service)).toEqual(["taken-2", "taken-3"]);
    expect(state.followedUp).toEqual(["taken-2", "taken-3"]);
  });

  it("finishes without follow-ups when the committed entity was deleted", async () => {
    const state = counters("die");
    const { handler, service, enqueued } = await install(state);

    await killedAfterCommit(handler, state, "job-deleted");
    await service.deleteEntity({ entityType: "dispatch", id: "taken-2" });
    const result = await run(handler, "job-deleted");

    expect(result).toMatchObject({ success: true, entityId: "taken-2" });
    expect(await generatedDispatches(service)).toEqual([]);
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual([]);
    expect(coverImages(enqueued)).toEqual([]);
  });

  it("links what it wrote when the rerun finishes it", async () => {
    const state = { ...counters("die"), linkInto: "front" };
    const { handler, service } = await install(state);
    await service.createEntity({
      entity: {
        id: "front",
        entityType: "shelf",
        content: "",
        metadata: { title: "Front", holds: [] },
      },
    });
    const linked = async (): Promise<unknown> =>
      (
        await service.getEntity({
          entityType: "shelf",
          id: "front",
          visibilityScope: "restricted",
        })
      )?.metadata["holds"];

    await killedAfterCommit(handler, state, "job-linked");
    // Taken out again, as a kill before the link was written leaves it.
    expect(await linked()).toEqual(["taken-2"]);
    const front = await service.getEntity({
      entityType: "shelf",
      id: "front",
      visibilityScope: "restricted",
    });
    if (!front) throw new Error("No shelf");
    await service.updateEntity({
      entity: { ...front, metadata: { title: "Front", holds: [] } },
    });
    await run(handler, "job-linked");

    expect(state.generated).toBe(1);
    expect(await linked()).toEqual(["taken-2"]);
  });

  it("runs a filled stub's follow-ups once across reruns", async () => {
    const state = counters("run");
    const { handler, service, enqueued } = await install(state);
    await service.createEntity({
      entity: {
        id: "allocated",
        entityType: "dispatch",
        content: "",
        metadata: { title: "Allocated", status: "generating" },
      },
    });

    await run(handler, "job-stub", "allocated");
    const second = await run(handler, "job-stub", "allocated");

    expect(second).toMatchObject({ success: true, entityId: "allocated" });
    expect(await generatedDispatches(service)).toEqual(["allocated"]);
    expect(state.followedUp).toEqual(["allocated"]);
    expect(coverImages(enqueued)).toEqual([
      {
        target: "allocated",
        deduplication: "once",
        deduplicationKey: "job-stub:cover-image",
      },
    ]);
  });
});

describe("a generation filling a placeholder", () => {
  async function allocate(service: EntityService): Promise<void> {
    await service.createEntity({
      entity: {
        id: "allocated",
        entityType: "dispatch",
        content: "",
        metadata: { title: "Allocated", status: "generating" },
      },
    });
  }

  async function read(service: EntityService): Promise<BaseEntity> {
    const entity = await service.getEntity({
      entityType: "dispatch",
      id: "allocated",
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error("No allocated dispatch");
    return entity;
  }

  /** What a person changes in the entry, through the same store. */
  async function edit(
    service: EntityService,
    change: Partial<Pick<BaseEntity, "content" | "metadata">>,
  ): Promise<void> {
    await service.updateEntity({
      entity: { ...(await read(service)), ...change },
    });
  }

  it("keeps the finished draft when a follow-up fails, and finishes on the retry", async () => {
    const state = counters("throw");
    const { handler, service, enqueued } = await install(state);
    await allocate(service);

    const failed = await run(handler, "job-stub", "allocated");

    expect(failed).toEqual({
      success: false,
      entityId: "allocated",
      error:
        "Saved dispatch/allocated, but a step after it failed: The follow-up's queue refused it",
    });
    expect(await read(service)).toMatchObject({
      content: "Generated 1",
      metadata: { title: "Taken", status: "queued" },
    });
    expect((await read(service)).metadata).not.toHaveProperty("error");

    state.followUp = "run";
    const retried = await run(handler, "job-stub", "allocated");

    expect(retried).toMatchObject({ success: true, entityId: "allocated" });
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual(["allocated"]);
    expect(coverImages(enqueued)).toHaveLength(1);
  });

  it("keeps an edit made between the fill and the rerun of a killed job", async () => {
    const state = counters("die");
    const { handler, service } = await install(state);
    await allocate(service);
    void run(handler, "job-stub", "allocated");
    await waitUntil(() => state.died, "the first attempt to die");
    state.followUp = "run";
    await edit(service, { content: "Generated 1, corrected by its reader" });

    const result = await run(handler, "job-stub", "allocated");

    expect(result).toMatchObject({ success: true, entityId: "allocated" });
    expect((await read(service)).content).toBe(
      "Generated 1, corrected by its reader",
    );
    expect(state.generated).toBe(1);
    expect(state.followedUp).toEqual(["allocated"]);
  });

  /** Queue the placeholder's generation as system_generate does. */
  async function queued(
    shell: MockShell,
    handler: JobHandler,
  ): Promise<() => Promise<unknown>> {
    const enqueue = shell.getEntityRegistry().getGenerationEnqueuer("dispatch");
    if (!enqueue) throw new Error("dispatch queues no generation");
    const jobId = await enqueue(
      { entityId: "allocated" },
      { interfaceType: "mcp", actor: { kind: "service", serviceId: "test" } },
    );
    const job = await shell.getJobQueueService().getStatus(jobId);
    if (!job) throw new Error("No queued generation");
    return () =>
      handler.process(
        handler.validateAndParse(JSON.parse(job.data)),
        jobId,
        createMockProgressReporter(),
        new AbortController().signal,
      );
  }

  it("does not write over text someone typed while it was generating", async () => {
    const state = counters("run");
    const { handler, service, shell } = await install(state);
    await allocate(service);
    const attempt = await queued(shell, handler);
    state.whileGenerating = (): Promise<void> =>
      edit(service, { content: "I wrote it myself" });

    const result = await attempt();

    // The answer stays the same however often it is tried.
    expect(result).toMatchObject({ success: false, refused: true });
    expect((await read(service)).content).toBe("I wrote it myself");
    // A job run again all the same finds the text and generates nothing.
    await attempt();
    expect(state.generated).toBe(1);
    expect((await read(service)).content).toBe("I wrote it myself");
    expect(state.followedUp).toEqual([]);
  });

  it("leaves an entry someone finished meanwhile as they left it", async () => {
    const state = counters("run");
    const { handler, service } = await install(state);
    await allocate(service);
    const finished = { title: "Mine", status: "draft" };
    state.whileGenerating = (): Promise<void> =>
      edit(service, { metadata: finished });

    const result = await run(handler, "job-stub", "allocated");

    expect(result).toMatchObject({ success: false, refused: true });
    expect(await read(service)).toMatchObject({
      content: "",
      metadata: finished,
    });
  });

  it("does not write over text typed while its job waited in the queue", async () => {
    const state = counters("run");
    const { handler, service, shell } = await install(state);
    await allocate(service);
    const attempt = await queued(shell, handler);
    await edit(service, { content: "I wrote it myself" });

    const result = await attempt();

    expect(result).toEqual({
      success: false,
      refused: true,
      error:
        "Somebody changed this entry before the brain wrote it, so it stays as they left it",
    });
    expect(state.generated).toBe(0);
    expect((await read(service)).content).toBe("I wrote it myself");
  });
});
