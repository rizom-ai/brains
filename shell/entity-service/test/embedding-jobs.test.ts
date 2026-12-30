import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { SHELL_CHANNELS } from "@brains/contracts";
import { JobQueueService, type JobInfo } from "@brains/job-queue";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import {
  createMockProgressReporter,
  createSilentLogger,
  createTestDatabase,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import type { IEmbeddingService } from "../src/embedding-types";
import { createTestEntity } from "../src/test/index";
import type {
  BaseEntity,
  EntityEventBus,
  EntityTextReader,
  FileText,
} from "../src/types";
import { mockEmbeddingService, MOCK_DIMENSIONS } from "./helpers/mock-services";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestAdapter, minimalTestSchema } from "./helpers/test-schemas";

/** A type found by the text of its file. */
class FileAdapter extends BaseEntityAdapter<BaseEntity> {
  public readonly readText: EntityTextReader = {
    appliesTo: (metadata): boolean => metadata["origin"] !== "rendered",
    read: async (bytes): Promise<FileText> => ({
      status: "read",
      text: new TextDecoder().decode(bytes),
      unit: "page",
      read: 1,
      total: 1,
    }),
  };

  constructor() {
    super({
      entityType: "file",
      purpose: "A stored file found by its text.",
      schema: minimalTestSchema.extend({ entityType: z.literal("file") }),
      frontmatterSchema: z.object({}),
    });
  }

  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }

  public fromMarkdown(): Partial<BaseEntity> {
    return {};
  }
}

const embeddingJobData = z.object({ id: z.string(), contentHash: z.string() });

/** The vector the test's provider makes of a text: its length, repeated. */
function vectorOf(content: string): Float32Array {
  return new Float32Array(MOCK_DIMENSIONS).fill(content.length);
}

/**
 * Embedding jobs on the real queue, run one by one as a worker with several
 * slots runs them side by side: a slow provider call, an edit or a deletion
 * may fall anywhere between two of them.
 */
