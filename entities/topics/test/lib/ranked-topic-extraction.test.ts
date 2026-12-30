import { describe, expect, it, mock, spyOn } from "bun:test";
import {
  createTestEntity,
  createMockEntityService,
} from "@brains/entity-service/test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { SemanticIndexingDisabledError } from "@brains/plugins";
import type {
  BaseEntity,
  EntityPluginContext,
  IRuntimeStateStore,
  ContentGenerationConfig,
} from "@brains/plugins";
import {
  acquireExtractionLease,
  rankedTopicExtractionJob,
  releaseExtractionLease,
  type TopicExtractionResult,
} from "../../src/lib/ranked-topic-extraction";
import { topicVoteSchema, type TopicVote } from "../../src/schemas/votes";
import {
  topicsPluginConfigSchema,
  type TopicsPluginConfig,
} from "../../src/schemas/config";
import { topicDocument } from "../../src/lib/topic-document";

type AIGenerationSchema<T> = z.ZodType<T>;

/** What a run answers: the AI calls it made and the sources left. */
const topicExtractionResultSchema = z.object({
  calls: z.number(),
  remaining: z.number(),
});

interface Fixture {
  entities: Map<string, BaseEntity>;
  service: EntityPluginContext["entityService"];
  context: EntityPluginContext;
  config: TopicsPluginConfig;
  store: IRuntimeStateStore<TopicVote>;
  sourceListLimits: (number | undefined)[];
  /** Topics the run created; a brain's first run also writes its prompt defaults. */
  createdTopics: string[];
  calls: {
    prompt: string;
    signal: AbortSignal | undefined;
    templateName: string;
  }[];
  run(id?: string, signal?: AbortSignal): Promise<TopicExtractionResult>;
  addTopic(title: string, id?: string): BaseEntity;
}

