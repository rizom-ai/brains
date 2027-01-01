import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createSkillContent,
  derivedSkillPackage,
} from "@brains/agent-discovery";
import type { AIGenerationSchema } from "@brains/ai-service";
import { MigrationManager } from "@brains/app";
import { derivedSwotPackage } from "@brains/assessment";
import blogPackage from "@brains/blog";
import { Shell } from "@brains/core";
import type { BaseEntity, ContentVisibility } from "@brains/entity-service";
import { OperationContext } from "@brains/operation-context";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import seriesPackage from "@brains/series";
import socialMediaPackage from "@brains/social-media";
import { waitUntil } from "@brains/test-utils";
import topicsPackage from "@brains/topics";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import {
  MOCK_LOAD_API_KEY,
  MOCK_LOAD_MODEL,
  MockLoadAIService,
  MockLoadEmbeddingService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * Deriving again never undoes what a person did: an entry somebody made, or
 * changed last, keeps its words and its audience when what it is derived
 * from changes. Run as a brain runs it, with the real types, rules, store
 * and queue, and a model that answers with new words each time.
 */

const SETTLE = { timeoutMs: 15_000, intervalMs: 25 };
const TEST_TIMEOUT_MS = 40_000;

const NO_USAGE = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

interface SavedEntry {
  id: string;
  entityType: string;
  content: string;
  metadata?: Record<string, unknown>;
  visibility?: ContentVisibility;
}

interface RunningBrain {
  service: ReturnType<Shell["getEntityService"]>;
  ai: WordingAIService;
  /** An entry as its owner reads it. */
  stored(entityType: string, id: string): Promise<BaseEntity | null>;
  /** Save a new entry, and wait until everything derived from it is. */
  save(entry: SavedEntry): Promise<void>;
  /** Change a stored entry as its owner does, and wait as above. */
  change(
    entityType: string,
    id: string,
    fields: Partial<Pick<BaseEntity, "content" | "visibility">>,
  ): Promise<BaseEntity>;
}

/** A model that words everything anew, and counts what it was asked for. */
class WordingAIService extends MockLoadAIService {
  readonly asked: Record<string, number> = {};

  override async generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{ object: T; usage: typeof NO_USAGE }> {
    const item = {
      theme: "t",
      evidence: "e",
      action: "a",
      sourceTheme: "t",
      detail: null,
    };
    const answers: Record<string, (words: string) => unknown> = {
      skill: (words) => ({
        skills: [
          {
            name: "Consulting",
            description: words,
            tags: ["consulting"],
            examples: ["Help me"],
          },
        ],
      }),
      swot: (words) => ({
        strengths: [{ ...item, title: words }],
        weaknesses: [],
        opportunities: [],
        threats: [],
      }),
      social: (words) => ({ title: words, content: words }),
      series: (words) => ({ description: words }),
    };
    const answered = Object.entries(answers).flatMap(([kind, answer]) => {
      const words = `AI words ${(this.asked[kind] ?? 0) + 1}`;
      const parsed = schema.safeParse(answer(words));
      return parsed.success ? [{ kind, object: parsed.data }] : [];
    })[0];
    if (!answered)
      return super.generateObject(systemPrompt, userPrompt, schema, signal);
    this.asked[answered.kind] = (this.asked[answered.kind] ?? 0) + 1;
    return {
      object: answered.object,
      usage: NO_USAGE,
    };
  }
}

type PackageDefinition = Parameters<
  typeof instantiatePluginPackageDefinition
>[0];

const installed = (
  definition: PackageDefinition,
  name: string,
  binding: Parameters<typeof instantiatePluginPackageDefinition>[3],
  config: Record<string, unknown> = {},
): Plugin[] =>
  instantiatePluginPackageDefinition(
    definition,
    config,
    { name: `@brains/${name}`, version: "0.0.0-test" },
    binding,
  );

describe("an entry a person made or changed", () => {
  let shell: Shell | undefined;
  let tempRoot: string | undefined;

  afterEach(async () => {
    await shell?.shutdown();
    shell = undefined;
    if (tempRoot) await rm(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
    ConsoleLogger.resetInstance();
  });

  async function boot(plugins: Plugin[]): Promise<RunningBrain> {
    tempRoot = await mkdtemp(join(tmpdir(), "derived-person-writes-"));
    const logger = ConsoleLogger.getInstance({ level: LogLevel.NONE });
    const url = (name: string): string => `file:${join(tempRoot ?? "", name)}`;
    await new MigrationManager(logger).runAllMigrations({
      database: url("brain.db"),
      jobQueueDatabase: url("jobs.db"),
      conversationDatabase: url("conversations.db"),
      runtimeStateDatabase: url("runtime-state.db"),
    });
    const tracker = new MockLoadTracker();
    const ai = new WordingAIService(tracker, { delayMs: 0 });
    const booted = Shell.createFresh(
      {
        name: "Derived entries",
        version: "0.0.0-test",
        plugins,
        permissions: {},
        spaces: [],
        database: { url: url("brain.db") },
        jobQueueDatabase: { url: url("jobs.db") },
        conversationDatabase: { url: url("conversations.db") },
        runtimeStateDatabase: { url: url("runtime-state.db") },
        embeddingDatabase: { url: url("embeddings.db") },
        dataDir: join(tempRoot, "brain-data"),
        ai: {
          providerKeys: { openai: MOCK_LOAD_API_KEY },
          model: MOCK_LOAD_MODEL,
        },
        embedding: { enabled: false },
        logging: { level: "error", context: "derived-person-writes" },
      },
      {
        logger,
        aiService: ai,
        embeddingService: new MockLoadEmbeddingService(tracker, {
          delayMs: 0,
          dimensions: 1536,
        }),
        operationContext: OperationContext.createFresh(),
      },
    );
    shell = booted;
    await booted.initialize();
    const service = booted.getEntityService();
    const queue = booted.getJobQueueService();
    const projections = service.getProjectionStore();
    const settled = (): Promise<void> =>
      waitUntil(
        async () =>
          (await projections.listPendingInputs()).length === 0 &&
          (await projections.getActiveWave()) === null &&
          (await queue.getActiveJobs()).length === 0,
        "everything derived to settle",
        SETTLE,
      );
    const stored = (
      entityType: string,
      id: string,
    ): Promise<BaseEntity | null> =>
      service.getEntity({ entityType, id, visibilityScope: "restricted" });
    await settled();
    return {
      service,
      ai,
      stored,
      save: async (entry): Promise<void> => {
        await service.createEntity({
          entity: { metadata: {}, visibility: "public", ...entry },
        });
        await settled();
      },
      change: async (entityType, id, fields): Promise<BaseEntity> => {
        const entity = await stored(entityType, id);
        if (!entity) throw new Error(`No ${entityType} ${id}`);
        await service.updateEntity({ entity: { ...entity, ...fields } });
        await settled();
        const changed = await stored(entityType, id);
        if (!changed) throw new Error(`No ${entityType} ${id} any more`);
        return changed;
      },
    };
  }

  const blog = installed(blogPackage, "blog", { pluginId: "blog" });
  const series = installed(seriesPackage, "series", { pluginId: "series" });

  function post(
    id: string,
    fields: {
      series?: string;
      status?: string;
      visibility?: ContentVisibility;
    },
  ): SavedEntry {
    return {
      id,
      entityType: "post",
      content: `The text of ${id}.`,
      visibility: fields.visibility ?? "public",
      metadata: {
        title: id,
        slug: id,
        status: fields.status ?? "draft",
        excerpt: `About ${id}`,
        author: "A",
        ...(fields.series && { series: [fields.series] }),
      },
    };
  }

  it(
    "stays private with its own words when it is a series another post joins",
    async () => {
      const brain = await boot([...blog, ...series]);
      await brain.save(post("one", { series: "Systems" }));
      expect(await brain.stored("series", "systems")).toMatchObject({
        visibility: "public",
      });

      const own = await brain.change("series", "systems", {
        visibility: "restricted",
        content: "## Description\n\nPrivate words of the owner.\n",
      });
      await brain.save(post("two", { series: "Systems" }));

      expect(await brain.stored("series", "systems")).toEqual(own);
      expect(own).toMatchObject({
        visibility: "restricted",
        content: expect.stringContaining("Private words of the owner."),
      });
      expect(
        await brain.service.getEntity({ entityType: "series", id: "systems" }),
      ).toBeNull();
      expect(brain.ai.asked["series"]).toBe(1);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays when it is a private series of private posts alone",
    async () => {
      const brain = await boot([...blog, ...series]);
      await brain.save(post("one", { series: "Systems" }));
      await brain.change("series", "systems", { visibility: "restricted" });
      const own = await brain.stored("series", "systems");
      await brain.change("post", "one", { visibility: "restricted" });
      await brain.save(post("unrelated", {}));

      expect(own).not.toBeNull();
      expect(await brain.stored("series", "systems")).toEqual(own);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays as it is when it is a skill of one's own, or a SWOT made private",
    async () => {
      const brain = await boot([
        ...installed(
          topicsPackage,
          "topics",
          { pluginId: "topics" },
          {
            enableAutoExtraction: false,
          },
        ),
        ...installed(derivedSkillPackage, "agent-discovery", {
          pluginId: "skill",
          ownedTypePluginId: "skill-entity",
        }),
        ...installed(derivedSwotPackage, "assessment", { pluginId: "swot" }),
      ]);
      const skill = {
        name: "Consulting",
        description: "Only for the Ministry.",
        tags: ["x"],
        examples: ["ask"],
      };
      await brain.save({
        id: "consulting",
        entityType: "skill",
        visibility: "restricted",
        content: createSkillContent(skill),
        metadata: skill,
      });
      const own = await brain.stored("skill", "consulting");
      const topic = (id: string): SavedEntry => ({
        id,
        entityType: "topic",
        content: `---\ntitle: ${id}\n---\nAbout ${id}`,
      });

      await brain.save(topic("finance"));
      expect(await brain.stored("skill", "consulting")).toEqual(own);
      expect(brain.ai.asked["skill"]).toBe(1);

      const publicSkill = (id: string, name: string): SavedEntry => ({
        id,
        entityType: "skill",
        content: createSkillContent({ ...skill, name }),
        metadata: { ...skill, name },
      });
      await brain.save(publicSkill("research", "Research"));
      const hidden = await brain.change("swot", "swot", {
        visibility: "restricted",
      });
      const assessments = brain.ai.asked["swot"];
      expect(assessments).toBeGreaterThan(0);
      await brain.save(publicSkill("writing", "Writing"));

      expect(await brain.stored("swot", "swot")).toEqual(hidden);
      expect(hidden.visibility).toBe("restricted");
      // Nor is the model paid for an assessment nobody keeps.
      expect(brain.ai.asked["swot"]).toBe(assessments ?? 0);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    "stays private with its own words when it is a social post",
    async () => {
      const brain = await boot([
        ...blog,
        ...installed(
          socialMediaPackage,
          "social-media",
          { pluginId: "social-media" },
          { autoGenerateOnBlogPublish: true },
        ),
      ]);
      await brain.save(post("one", { status: "queued" }));
      const own = await brain.change("social-post", "linkedin-one", {
        visibility: "restricted",
        content: "My own words, not for the public yet.",
      });
      await brain.save(post("two", {}));

      expect(await brain.stored("social-post", "linkedin-one")).toEqual(own);
      expect(brain.ai.asked["social"]).toBe(1);
    },
    TEST_TIMEOUT_MS,
  );
});
