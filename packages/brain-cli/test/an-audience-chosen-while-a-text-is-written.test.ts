import { afterAll, beforeAll, expect, test } from "bun:test";
import type { AIGenerationSchema } from "@brains/ai-service";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { ContentVisibility } from "@brains/contracts";
import type { ShellDependencies } from "@brains/core";
import type { BaseEntity, IEntityService } from "@brains/entity-service";
import type { ToolContext } from "@brains/plugins";
import {
  createMockProgressReporter,
  createTestDirectory,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * Who may read an entry is whoever a person chose, also when they chose it
 * while the brain was still writing its text: on one whole brain.
 */

const WRITTEN = {
  title: "Share the harbor",
  content: "Read how it was built.",
};
/** A model that is still writing while something else happens. */
class SlowWriter extends MockLoadAIService {
  meanwhile: (() => Promise<void>) | undefined;

  override async generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): ReturnType<typeof MockLoadAIService.prototype.generateObject<T>> {
    const written = schema.safeParse(WRITTEN);
    if (!written.success || !this.meanwhile)
      return super.generateObject(systemPrompt, userPrompt, schema, signal);
    await this.meanwhile();
    return {
      object: written.data,
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    };
  }
}

const writer = new SlowWriter(new MockLoadTracker(), { delayMs: 0 });
let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let service: IEntityService;
let admin: ToolContext;

async function socialPost(id: string): Promise<BaseEntity> {
  const entity = await service.getEntity({
    entityType: "social-post",
    id,
    visibilityScope: "restricted",
  });
  if (!entity) throw new Error(`No social post ${id}`);
  return entity;
}

/** A post anyone may read, unless it says otherwise. */
async function post(id: string, visibility: ContentVisibility): Promise<void> {
  await service.createEntityFromMarkdown({
    input: {
      entityType: "post",
      id,
      markdown: `---\ntitle: ${id}\nslug: ${id}\nstatus: draft\nexcerpt: A harbor\nauthor: Alex\nvisibility: ${visibility}\n---\nHow ${id} was built.\n`,
    },
  });
}

/** Ask for a social post from a post, as an Admin does, and hand back the
 * entry that waits for its text with the job that is to write it. */
async function asked(
  from: string,
): Promise<{ id: string; write: () => Promise<unknown> }> {
  const tool = app
    .getShell()
    .getMCPService()
    .listTools()
    .find((one) => one.tool.name === "system_generate")?.tool;
  const proposal = z
    .looseObject({ args: z.record(z.string(), z.unknown()) })
    .parse(
      await tool?.handler(
        {
          operation: {
            kind: "prompt-from-source",
            entityType: "social-post",
            source: { entityType: "post", entityId: from },
            prompt: `Share ${from}`,
          },
        },
        admin,
      ),
    );
  const { data } = z
    .looseObject({
      data: z.looseObject({ entityId: z.string(), jobId: z.string() }),
    })
    .parse(await tool?.handler(proposal.args, admin));
  const queue = app.getShell().getJobQueueService();
  const job = await queue.getStatus(data.jobId);
  const handler = queue.getHandler("social-post:generation");
  if (!job || !handler) throw new Error("No generation was queued");
  return {
    id: data.entityId,
    write: () =>
      handler.process(
        handler.validateAndParse(JSON.parse(job.data)),
        job.id,
        createMockProgressReporter(),
        new AbortController().signal,
      ),
  };
}

/** Choose who may read an entry, as its owner does. */
async function choose(
  id: string,
  audience: Readonly<{
    visibility: ContentVisibility;
    groups?: readonly string[];
  }>,
): Promise<void> {
  await service.updateEntity({
    entity: {
      ...(await socialPost(id)),
      visibility: audience.visibility,
      groups: [...(audience.groups ?? [])],
    },
  });
}

beforeAll(async () => {
  directory = await createTestDirectory();
  const brain = (services?: ShellDependencies): App =>
    createFullPresetApp(
      directory.dir,
      undefined,
      (config) => ({
        ...config,
        // Searched by its words: no model is asked for a vector.
        shellConfig: { ...config.shellConfig, embedding: { enabled: false } },
      }),
      services,
    );
  // An app given a shell leaves its databases to whoever made the shell.
  await brain().migrate();
  app = brain({ aiService: writer });
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  service = app.getShell().getEntityService();
  const { userId } = await authServiceOf(
    app.getShell().getAuthRegistry(),
  ).createUser({ displayName: "Ada", role: "admin", status: "active" });
  admin = {
    interfaceType: "mcp",
    actor: { kind: "user", userId },
    userPermissionLevel: "admin",
  };
}, 60_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
}, 30_000);

test.each([
  ["made private", { visibility: "restricted" }],
  ["kept for a group", { visibility: "restricted", groups: ["Board"] }],
  ["shared with the team", { visibility: "shared" }],
] as const)(
  "an entry %s while its text is written stays so",
  async (_how, audience) => {
    const from = `harbor-${audience.visibility}-${"groups" in audience}`;
    await post(from, "public");
    const { id, write } = await asked(from);
    expect((await socialPost(id)).visibility).toBe("public");
    writer.meanwhile = (): Promise<void> => choose(id, audience);

    expect(await write()).toMatchObject({ success: true });

    expect(await socialPost(id)).toMatchObject({
      content: WRITTEN.content,
      ...audience,
    });
  },
);

test("an entry made public while its text is written stays public", async () => {
  await post("bridge", "public");
  const { id, write } = await asked("bridge");
  await choose(id, { visibility: "restricted" });
  writer.meanwhile = (): Promise<void> => choose(id, { visibility: "public" });

  expect(await write()).toMatchObject({ success: true });

  expect(await socialPost(id)).toMatchObject({
    content: WRITTEN.content,
    visibility: "public",
  });
});

test("a text from a private entry is no more public than it, also in an entry opened meanwhile", async () => {
  await post("cellar", "restricted");
  const { id, write } = await asked("cellar");
  await choose(id, { visibility: "restricted" });
  writer.meanwhile = (): Promise<void> => choose(id, { visibility: "public" });

  expect(await write()).toMatchObject({ success: true });

  expect((await socialPost(id)).visibility).toBe("restricted");
});