function fixture(
  count: number,
  options: {
    config?: z.input<typeof topicsPluginConfigSchema>;
    propose?: boolean;
    mergeVerdict?: "merge" | "distinct";
  } = {},
): Fixture {
  const entities = new Map<string, BaseEntity>();
  for (let i = 0; i < count; i++) {
    const source = createTestEntity("note", {
      id: `note-${String(i).padStart(3, "0")}`,
      content: `source ${i}`,
      contentHash: `hash-${i}`,
      visibility: "public",
    });
    entities.set(`note:${source.id}`, source);
  }
  const service = createMockEntityService({
    entityTypes: ["note", "topic"],
    listEntitiesImpl: async ({ entityType }) =>
      [...entities.values()].filter(
        (entity) => entity.entityType === entityType,
      ),
    getEntityImpl: async ({ entityType, id }) =>
      entities.get(`${entityType}:${id}`) ?? null,
  });
  const sourceListLimits: (number | undefined)[] = [];
  // Honours paging like the real store: id order, limit and offset.
  service.listEntities = mock(async ({ entityType, options }) => {
    if (entityType !== "topic") sourceListLimits.push(options?.limit);
    return [...entities.values()]
      .filter((entity) => entity.entityType === entityType)
      .sort((left, right) => left.id.localeCompare(right.id))
      .slice(
        options?.offset ?? 0,
        options?.limit === undefined
          ? undefined
          : (options.offset ?? 0) + options.limit,
      );
  });
  const createdTopics: string[] = [];
  service.createEntity = mock(async ({ entity }) => {
    const saved = createTestEntity(entity.entityType, { ...entity });
    entities.set(`${saved.entityType}:${saved.id}`, saved);
    if (saved.entityType === "topic") createdTopics.push(saved.id);
    return { entityId: saved.id, jobId: "embedding", skipped: false };
  });
  service.deleteEntity = mock(async ({ entityType, id }) =>
    entities.delete(`${entityType}:${id}`),
  );
  const base = createMockEntityPluginContext({ entityService: service });
  const calls: {
    prompt: string;
    signal: AbortSignal | undefined;
    templateName: string;
  }[] = [];
  const context: EntityPluginContext = {
    ...base,
    ai: {
      ...base.ai,
      generate: async (config, schema, signal) => {
        signal?.throwIfAborted();
        calls.push({
          prompt: config.prompt,
          signal,
          templateName: config.templateName,
        });
        if (config.templateName === "topics:description")
          return schema.parse({ content: "A durable knowledge domain." });
        if (config.templateName === "topics:merge-synthesis")
          return schema.parse({
            verdict: options.mergeVerdict ?? "distinct",
            title: "Merged",
            content: "Merged description.",
          });
        const keys = [...config.prompt.matchAll(/Source key: ([^\n]+)/g)].map(
          (match) => match[1],
        );
        return schema.parse({
          sources: keys.map((sourceKey) => ({
            sourceKey,
            supported: [],
            proposal: options.propose
              ? {
                  title: "Architecture",
                  content: "Architecture evidence.",
                  relevanceScore: 0.95,
                }
              : null,
          })),
        });
      },
    },
  };
  const config = topicsPluginConfigSchema.parse(options.config ?? {});
  const store = context.runtimeState.scoped({
    namespace: "topics.votes",
    schema: topicVoteSchema,
  });
  const run = (
    id = "job",
    signal = new AbortController().signal,
  ): Promise<TopicExtractionResult> =>
    rankedTopicExtractionJob(
      context,
      config,
      createSilentLogger(),
      async () => true,
    )
      .process({
        input: {},
        jobId: id,
        progress: createMockProgressReporter(),
        signal,
      })
      .then((result) => topicExtractionResultSchema.parse(result));
  const addTopic = (title: string, id = title.toLowerCase()): BaseEntity => {
    const topic = createTestEntity("topic", {
      id,
      visibility: "public",
      content: topicDocument.createTopicBody({
        title,
        content: "Existing description.",
      }),
    });
    entities.set(`topic:${id}`, topic);
    return topic;
  };
  return {
    entities,
    service,
    context,
    config,
    store,
    sourceListLimits,
    createdTopics,
    calls,
    run,
    addTopic,
  };
}