describe("embedding jobs that overlap", () => {
  let ctx: EntityServiceTestContext;
  let queue: JobQueueService;
  let embeddingClient: Client;
  let closeQueue: () => Promise<void>;
  /** Told of each text the provider is given, before it answers. */
  let whileEmbedding: (content: string) => Promise<void>;
  let embedded: string[];
  let announced: string[];

  const embeddingService: IEmbeddingService = {
    ...mockEmbeddingService,
    embedDocuments: async (documents) => {
      const contents = documents.map(({ content }) => content.trim());
      embedded.push(...contents);
      await Promise.all(contents.map(whileEmbedding));
      return {
        embeddings: contents.map(vectorOf),
        usage: { tokens: contents.length },
      };
    },
  };

  const messageBus: EntityEventBus = {
    send: async ({ type, payload }) => {
      if (type === "entity:embedding:ready")
        announced.push(
          z.object({ entityId: z.string() }).parse(payload).entityId,
        );
      return { success: true };
    },
  };

  beforeEach(async () => {
    whileEmbedding = async (): Promise<void> => undefined;
    embedded = [];
    announced = [];
    const logger = createSilentLogger();
    const jobs = await createTestDatabase({
      prefix: "brain-embedding-jobs-",
      filename: "jobs.db",
      migrate: (url) => migrateJobQueue({ url }, logger),
    });
    queue = JobQueueService.createFresh({ url: jobs.url }, logger);
    closeQueue = async (): Promise<void> => {
      queue.close();
      await jobs.cleanup();
    };
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: minimalTestAdapter,
        },
        {
          name: "file",
          schema: minimalTestSchema.extend({ entityType: z.literal("file") }),
          adapter: new FileAdapter(),
          config: { binaryStorage: "asset" },
        },
      ],
      { jobQueueService: queue, embeddingService, messageBus },
    );
    await ctx.entityService.initialize();
    embeddingClient = createClient({ url: ctx.embeddingDbConfig.url });
  });

  afterEach(async () => {
    embeddingClient.close();
    ctx.entityService.close();
    await closeQueue();
    await ctx.cleanup();
  });

  async function save(content: string): Promise<string> {
    const entity = createTestEntity("test", { id: "entry", content });
    await ctx.entityService.upsertEntity({ entity });
    return hashOf("test", "entry");
  }

  async function hashOf(entityType: string, id: string): Promise<string> {
    const stored = await ctx.entityService.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error(`${entityType}/${id} is not stored`);
    return stored.contentHash;
  }

  async function claim(): Promise<JobInfo> {
    const job = await queue.dequeue();
    if (!job) throw new Error("Nothing is queued");
    return job;
  }

  /** The handler's part of a claimed job; `settle` records it as complete. */
  async function run(job: JobInfo): Promise<void> {
    const handler = queue.getHandler(job.type);
    if (!handler) throw new Error(`No handler for ${job.type}`);
    await handler.process(
      handler.validateAndParse(JSON.parse(job.data)),
      job.id,
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }

  async function settle(job: JobInfo): Promise<void> {
    await queue.complete(job.id, undefined, job.attemptId ?? undefined);
  }

  /** Run what is queued until nothing is. */
  async function drain(): Promise<void> {
    const job = await queue.dequeue();
    if (!job) return;
    await run(job);
    await settle(job);
    await drain();
  }

  /** The content hashes embedding jobs are pending or running for. */
  async function atWork(): Promise<string[]> {
    const jobs = await queue.getActiveJobs([SHELL_CHANNELS.embedding]);
    return jobs.map(
      (job) => embeddingJobData.parse(JSON.parse(job.data)).contentHash,
    );
  }

  async function indexed(): Promise<Array<{ id: string; hash: string }>> {
    const { rows } = await embeddingClient.execute(
      "SELECT entity_id, content_hash FROM embeddings",
    );
    return rows.map((row) => ({
      id: String(row["entity_id"]),
      hash: String(row["content_hash"]),
    }));
  }

  test("an older text's slow embedding does not replace the current one's", async () => {
    await save("old text");
    const older = await claim();
    let current = "";
    whileEmbedding = async (content): Promise<void> => {
      if (content !== "old text") return;
      // The newer job overtakes this one while its provider call runs.
      current = await save("the text as edited");
      await drain();
    };

    await run(older);
    await settle(older);

    expect(await indexed()).toEqual([{ id: "entry", hash: current }]);
    expect(embedded).toEqual(["old text", "the text as edited"]);
    // Nothing is left to do: the newer job indexed the current text.
    expect(await atWork()).toEqual([]);
    expect(announced).toEqual(["entry"]);
  });

  test("leaves the current text to the job already queued for it", async () => {
    await save("old text");
    const older = await claim();
    let current = "";
    whileEmbedding = async (): Promise<void> => {
      current = await save("the text as edited");
    };

    await run(older);

    expect(await indexed()).toEqual([]);
    expect(announced).toEqual([]);
    expect(await atWork()).toHaveLength(2);
    await settle(older);
    expect(await atWork()).toEqual([current]);
  });

  test("asks for the current text when no job is on it", async () => {
    await save("old text");
    const older = await claim();
    let current = "";
    whileEmbedding = async (content): Promise<void> => {
      if (content !== "old text") return;
      current = await save("the text as edited");
      // Its job is lost, as when the process died before it was queued.
      const lost = await claim();
      await settle(lost);
    };

    await run(older);
    await settle(older);
    expect(await atWork()).toEqual([current]);
    await drain();

    expect(await indexed()).toEqual([{ id: "entry", hash: current }]);
  });

  test("an entry deleted during the provider call leaves no embedding", async () => {
    await save("a text");
    const job = await claim();
    whileEmbedding = async (): Promise<void> => {
      await ctx.entityService.deleteEntity({ entityType: "test", id: "entry" });
    };

    await run(job);
    await settle(job);

    expect(await indexed()).toEqual([]);
    expect(announced).toEqual([]);
    expect(await atWork()).toEqual([]);
  });

  test("an entry renamed during the provider call is asked for under its new id", async () => {
    const hash = await save("a text");
    const job = await claim();
    whileEmbedding = async (): Promise<void> => {
      whileEmbedding = async (): Promise<void> => undefined;
      await ctx.entityService.renameEntity({
        entityType: "test",
        id: "entry",
        newId: "renamed",
      });
    };

    await run(job);
    await settle(job);
    await drain();

    expect(await indexed()).toEqual([{ id: "renamed", hash }]);
  });

  test("a file read while its embedding job was ending is embedded", async () => {
    const asset = await ctx.entityService.stageAsset(
      new TextEncoder().encode("Harbor survey"),
    );
    await ctx.entityService.createEntity({
      entity: createTestEntity("file", { id: "survey", content: asset.ref }),
      stagedAsset: asset,
    });
    const jobs = [await claim(), await claim()];
    const embedding = jobs.find(
      ({ type }) => type === SHELL_CHANNELS.embedding,
    );
    const reading = jobs.find(({ type }) => type === SHELL_CHANNELS.readText);
    if (!embedding || !reading) throw new Error("Expected both jobs");

    // It finds no text yet; the reading ends before it is recorded complete.
    await run(embedding);
    expect(embedded).toEqual([]);
    await run(reading);
    await settle(embedding);
    await settle(reading);
    await drain();

    expect(embedded).toEqual(["Harbor survey"]);
    expect(await indexed()).toEqual([
      { id: "survey", hash: await hashOf("file", "survey") },
    ]);
  });

  test("a text written back while its first job was ending is embedded", async () => {
    const first = await save("first text");
    const job = await claim();
    await save("second text");
    // It finds the second text and leaves the entry to that one's job.
    await run(job);
    await save("first text");
    await settle(job);
    await drain();

    expect(await indexed()).toEqual([{ id: "entry", hash: first }]);
  });
});
