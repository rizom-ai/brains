import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createClient, type Client } from "@libsql/client";
import { SHELL_CHANNELS } from "@brains/contracts";
import type {
  IJobQueueService,
  JobHandler,
  JobQueueEnqueueRequest,
} from "@brains/job-queue";
import { createMockJobQueueService } from "@brains/job-queue/test";
import { createMockProgressReporter } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { createTestEntity } from "../src/test/index";
import type { BaseEntity, EntityTextReader, FileText } from "../src/types";
import {
  setupEntityService,
  type EntityServiceTestContext,
} from "./helpers/setup-entity-service";
import { minimalTestSchema } from "./helpers/test-schemas";

/**
 * A type found by its file's text. Its "files" are text: an empty one has
 * no text layer, and one that starts "unreadable" cannot be read.
 */
class ReadingAdapter extends BaseEntityAdapter<BaseEntity> {
  public readonly readText: EntityTextReader = {
    appliesTo: (metadata): boolean => metadata["origin"] !== "rendered",
    read: async (bytes): Promise<FileText> => {
      const text = new TextDecoder().decode(bytes);
      if (text.startsWith("unreadable")) throw new Error("Damaged file");
      return text === ""
        ? { status: "no-text", unit: "page", total: 2 }
        : { status: "read", text, unit: "page", read: 1, total: 1 };
    },
  };