describe("bounded ranked topic extraction", () => {
  it("checkpoints at most ten calls of four sources and resumes across handler instances", async () => {
    const f = fixture(45);
    const signal = new AbortController().signal;
    await f.run("first", signal);
    expect(f.calls).toHaveLength(10);
    expect(f.calls.every((call) => call.signal === signal)).toBe(true);
    expect(await f.store.list()).toHaveLength(40);
    expect(f.context.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "topics:extract",
        options: expect.objectContaining({
          deduplication: "skip",
          deduplicationKey: "topics:extract",
        }),
      }),
    );
    await f.run("resumed");
    expect(f.calls).toHaveLength(12);
    expect(await f.store.list()).toHaveLength(45);
    await f.run("unchanged");
    expect(f.calls).toHaveLength(12);
    const source = f.entities.get("note:note-003");
    if (!source) throw new Error("missing source");
    f.entities.set("note:note-003", {
      ...source,
      contentHash: "edited",
      content: "Edited source",
    });
    await f.run("edited");
    expect(f.calls).toHaveLength(13);
    expect(f.calls.at(-1)?.prompt).toContain("note:note-003");
    expect(f.calls.at(-1)?.prompt).not.toContain("note:note-004");
  });

  it("drops votes for deleted, private and newly ineligible sources", async () => {
    const f = fixture(3);
    await f.run();
    f.entities.delete("note:note-000");
    const privateSource = f.entities.get("note:note-001");
    const draft = f.entities.get("note:note-002");
    if (!privateSource || !draft) throw new Error("missing source");
    f.entities.set("note:note-001", {
      ...privateSource,
      visibility: "restricted",
    });
    f.entities.set("note:note-002", {
      ...draft,
      metadata: { status: "draft" },
    });
    await f.run();
    expect(await f.store.list()).toHaveLength(0);
    expect(f.calls).toHaveLength(1);
  });

  it("creates descriptions separately, preserves existing ids, and replaces the weakest topic", async () => {
    const f = fixture(1, { propose: true });
    const existing = f.addTopic("Strong", "legacy-strong-id");
    for (const title of ["Weak", "Other", "Another", "Last"]) f.addTopic(title);
    await f.run();
    expect(f.entities.get("topic:legacy-strong-id")).toEqual(existing);
    expect(f.entities.has("topic:architecture")).toBe(true);
    expect(
      [...f.entities.values()].filter(
        (entity) => entity.entityType === "topic",
      ),
    ).toHaveLength(5);
    expect(f.service.deleteEntity).toHaveBeenCalledTimes(1);
    expect(f.calls.map((call) => call.templateName)).toEqual([
      "topics:votes",
      "topics:description",
    ]);
  });

  it("does not reuse an occupied id when an existing topic was renamed", async () => {
    const f = fixture(1, { propose: true });
    const renamed = f.addTopic("Renamed", "architecture");
    for (const title of ["Other", "Another", "Last", "Weak"]) f.addTopic(title);
    await f.run();
    expect(f.entities.get("topic:architecture")).toEqual(renamed);
    expect(f.createdTopics).toEqual([]);
    expect(f.service.deleteEntity).not.toHaveBeenCalled();
    await f.run("unchanged");
    expect(f.calls).toHaveLength(1);
  });

  it("bounds description generation too and continues selection in the next job", async () => {
    const f = fixture(40, { propose: true });
    await f.run();
    expect(f.calls).toHaveLength(10);
    expect(f.createdTopics).toEqual([]);
    await f.run("selection");
    expect(f.calls).toHaveLength(11);
    expect(f.calls.at(-1)?.templateName).toBe("topics:description");
    expect(f.entities.has("topic:architecture")).toBe(true);
  });

  it("keeps completed batches on cancellation and does not write cancelled results", async () => {
    const f = fixture(8);
    const controller = new AbortController();
    const generate = f.context.ai.generate;
    let count = 0;
    f.context.ai.generate = async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<T> => {
      const output = await generate(config, schema, signal);
      if (++count === 2) controller.abort(new Error("deadline"));
      return output;
    };
    const error = await f
      .run("cancelled", controller.signal)
      .catch((error: unknown) => error);
    expect(error).toHaveProperty("message", "deadline");
    expect(await f.store.list()).toHaveLength(4);
    await f.run("retry");
    expect(await f.store.list()).toHaveLength(8);
    expect(f.calls).toHaveLength(3);
  });

  it("does not run overlapping jobs and recovers an abandoned lease", async () => {
    const f = fixture(1);
    const lock = f.context.runtimeState.scoped({
      namespace: "topics.extraction",
      schema: z.object({ owner: z.string(), expiresAt: z.number() }),
    });
    await lock.set("lease", {
      owner: "other-attempt",
      expiresAt: Date.now() + 60_000,
    });
    await f.run();
    expect(f.calls).toHaveLength(0);
    expect(f.context.jobs.enqueue).toHaveBeenCalled();
    await lock.set("lease", { owner: "dead-worker", expiresAt: 0 });
    await f.run("recovered");
    expect(f.calls).toHaveLength(1);
    expect(await lock.get("lease")).toBeNull();
  });

  it.each([false, true])(
    "does not checkpoint missing or duplicate per-source model results (duplicates=%s)",
    async (duplicates) => {
      const f = fixture(2);
      f.context.ai.generate = async <T>(
        _config: ContentGenerationConfig,
        schema: AIGenerationSchema<T>,
      ): Promise<T> =>
        schema.parse({
          sources: duplicates
            ? Array.from({ length: 2 }, () => ({
                sourceKey: "note:note-000",
                supported: [],
                proposal: null,
              }))
            : [],
        });
      const result = await f.run();
      expect(result.remaining).toBe(2);
      expect(await f.store.list()).toHaveLength(0);
      expect(f.context.jobs.enqueue).toHaveBeenCalled();
    },
  );

  it("drops an unlisted supported title instead of failing the batch", async () => {
    const f = fixture(2);
    f.addTopic("Architecture");
    f.context.ai.generate = async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
    ): Promise<T> =>
      schema.parse({
        sources: [...config.prompt.matchAll(/Source key: ([^\n]+)/g)].map(
          ([, sourceKey]) => ({
            sourceKey,
            supported: [
              { title: "Architecture", relevanceScore: 0.9 },
              { title: "architecture (systems)", relevanceScore: 0.9 },
            ],
            proposal: null,
          }),
        ),
      });
    await f.run();
    const votes = await f.store.list();
    expect(votes).toHaveLength(2);
    expect(
      votes.map(({ value }) => value.supported.map(({ slug }) => slug)),
    ).toEqual([["architecture"], ["architecture"]]);
  });

  it("isolates a failing source and abstains it after repeated failures", async () => {
    const f = fixture(5);
    const generate = f.context.ai.generate;
    f.context.ai.generate = async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<T> => {
      if (config.prompt.includes("note:note-002"))
        throw new Error("context window exceeded");
      return generate(config, schema, signal);
    };
    await f.run("first");
    expect((await f.store.list()).map(({ key }) => key)).toEqual([
      "note:note-004",
    ]);
    await f.run("isolated");
    expect((await f.store.list()).map(({ key }) => key).sort()).toEqual([
      "note:note-000",
      "note:note-001",
      "note:note-003",
      "note:note-004",
    ]);
    // Alone, the failing source proves nothing about the provider: no count.
    expect(
      await f.run("alone").catch((error: unknown) => error),
    ).toHaveProperty("message", "context window exceeded");
    expect(await f.store.get("note:note-002")).toBeNull();
    const edited = f.entities.get("note:note-004");
    if (!edited) throw new Error("missing source");
    f.entities.set("note:note-004", { ...edited, contentHash: "edited" });
    await f.run("abstained");
    expect(await f.store.get("note:note-002")).toEqual({
      contentHash: "hash-2",
      promptVersion: expect.any(String),
      visibility: "public",
      supported: [],
      proposal: null,
    });
    const calls = f.calls.length;
    await f.run("settled");
    expect(f.calls).toHaveLength(calls);
  });

  it("fails a job whose every call fails without recording source failures", async () => {
    const f = fixture(8);
    f.context.ai.generate = async (): Promise<never> => {
      throw new Error("provider unavailable");
    };
    expect(await f.run().catch((error: unknown) => error)).toHaveProperty(
      "message",
      "provider unavailable",
    );
    const failures = f.context.runtimeState.scoped({
      namespace: "topics.failures",
      schema: z.unknown(),
    });
    expect(await failures.list()).toHaveLength(0);
    expect(await f.store.list()).toHaveLength(0);
  });

  it("does not count a cancelled call as a source failure", async () => {
    const f = fixture(4);
    const controller = new AbortController();
    f.context.ai.generate = async (): Promise<never> => {
      controller.abort(new Error("deadline"));
      throw new Error("aborted");
    };
    const error = await f
      .run("cancelled", controller.signal)
      .catch((error: unknown) => error);
    expect(error).toHaveProperty("message", "deadline");
    const failures = f.context.runtimeState.scoped({
      namespace: "topics.failures",
      schema: z.unknown(),
    });
    expect(await failures.list()).toHaveLength(0);
  });

  /** An owner's edit to the votes prompt, as directory-sync would import it. */
  const editVotesPrompt = (f: Fixture, body: string): void => {
    f.entities.set(
      "prompt:topics-votes",
      createTestEntity("prompt", {
        id: "topics-votes",
        content: `---\ntitle: Topics Votes\ntarget: 'topics:votes'\n---\n${body}`,
      }),
    );
  };

  it("re-reads every source when the votes prompt changes", async () => {
    const f = fixture(8);
    await f.run();
    expect(f.calls).toHaveLength(2);
    await f.run("unchanged");
    expect(f.calls).toHaveLength(2);

    editVotesPrompt(f, "Name each topic in the author's own terms.");
    await f.run("edited");
    expect(f.calls).toHaveLength(4);
    await f.run("settled");
    expect(f.calls).toHaveLength(4);
  });

  it("lets a topic whose title breaks the title rules go once every source is read", async () => {
    const f = fixture(8, { propose: true });
    f.addTopic("Design and Craft", "design-and-craft");
    await f.run();
    expect(f.calls[0]?.prompt).not.toContain("Design and Craft");
    expect(f.entities.has("topic:design-and-craft")).toBe(false);
    expect(f.entities.has("topic:architecture")).toBe(true);
  });

  /** Two topics whose stored embeddings sit within the merge distance. */
  const neighbours = (f: Fixture, left: string, right: string): void => {
    f.service.nearestToEntity = mock(async ({ origin, types }) => {
      if (!types.includes("topic")) return [];
      const other =
        origin.entityId === left
          ? right
          : origin.entityId === right
            ? left
            : null;
      return other
        ? [{ entityId: other, entityType: "topic", distance: 0.1 }]
        : [];
    });
  };
  const mergeCalls = (f: Fixture): number =>
    f.calls.filter(
      ({ templateName }) => templateName === "topics:merge-synthesis",
    ).length;

  it("merges a near-duplicate topic into the one it duplicates, once", async () => {
    const f = fixture(8, { mergeVerdict: "merge" });
    f.addTopic("Bildung");
    f.addTopic("Education");
    neighbours(f, "bildung", "education");
    await f.run();
    expect(mergeCalls(f)).toBe(1);
    expect(f.entities.has("topic:bildung")).toBe(true);
    expect(f.entities.has("topic:education")).toBe(false);
    await f.run("again");
    expect(mergeCalls(f)).toBe(1);
  });

  it("skips merging on a brain that keeps no embeddings", async () => {
    const f = fixture(8, { propose: true, mergeVerdict: "merge" });
    f.addTopic("Bildung");
    f.service.nearestToEntity = mock(async () => {
      throw new SemanticIndexingDisabledError();
    });
    await f.run();
    expect(mergeCalls(f)).toBe(0);
    expect(f.entities.has("topic:bildung")).toBe(true);
    expect(f.entities.has("topic:architecture")).toBe(true);
  });

  it("remembers that two near topics are distinct", async () => {
    const f = fixture(8, { mergeVerdict: "distinct" });
    f.addTopic("Pity");
    f.addTopic("Compassion");
    neighbours(f, "pity", "compassion");
    await f.run();
    await f.run("again");
    expect(mergeCalls(f)).toBe(1);
    expect(f.entities.has("topic:pity")).toBe(true);
    expect(f.entities.has("topic:compassion")).toBe(true);
  });

  it("trims to the ceiling counting a merged topic's votes for the topic it joined", async () => {
    const f = fixture(8, { mergeVerdict: "merge" });
    await f.run();
    const [seeded] = await f.store.list();
    if (!seeded) throw new Error("missing vote");
    const votesFor: [string, number][] = [
      ["Alpha", 0.9],
      ["Beta", 0.9],
      ["Cee", 1],
      ["Dee", 1],
      ["Eee", 1],
      ["Eff", 1],
      ["Gee", 1],
    ];
    for (const [index, [title, relevanceScore]] of votesFor.entries()) {
      f.addTopic(title);
      await f.store.set(`note:note-00${index}`, {
        ...seeded.value,
        contentHash: `hash-${index}`,
        supported: [{ slug: title.toLowerCase(), title, relevanceScore }],
      });
    }
    neighbours(f, "alpha", "beta");
    await f.run("merge");
    // Beta's votes count for Alpha, so Alpha outranks every other topic: the
    // weakest left is Cee, and Alpha keeps its description.
    expect(mergeCalls(f)).toBe(1);
    expect(
      f.calls.filter(
        ({ templateName }) => templateName === "topics:description",
      ),
    ).toHaveLength(0);
    expect(f.service.deleteEntity).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: "alpha" }),
    );
    expect(f.service.deleteEntity).toHaveBeenCalledTimes(2);
    expect(f.entities.has("topic:beta")).toBe(false);
    expect(f.entities.has("topic:cee")).toBe(false);
  });

  it("joins a topic that owns none of its sources to the one owning most, without asking", async () => {
    const f = fixture(8);
    f.addTopic("Bildung");
    f.addTopic("Greek Agon", "greek-agon");
    f.addTopic("Cultural Formation", "cultural-formation");
    const nearestSources: Record<string, [string, number][]> = {
      bildung: [
        ["note-000", 0.1],
        ["note-001", 0.1],
      ],
      "greek-agon": [["note-002", 0.1]],
      "cultural-formation": [
        ["note-002", 0.15],
        ["note-000", 0.2],
        ["note-001", 0.3],
      ],
    };
    f.service.nearestToEntity = mock(async ({ origin, types }) =>
      types.includes("topic")
        ? []
        : (nearestSources[origin.entityId] ?? []).map(
            ([entityId, distance]) => ({
              entityType: "note",
              entityId,
              distance,
            }),
          ),
    );
    await f.run();
    const aliases = f.context.runtimeState.scoped({
      namespace: "topics.aliases",
      schema: z.string(),
    });

    expect(mergeCalls(f)).toBe(0);
    expect(f.entities.has("topic:cultural-formation")).toBe(false);
    expect(f.entities.has("topic:bildung")).toBe(true);
    expect(f.entities.has("topic:greek-agon")).toBe(true);
    expect(await aliases.get("cultural-formation")).toBe("bildung");
  });

  const aliasesOf = (f: Fixture): IRuntimeStateStore<string> =>
    f.context.runtimeState.scoped({
      namespace: "topics.aliases",
      schema: z.string(),
    });

  it("counts the votes for a merged name for the topic that has it again", async () => {
    const f = fixture(8);
    await f.run();
    const [seeded] = await f.store.list();
    if (!seeded) throw new Error("missing vote");
    const votesFor: [string, number][] = [
      ["Architecture", 1],
      ["Architecture", 1],
      ["Cee", 0.8],
      ["Dee", 1],
      ["Eee", 1],
      ["Eff", 1],
      ["Gee", 1],
    ];
    for (const [index, [title, relevanceScore]] of votesFor.entries())
      await f.store.set(`note:note-00${index}`, {
        ...seeded.value,
        contentHash: `hash-${index}`,
        supported: [{ slug: title.toLowerCase(), title, relevanceScore }],
      });
    // Architecture was merged into Systems, which its owner then renamed.
    await aliasesOf(f).set("architecture", "systems");
    f.addTopic("Architecture", "systems");
    for (const title of ["Cee", "Dee", "Eee", "Eff", "Gee"]) f.addTopic(title);

    await f.run("renamed");

    expect(f.entities.has("topic:systems")).toBe(true);
    expect(f.entities.has("topic:cee")).toBe(false);
    expect(f.createdTopics).toEqual([]);
    expect(await aliasesOf(f).get("architecture")).toBeNull();
  });

  it("remembers what a topic was merged into before the topic leaves", async () => {
    const f = fixture(8, { mergeVerdict: "merge" });
    f.addTopic("Bildung");
    f.addTopic("Education");
    neighbours(f, "bildung", "education");
    const remove = f.service.deleteEntity;
    const mergedInto: (string | null)[] = [];
    f.service.deleteEntity = mock(async () => {
      mergedInto.push(await aliasesOf(f).get("education"));
      throw new Error("the worker stopped");
    });

    expect(await f.run().catch((error: unknown) => error)).toHaveProperty(
      "message",
      "the worker stopped",
    );
    expect(mergedInto).toEqual(["bildung"]);

    f.service.deleteEntity = remove;
    await f.run("again");
    expect(f.entities.has("topic:education")).toBe(false);
    expect(await aliasesOf(f).get("education")).toBe("bildung");
  });

  it("keeps the votes for a name another topic also has, when one of the two is merged away", async () => {
    const f = fixture(8, { mergeVerdict: "merge" });
    f.addTopic("Bildung");
    f.addTopic("Education");
    f.addTopic("Education", "schooling");
    neighbours(f, "bildung", "schooling");

    await f.run();

    expect(f.entities.has("topic:schooling")).toBe(false);
    expect(f.entities.has("topic:education")).toBe(true);
    expect(await aliasesOf(f).get("education")).toBeNull();
  });

  it("lets topics chosen under an earlier prompt go once the corpus is re-read", async () => {
    const f = fixture(8, { propose: true });
    f.addTopic("Legacy");
    await f.run();
    expect(f.calls[0]?.prompt).toContain("Current topics:\nLegacy");

    editVotesPrompt(f, "Name each topic in the author's own terms.");
    await f.run("edited");
    // The earlier prompt's topics no longer steer the votes...
    const votes = f.calls.filter(
      ({ templateName }) => templateName === "topics:votes",
    );
    expect(votes.at(-1)?.prompt).not.toContain("Legacy");
    // ...and without support under the current prompt, they leave.
    expect(f.entities.has("topic:legacy")).toBe(false);
    expect(f.entities.has("topic:architecture")).toBe(true);
  });

  it("defers replacing topics until every source has a current vote", async () => {
    const f = fixture(45, { propose: true });
    for (const title of [
      "One",
      "Two",
      "Three",
      "Four",
      "Five",
      "Six",
      "Seven",
      "Eight",
      "Nine",
    ])
      f.addTopic(title);
    await f.run("first");
    await f.run("second");
    // The second job extracts the last five sources before replacing anything.
    expect(f.calls.slice(10).map(({ templateName }) => templateName)).toEqual([
      "topics:votes",
      "topics:votes",
      "topics:description",
    ]);
    expect(f.service.deleteEntity).toHaveBeenCalledTimes(1);
  });

  it("reads sources in pages and loads full content only for prompted sources", async () => {
    const f = fixture(45);
    const reads = spyOn(f.service, "getEntity");
    await f.run();
    expect(f.sourceListLimits.length).toBeGreaterThan(0);
    expect(f.sourceListLimits.every((limit) => limit !== undefined)).toBe(true);
    const sourceReads = reads.mock.calls.filter(
      ([request]) => request.entityType === "note",
    );
    expect(sourceReads).toHaveLength(40);
  });

  it("does not publish evidence that became private during description generation", async () => {
    const f = fixture(1, { propose: true });
    const generate = f.context.ai.generate;
    f.context.ai.generate = async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<T> => {
      const result = await generate(config, schema, signal);
      if (config.templateName === "topics:description") {
        const source = f.entities.get("note:note-000");
        if (!source) throw new Error("missing source");
        f.entities.set("note:note-000", {
          ...source,
          visibility: "restricted",
        });
      }
      return result;
    };
    await f.run();
    expect(f.createdTopics).toEqual([]);
    expect(await f.store.list()).toHaveLength(0);
  });

  it("rescans changes made during extraction and leaves edited sources stale", async () => {
    const f = fixture(1);
    const generate = f.context.ai.generate;
    f.context.ai.generate = async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<T> => {
      const result = await generate(config, schema, signal);
      const source = f.entities.get("note:note-000");
      if (!source) throw new Error("missing source");
      f.entities.set("note:note-000", {
        ...source,
        contentHash: "concurrent-edit",
      });
      return result;
    };
    const result = await f.run();
    expect(result.remaining).toBe(1);
    expect((await f.store.get("note:note-000"))?.contentHash).toBe("hash-0");
    expect(f.context.jobs.enqueue).toHaveBeenCalled();
  });

  it("never mints from a non-mintable role", async () => {
    const f = fixture(2, {
      propose: true,
      config: { sourceRoleOverrides: { note: "supporting" } },
    });
    await f.run();
    expect(f.createdTopics).toEqual([]);
    expect(
      (await f.store.list()).every(({ value }) => value.proposal === null),
    ).toBe(true);
  });
});

