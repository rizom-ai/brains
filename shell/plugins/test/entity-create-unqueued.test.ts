import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  type BaseEntity,
  type CreateInput,
  type CreateResult,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type EntityCreateRoute,
} from "../src";
import { isDeclaredEntityType } from "../src/test/declared-entity-type";
import { createMockShell, type MockShell } from "../src/test/mock-shell";

/**
 * A create that wrote its placeholder and then could not queue the job that
 * fills it, on the brain's own entity store: only the store can prove that a
 * placeholder is still the empty one the create wrote.
 */

const written: EntityCreateRoute = {
  resolve: async ({ input }) => ({
    create: {
      id: "harvest",
      content: input.content ?? "",
      metadata: { title: "Harvest", status: "generating" },
    },
    delegate: { job: "generation", input: {} },
  }),
};

const memo = defineEntity({
  type: "memo",
  purpose: "A memo.",
  metadata: z.object({
    title: z.string(),
    status: z.string().default("draft"),
    error: z.string().optional(),
  }),
  create: { fromPrompt: written, fromContent: written },
  generation: {
    input: z.object({}),
    generate: async () => ({
      success: true,
      id: "harvest",
      body: "Generated",
      metadata: { title: "Harvest", status: "draft" },
    }),
  },
});

const target = {
  entityType: "memo",
  id: "harvest",
  visibilityScope: "restricted",
} as const;

let shell: MockShell;
let service: EntityService;
let close: () => Promise<void>;

beforeEach(async () => {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const plugins = instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "memos", entities: [memo] }),
    {},
    { name: "@fixture/memos", version: "0.1.0" },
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
  service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  await service.initialize();
  shell = createMockShell({
    logger,
    entityService: service,
    resolvePrincipal: async () => ({
      userId: "admin",
      permissionLevel: "admin",
    }),
  });
  for (const plugin of plugins) await plugin.register(shell);
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
});

afterEach(() => close());

/** Ask for a memo while the queue takes nothing, after `meanwhile`. */
async function create(
  request: Pick<CreateInput, "prompt" | "content">,
  meanwhile: () => Promise<unknown> = async () => undefined,
): Promise<CreateResult> {
  spyOn(shell.getJobQueueService(), "enqueue").mockImplementation(async () => {
    await meanwhile();
    throw new Error("The queue is full");
  });
  const route = shell.getEntityRegistry().getCreateInterceptor("memo");
  if (!route) throw new Error("No create route");
  const answer = await route(
    { entityType: "memo", ...request },
    {
      interfaceType: "web-chat",
      actor: { kind: "user", userId: "admin" },
      userPermissionLevel: "admin",
    },
  );
  if (answer.kind !== "handled") throw new Error("Not handled");
  return answer.result;
}

async function stored(): Promise<BaseEntity | null> {
  return service.getEntity(target);
}

const prompt = { prompt: "Write about the harvest" };
const refused: CreateResult = { success: false, error: "The queue is full" };

describe("a create whose job the queue refuses", () => {
  it("takes its empty placeholder back", async () => {
    expect(await create(prompt)).toEqual(refused);

    expect(await stored()).toBeNull();
  });

  it("keeps what somebody wrote in it in the meantime, as their own draft", async () => {
    const answer = await create(prompt, async () => {
      const entity = await stored();
      if (!entity) throw new Error("No placeholder");
      await service.updateEntity({
        entity: { ...entity, content: "Typed in by hand." },
      });
    });

    expect(answer).toEqual(refused);
    expect(await stored()).toMatchObject({
      content: "Typed in by hand.",
      metadata: { title: "Harvest", status: "draft" },
    });
    expect((await stored())?.metadata).not.toHaveProperty("error");
  });

  it("leaves alone what somebody finished in the meantime", async () => {
    await create(prompt, async () => {
      const entity = await stored();
      if (!entity) throw new Error("No placeholder");
      await service.updateEntity({
        entity: {
          ...entity,
          content: "Finished by hand.",
          metadata: { ...entity.metadata, status: "draft" },
        },
      });
    });

    expect(await stored()).toMatchObject({
      content: "Finished by hand.",
      metadata: { status: "draft" },
    });
  });

  it("keeps a placeholder that holds the text it was given", async () => {
    expect(await create({ content: "The apples are in." })).toEqual(refused);

    expect(await stored()).toMatchObject({
      content: "The apples are in.",
      metadata: { status: "failed", error: "The queue is full" },
    });
  });
});
