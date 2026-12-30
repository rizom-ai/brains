import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { storeCurrentEmbedding } from "./helpers/store-current-embedding";
import {
  noteSchema,
  noteAdapter,
  createNoteInput,
  imageSchema,
  imageAdapter,
} from "./helpers/test-schemas";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { MOCK_DIMENSIONS } from "./helpers/mock-services";
import { createEntityDatabase } from "../src/db";
import { entities } from "../src/schema/entities";

async function createCurrentEmbeddedNote(
  ctx: EntityServiceTestContext,
  id: string,
): Promise<void> {
  const result = await ctx.entityService.createEntity({
    entity: createNoteInput(
      {
        title: id,
        content: `Content for ${id}`,
        tags: [],
      },
      id,
    ),
  });
  const entity = await ctx.entityService.getEntity({ entityType: "note", id });
  if (!entity) throw new Error(`Expected entity ${id}`);
  await ctx.entityService.storeEmbedding({
    entityId: id,
    entityType: "note",
    embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    contentHash: entity.contentHash,
  });
  await ctx.jobQueueService.complete(result.jobId, { entityId: id });
}

/** End the embedding jobs at work, whatever the index holds. */
async function completeEmbeddingJobs(
  ctx: EntityServiceTestContext,
): Promise<void> {
  const jobs = await ctx.jobQueueService.getActiveJobs();
  await Promise.all(
    jobs.map((job) => ctx.jobQueueService.complete(job.id, undefined)),
  );
}

/** What the embedding job of a note leaves: its embedding, and no job. */
async function embedCurrentJob(
  ctx: EntityServiceTestContext,
  id: string,
): Promise<void> {
  await storeCurrentEmbedding(ctx.entityService, {
    entityId: id,
    entityType: "note",
    embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
  });
  await completeEmbeddingJobs(ctx);
}