describe("topic extraction lease", () => {
  const setup = (): {
    context: EntityPluginContext;
    leases: IRuntimeStateStore<{ owner: string; expiresAt: number }>;
  } => {
    const context = createMockEntityPluginContext();
    return {
      context,
      leases: context.runtimeState.scoped({
        namespace: "topics.extraction",
        schema: z.object({ owner: z.string(), expiresAt: z.number() }),
      }),
    };
  };

  it("takes a free lease and releases it", async () => {
    const { context, leases } = setup();
    const lease = await acquireExtractionLease(context, leases);
    expect(lease).not.toBeNull();
    expect(await leases.get("lease")).toEqual(lease);
    if (lease) await releaseExtractionLease(leases, lease);
    expect(await leases.get("lease")).toBeNull();
    expect(context.jobs.enqueue).not.toHaveBeenCalled();
  });

  it("leaves a held lease alone and enqueues a delayed successor", async () => {
    const { context, leases } = setup();
    const held = { owner: "other-attempt", expiresAt: Date.now() + 60_000 };
    await leases.set("lease", held);
    expect(await acquireExtractionLease(context, leases)).toBeNull();
    expect(await leases.get("lease")).toEqual(held);
    expect(context.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "topics:extract",
        options: expect.objectContaining({ delayMs: 30_000 }),
      }),
    );
  });

  it("takes over an expired lease", async () => {
    const { context, leases } = setup();
    await leases.set("lease", { owner: "dead-worker", expiresAt: 0 });
    const lease = await acquireExtractionLease(context, leases);
    if (!lease) throw new Error("expired lease was not taken over");
    expect(lease.owner).not.toBe("dead-worker");
    expect(await leases.get("lease")).toEqual(lease);
    expect(context.jobs.enqueue).not.toHaveBeenCalled();
  });

  it("does not run an already queued extraction while paused", async () => {
    const { context, leases } = setup();
    const job = rankedTopicExtractionJob(
      context,
      topicsPluginConfigSchema.parse({}),
      createSilentLogger(),
      async () => false,
    );
    expect(
      await job.process({
        input: {},
        jobId: "held",
        progress: createMockProgressReporter(),
        signal: new AbortController().signal,
      }),
    ).toEqual({ calls: 0, remaining: 0 });
    expect(await leases.get("lease")).toBeNull();
    expect(context.jobs.enqueue).not.toHaveBeenCalled();
  });
  it("leaves a job woken during a run queued until that run ends", () => {
    // Claimed while the run holds the lease, it would defer the next run by
    // the held-lease delay instead of following the run as it ends.
    const handler = rankedTopicExtractionJob(
      setup().context,
      topicsPluginConfigSchema.parse({}),
      createSilentLogger(),
      async () => true,
    );
    expect(handler.exclusive).toBe(true);
  });

  it("does not release a lease another worker took over", async () => {
    const { context, leases } = setup();
    const lease = await acquireExtractionLease(context, leases);
    if (!lease) throw new Error("lease not acquired");
    const successor = { owner: "successor", expiresAt: Date.now() + 60_000 };
    await leases.set("lease", successor);
    await releaseExtractionLease(leases, lease);
    expect(await leases.get("lease")).toEqual(successor);
  });
});