  constructor() {
    super({
      entityType: "test",
      purpose: "A stored file found by its text.",
      schema: minimalTestSchema,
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

const reading = new ReadingAdapter();

/** A job queue that keeps what was queued and the handlers registered. */
function recordingQueue(): {
  queue: IJobQueueService;
  queued: JobQueueEnqueueRequest[];
  handlers: Map<string, JobHandler>;
} {
  const base = createMockJobQueueService({ returns: { enqueue: "job" } });
  const queued: JobQueueEnqueueRequest[] = [];
  const handlers = new Map<string, JobHandler>();
  const queue: IJobQueueService = {
    ...base,
    enqueue: (request): Promise<string> => {
      queued.push(request);
      return base.enqueue(request);
    },
    registerHandler: (type, handler, pluginId): void => {
      handlers.set(type, handler);
      base.registerHandler(type, handler, pluginId);
    },
  };
  return { queue, queued, handlers };
}

/** Run the read job of the file with this content hash. */
async function runReadingWith(
  handlers: Map<string, JobHandler>,
  contentHash: string,
): Promise<void> {
  const handler = handlers.get(SHELL_CHANNELS.readText);
  if (!handler) throw new Error("No read job registered");
  await handler.process(
    { contentHash },
    "job",
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

/** The content hashes of the jobs of this type that were queued. */
function queuedOf(queued: JobQueueEnqueueRequest[], type: string): string[] {
  return queued
    .filter((request) => request.type === type)
    .map((request) => {
      const data = z
        .object({
          contentHash: z.string().optional(),
          id: z.string().optional(),
        })
        .parse(request.data);
      return type === SHELL_CHANNELS.embedding
        ? (data.id ?? "")
        : (data.contentHash ?? "");
    });
}

describe("entries found by their file's text", () => {
  let ctx: EntityServiceTestContext;
  let client: Client;
  let recording: ReturnType<typeof recordingQueue>;

  beforeEach(async () => {
    recording = recordingQueue();
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: reading,
          config: { binaryStorage: "asset" },
        },
      ],
      { embeddingsEnabled: false, jobQueueService: recording.queue },
    );
    await ctx.entityService.initialize();
    client = createClient({ url: ctx.dbConfig.url });
  });

  afterEach(async () => {
    client.close();
    await ctx.cleanup();
  });

  /** Store an entry whose file holds this text. */
  async function store(
    id: string,
    fileText: string,
    metadata: Record<string, unknown> = {},
  ): Promise<BaseEntity> {
    const asset = await ctx.entityService.stageAsset(
      new TextEncoder().encode(fileText),
    );
    const entity = createTestEntity("test", {
      id,
      content: asset.ref,
      metadata,
    });
    await ctx.entityService.createEntity({ entity, stagedAsset: asset });
    const stored = await ctx.entityService.getEntity({
      entityType: "test",
      id,
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error(`${id} was not stored`);
    return stored;
  }

  /** The readings asked for, by content hash, in order. */
  function readingsQueued(): string[] {
    return queuedOf(recording.queued, SHELL_CHANNELS.readText);
  }

  function runReading(contentHash: string): Promise<void> {
    return runReadingWith(recording.handlers, contentHash);
  }

  async function indexedText(id: string): Promise<string | undefined> {
    const result = await client.execute({
      sql: "SELECT content FROM entity_fts WHERE entity_type = 'test' AND entity_id = ?",
      args: [id],
    });
    const content = result.rows[0]?.["content"];
    return typeof content === "string" ? content : undefined;
  }

  async function found(query: string): Promise<string[]> {
    const results = await ctx.entityService.search({
      query,
      options: { visibilityScope: "restricted" },
    });
    return results.map((result) => `${result.entity.id}: ${result.excerpt}`);
  }

  test("an entry whose file is not read yet asks for a reading and is not indexed", async () => {
    const entry = await store("survey", "Harbor survey readings at dawn");

    expect(readingsQueued()).toEqual([entry.contentHash]);
    expect(await indexedText("survey")).toBeUndefined();
    expect(await ctx.entityService.fileTextOf(entry)).toBeUndefined();
    expect(await found("harbor")).toEqual([]);
  });

  test("a reading indexes the entry by its file's text, never by its reference", async () => {
    const entry = await store("survey", "Harbor survey readings at dawn");

    await runReading(entry.contentHash);

    expect(await indexedText("survey")).toBe("Harbor survey readings at dawn");
    expect(await found("harbor")).toEqual([
      "survey: Harbor survey readings at dawn",
    ]);
    expect(await ctx.entityService.fileTextOf(entry)).toEqual({
      status: "read",
      text: "Harbor survey readings at dawn",
      unit: "page",
      read: 1,
      total: 1,
    });
    expect(await ctx.entityService.searchTextOf(entry)).toBe(
      "Harbor survey readings at dawn",
    );
  });

  test("entries that share a file share one reading", async () => {
    const first = await store("first", "Tide tables for the bay");
    const second = await store("second", "Tide tables for the bay");

    expect(second.contentHash).toBe(first.contentHash);
    await runReading(first.contentHash);

    expect(await indexedText("first")).toBe("Tide tables for the bay");
    expect(await indexedText("second")).toBe("Tide tables for the bay");
  });

  test("a stored reading indexes a new entry with the same file as it is saved", async () => {
    const first = await store("first", "Tide tables for the bay");
    await runReading(first.contentHash);

    await store("second", "Tide tables for the bay");

    expect(await indexedText("second")).toBe("Tide tables for the bay");
    expect(readingsQueued()).toEqual([first.contentHash]);
  });

  test("a title edit keeps the text; a new file waits for its own reading", async () => {
    const entry = await store("survey", "Harbor survey");
    await runReading(entry.contentHash);

    await ctx.entityService.updateEntity({
      entity: { ...entry, metadata: { title: "The harbor" } },
    });
    expect(await indexedText("survey")).toBe("Harbor survey");

    const replacement = await ctx.entityService.stageAsset(
      new TextEncoder().encode("River gauge"),
    );
    const edited = await ctx.entityService.getEntity({
      entityType: "test",
      id: "survey",
      visibilityScope: "restricted",
    });
    if (!edited) throw new Error("survey is gone");
    await ctx.entityService.updateEntity({
      entity: { ...edited, content: replacement.ref },
      stagedAsset: replacement,
    });

    expect(await indexedText("survey")).toBeUndefined();
    expect(readingsQueued()).toHaveLength(2);
  });

  test("a file with no text is recorded as such and indexes nothing", async () => {
    const entry = await store("scan", "");

    await runReading(entry.contentHash);

    expect(await ctx.entityService.fileTextOf(entry)).toEqual({
      status: "no-text",
      unit: "page",
      total: 2,
    });
    expect(await indexedText("scan")).toBeUndefined();
    expect(await ctx.entityService.searchTextOf(entry)).toBeUndefined();
  });

  test("a failed reading is recorded and thrown for the queue to retry", async () => {
    const entry = await store("damaged", "unreadable bytes");

    await expect(runReading(entry.contentHash)).rejects.toThrow("Damaged file");
    await Bun.sleep(0);

    expect(await ctx.entityService.fileTextOf(entry)).toEqual({
      status: "failed",
      error: "Damaged file",
    });
    expect(await indexedText("damaged")).toBeUndefined();
  });

  test("an entry its type does not read is neither read nor indexed", async () => {
    const entry = await store("rendered", "A view of a note", {
      origin: "rendered",
    });

    expect(readingsQueued()).toEqual([]);
    await runReading(entry.contentHash);
    expect(await indexedText("rendered")).toBeUndefined();
    expect(await ctx.entityService.fileTextOf(entry)).toBeUndefined();
  });

  test("at startup, each file without a reading, or whose reading failed, is asked for once", async () => {
    const read = await store("read", "Read already");
    const unread = await store("unread", "Not read yet");
    await store("unread-copy", "Not read yet");
    const damaged = await store("damaged", "unreadable bytes");
    await runReading(read.contentHash);
    await runReading(damaged.contentHash).catch(() => undefined);
    const before = readingsQueued().length;

    expect(await ctx.entityService.backfillMissingReads()).toEqual({
      queued: 2,
    });
    expect(readingsQueued().slice(before).sort()).toEqual(
      [unread.contentHash, damaged.contentHash].sort(),
    );
  });
});

describe("embedding an entry found by its file's text", () => {
  let ctx: EntityServiceTestContext;
  let recording: ReturnType<typeof recordingQueue>;

  beforeEach(async () => {
    recording = recordingQueue();
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: reading,
          config: { binaryStorage: "asset" },
        },
      ],
      { jobQueueService: recording.queue },
    );
    await ctx.entityService.initialize();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  test("waits for the reading: startup skips an unread entry, the reading queues it", async () => {
    const asset = await ctx.entityService.stageAsset(
      new TextEncoder().encode("Harbor survey"),
    );
    await ctx.entityService.createEntity({
      entity: createTestEntity("test", { id: "survey", content: asset.ref }),
      stagedAsset: asset,
    });
    const stored = await ctx.entityService.getEntity({
      entityType: "test",
      id: "survey",
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error("survey was not stored");

    expect((await ctx.entityService.backfillMissingEmbeddings()).queued).toBe(
      0,
    );
    const before = queuedOf(recording.queued, SHELL_CHANNELS.embedding).length;

    await runReadingWith(recording.handlers, stored.contentHash);

    expect(
      queuedOf(recording.queued, SHELL_CHANNELS.embedding).slice(before),
    ).toEqual(["survey"]);
    expect((await ctx.entityService.backfillMissingEmbeddings()).queued).toBe(
      1,
    );
  });
});

describe("announcing a reading", () => {
  let ctx: EntityServiceTestContext;
  let recording: ReturnType<typeof recordingQueue>;
  let sent: Array<{ type: string; payload: unknown }>;

  beforeEach(async () => {
    recording = recordingQueue();
    sent = [];
    ctx = await setupEntityService(
      [
        {
          name: "test",
          schema: minimalTestSchema,
          adapter: reading,
          config: { binaryStorage: "asset" },
        },
      ],
      {
        embeddingsEnabled: false,
        jobQueueService: recording.queue,
        messageBus: {
          send: async (event): Promise<void> => {
            sent.push({ type: event.type, payload: event.payload });
          },
        },
      },
    );
    await ctx.entityService.initialize();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function store(id: string, fileText: string): Promise<string> {
    const asset = await ctx.entityService.stageAsset(
      new TextEncoder().encode(fileText),
    );
    await ctx.entityService.createEntity({
      entity: createTestEntity("test", { id, content: asset.ref }),
      stagedAsset: asset,
    });
    const stored = await ctx.entityService.getEntity({
      entityType: "test",
      id,
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error(`${id} was not stored`);
    return stored.contentHash;
  }

  const announced = (): unknown[] =>
    sent
      .filter((event) => event.type === "entity:file-text:read")
      .map((event) => event.payload);

  test("tells of every entry whose file was read and has text", async () => {
    const hash = await store("first", "Tide tables");
    await store("second", "Tide tables");

    await runReadingWith(recording.handlers, hash);

    expect(announced()).toEqual([
      { entityType: "test", entityId: "first" },
      { entityType: "test", entityId: "second" },
    ]);
  });

  test("tells of nothing when the file has no text", async () => {
    await runReadingWith(recording.handlers, await store("scan", ""));

    expect(announced()).toEqual([]);
  });
});