describe("EntityService index readiness", () => {
  let ctx: EntityServiceTestContext;

  beforeEach(async () => {
    ctx = await setupEntityService([
      { name: "note", schema: noteSchema, adapter: noteAdapter },
      {
        name: "image",
        schema: imageSchema,
        adapter: imageAdapter,
        config: { embeddable: false },
      },
    ]);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  test("isIndexReady is false until awaitIndexReady observes a complete index", async () => {
    await createCurrentEmbeddedNote(ctx, "ready-note");

    expect(ctx.entityService.isIndexReady()).toBe(false);

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 50,
      intervalMs: 5,
    });

    expect(status.ready).toBe(true);
    expect(status.degraded).toBe(false);
    expect(status.missingEmbeddings).toBe(0);
    expect(status.staleEmbeddings).toBe(0);
    expect(ctx.entityService.isIndexReady()).toBe(true);
  });

  test("awaitIndexReady times out with diagnostics when embeddings are missing", async () => {
    await ctx.entityService.createEntity({
      entity: createNoteInput(
        {
          title: "Missing Embedding",
          content: "This entity has no embedding yet",
          tags: [],
        },
        "missing-index-note",
      ),
    });

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 10,
      intervalMs: 1,
    });

    expect(status.ready).toBe(false);
    expect(status.degraded).toBe(false);
    expect(status.missingEmbeddings).toBe(1);
    expect(status.staleEmbeddings).toBe(0);
    expect(ctx.entityService.isIndexReady()).toBe(false);
  });

  test("awaitIndexReady stops polling when aborted", async () => {
    await ctx.entityService.createEntity({
      entity: createNoteInput(
        {
          title: "Cancelled Readiness",
          content: "This entity keeps the index unready",
          tags: [],
        },
        "cancelled-readiness-note",
      ),
    });

    const controller = new AbortController();
    const readiness = ctx.entityService.awaitIndexReady({
      intervalMs: 60_000,
      signal: controller.signal,
    });
    const abortReason = new Error("shell stopped");
    controller.abort(abortReason);

    expect(await readiness.catch((error: unknown) => error)).toBe(abortReason);
  });

  test("awaitIndexReady treats terminal embedding failures as ready-degraded", async () => {
    const result = await ctx.entityService.createEntity({
      entity: createNoteInput(
        {
          title: "Poison Embedding",
          content: "This entity failed embedding permanently",
          tags: [],
        },
        "poison-index-note",
      ),
      options: { maxRetries: 0 },
    });
    await ctx.jobQueueService.fail(
      result.jobId,
      new Error("embedding provider rejected content"),
    );

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 10,
      intervalMs: 1,
    });

    expect(status.ready).toBe(true);
    expect(status.degraded).toBe(true);
    expect(status.missingEmbeddings).toBe(0);
    expect(status.staleEmbeddings).toBe(0);
    expect(status.failedEmbeddings).toBe(1);
    expect(ctx.entityService.isIndexReady()).toBe(true);
  });

  test("awaitIndexReady counts embedded/embeddable entities, excluding non-embeddable types", async () => {
    await createCurrentEmbeddedNote(ctx, "counted-note");
    await ctx.entityService.createEntity({
      entity: {
        entityType: "image" as const,
        content:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        metadata: {},
      },
    });

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 50,
      intervalMs: 5,
    });

    expect(status.ready).toBe(true);
    // The image entity is excluded from both counts: it can never embed.
    expect(status.embeddableEntities).toBe(1);
    expect(status.embeddedEntities).toBe(1);
  });

  test("awaitIndexReady counts an entity awaiting embedding as embeddable but not embedded", async () => {
    await ctx.entityService.createEntity({
      entity: createNoteInput(
        {
          title: "Pending Embedding",
          content: "Awaiting its embedding",
          tags: [],
        },
        "pending-count-note",
      ),
    });

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 10,
      intervalMs: 1,
    });

    expect(status.ready).toBe(false);
    expect(status.embeddableEntities).toBe(1);
    expect(status.embeddedEntities).toBe(0);
  });

  test("awaitIndexReady reports stale embeddings separately from missing ones", async () => {
    await ctx.entityService.createEntity({
      entity: createNoteInput(
        {
          title: "Stale Embedding",
          content: "This text has an embedding",
          tags: [],
        },
        "stale-index-note",
      ),
    });
    await storeCurrentEmbedding(ctx.entityService, {
      entityId: "stale-index-note",
      entityType: "note",
      embedding: new Float32Array(MOCK_DIMENSIONS).fill(0.1),
    });
    const embedded = await ctx.entityService.getEntity({
      entityType: "note",
      id: "stale-index-note",
    });
    if (!embedded) throw new Error("Expected the embedded note");
    await ctx.entityService.updateEntity({
      entity: { ...embedded, content: "Rewritten since" },
    });

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 10,
      intervalMs: 1,
    });

    expect(status.ready).toBe(false);
    expect(status.missingEmbeddings).toBe(0);
    expect(status.staleEmbeddings).toBe(1);
  });

  test("awaitIndexReady asks again for an entry whose job was lost", async () => {
    const created = await ctx.entityService.createEntity({
      entity: createNoteInput(
        { title: "Lost", content: "Its job ended unnoticed", tags: [] },
        "lost-job-note",
      ),
    });
    await ctx.jobQueueService.complete(created.jobId, undefined);

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 20,
      intervalMs: 1,
    });

    expect(status.ready).toBe(false);
    expect(status.activeEmbeddingJobs).toBe(1);
    // Asked for once: the job that is on it now is waited for.
    expect(ctx.jobQueueService.enqueue).toHaveBeenCalledTimes(2);
    await embedCurrentJob(ctx, "lost-job-note");
    const settled = await ctx.entityService.awaitIndexReady({
      timeoutMs: 50,
      intervalMs: 5,
    });
    expect(settled).toMatchObject({ ready: true, degraded: false });
  });

  test("awaitIndexReady does not wait for an entry no job can embed", async () => {
    const created = await ctx.entityService.createEntity({
      entity: createNoteInput(
        { title: "Never", content: "Every job ends without it", tags: [] },
        "unembedded-note",
      ),
    });
    await ctx.jobQueueService.complete(created.jobId, undefined);
    await ctx.entityService.awaitIndexReady({ timeoutMs: 20, intervalMs: 1 });
    await completeEmbeddingJobs(ctx);

    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 50,
      intervalMs: 5,
    });

    expect(status).toMatchObject({
      ready: true,
      degraded: true,
      failedEmbeddings: 1,
    });
    expect(ctx.jobQueueService.enqueue).toHaveBeenCalledTimes(2);
    // The model settings read the status itself and wait for it too.
    expect((await ctx.entityService.getIndexReadinessStatus()).ready).toBe(
      true,
    );
  });

  test("awaitIndexReady waits for nothing where semantic indexing is off", async () => {
    const off = await setupEntityService(
      [{ name: "note", schema: noteSchema, adapter: noteAdapter }],
      { embeddingsEnabled: false },
    );
    try {
      await off.entityService.createEntity({
        entity: createNoteInput(
          { title: "Plain", content: "Found by its words", tags: [] },
          "plain-note",
        ),
      });
      const status = await off.entityService.awaitIndexReady({
        timeoutMs: 20,
        intervalMs: 1,
      });
      expect(status).toMatchObject({ ready: true, degraded: false });
    } finally {
      await off.cleanup();
    }
  });

  test("a stored entry of a type this brain does not load leaves the index ready", async () => {
    await createCurrentEmbeddedNote(ctx, "loaded-note");
    // Written while a plugin that registered the type was loaded.
    const connection = createEntityDatabase(ctx.dbConfig);
    await connection.db.insert(entities).values({
      id: "left-behind",
      entityType: "unloaded",
      content: "# Left behind",
      contentHash: "hash-left-behind",
      metadata: {},
      visibility: "public",
      created: 1,
      updated: 2,
    });
    connection.client.close();

    const backfill = await ctx.entityService.backfillMissingEmbeddings();
    const status = await ctx.entityService.awaitIndexReady({
      timeoutMs: 50,
      intervalMs: 5,
    });

    expect(backfill.queued).toBe(0);
    expect(status.ready).toBe(true);
    expect(status.missingEmbeddings).toBe(0);
    expect(status.embeddableEntities).toBe(1);
    expect(ctx.entityService.isIndexReady()).toBe(true);
  });
});
