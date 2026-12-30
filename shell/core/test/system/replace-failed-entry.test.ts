import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  EntityRegistry,
  EntityService,
  failedGeneration,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  expectConfirmationArgs,
  expectToolConfirmation,
  expectToolError,
} from "@brains/mcp-service/test";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import type { SystemServices } from "../../src/system/types";
import { createMockSystemServices } from "./mock-services";

/**
 * What a create or a generation may put itself in place of: only a
 * placeholder the brain made that failed and that nobody wrote to since. The
 * store proves it, so these run on the real one. Every id counts as named in
 * a chat, as the one in which somebody asks again names it.
 */

const issue = defineEntity({
  type: "issue",
  purpose: "An issue that is sent to its readers.",
  metadata: z.object({
    title: z.string(),
    status: z.string().default("draft"),
    error: z.string().optional(),
  }),
  stub: ({ title }) => ({
    content: "",
    metadata: { title, status: "generating" },
  }),
});

const id = "autumn-letter";
const title = "Autumn letter";
const text = "Dear readers, the leaves are down.";
const target = {
  entityType: "issue",
  id,
  visibilityScope: "restricted",
} as const;

let service: EntityService;
let registry: EntityRegistry;
let services: SystemServices;
let tools: Tool[];
let close: () => Promise<void>;

beforeEach(async () => {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  registry = EntityRegistry.createFresh(logger);
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "issues", entities: [issue] }),
    {},
    { name: "@fixture/issues", version: "0.1.0" },
  )) {
    if (!isDeclaredEntityType(plugin)) throw new Error("No entity plugin");
    registry.registerEntityType(
      plugin.entityType,
      plugin.schema,
      plugin.adapter,
    );
  }
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    reserveChatArtifact: async () => null,
    embeddingsEnabled: false,
    embeddingService: {
      identity: { model: "test:none", dimensions: 1536, promptRevision: 0 },
      embedQuery: async () => {
        throw new Error("Unexpected embedding");
      },
      embedDocuments: async () => {
        throw new Error("Unexpected embedding");
      },
    },
  });
  await service.initialize();
  services = createMockSystemServices({
    entityRegistry: registry,
    entityService: service,
  });
  services.conversationService.mentionsArtifact = async (): Promise<boolean> =>
    true;
  tools = createSystemTools(services);
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
});

afterEach(() => close());

async function read(): Promise<BaseEntity> {
  const entity = await service.getEntity({
    ...target,
    visibilityScope: "restricted",
  });
  if (!entity) throw new Error("The entry is gone");
  return entity;
}

/** An issue somebody wrote, whose sending failed. */
async function unsentIssue(): Promise<void> {
  await service.createEntity({
    entity: {
      entityType: "issue",
      id,
      content: text,
      metadata: { title, status: "queued" },
    },
  });
  const entity = await read();
  await service.updateEntity({
    entity: {
      ...entity,
      metadata: { ...entity.metadata, status: "failed", error: "No provider" },
    },
  });
}

/** The brain's own placeholder, whose writing failed. */
async function failedPlaceholder(): Promise<void> {
  await service.createEntity({
    entity: {
      entityType: "issue",
      id,
      content: "",
      metadata: { title, status: "generating" },
    },
    options: { generationStub: "generation" },
  });
  const failed = failedGeneration(
    await read(),
    "The model did not answer",
    registry.getAdapter("issue"),
  );
  if (!failed) throw new Error("Not waiting");
  await service.updateEntity({
    entity: failed,
    options: { generationFailure: true },
  });
}

const requests = {
  system_create: {
    entityType: "issue",
    title,
    source: { kind: "text", content: "Another letter." },
  },
  system_generate: {
    operation: {
      kind: "prompt",
      entityType: "issue",
      title,
      prompt: "Write the autumn letter",
    },
  },
};

const asks = (["system_create", "system_generate"] as const).flatMap((name) =>
  ["matrix", "mcp"].map((surface) => [name, surface] as const),
);

function call(
  name: keyof typeof requests,
  interfaceType: string,
  input: Record<string, unknown> = requests[name],
): Promise<ToolResponse> {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`${name} not found`);
  const context: ToolContext = {
    interfaceType,
    actor: { kind: "user", userId: "admin" },
    userPermissionLevel: "admin",
  };
  return tool.handler(input, context);
}

describe("a failed entry at the id a new one takes", () => {
  it.each(asks)(
    "%s over %s keeps an entry somebody wrote whose sending failed",
    async (name, surface) => {
      await unsentIssue();

      const answer = await call(name, surface);

      expect(expectToolError(answer).error).toContain("use system_update");
      expect((await read()).content).toContain(text);
    },
  );

  it.each(asks)(
    "%s over %s replaces the brain's empty placeholder, named in the chat as it is",
    async (name, surface) => {
      await failedPlaceholder();

      const asked = await call(name, surface);
      expect(expectToolConfirmation(asked).preview).toContain(
        `Replaces: failed issue "${id}"`,
      );
      const answer = await call(name, surface, expectConfirmationArgs(asked));

      expect(answer).toMatchObject({ success: true, data: { entityId: id } });
      expect((await read()).metadata["status"]).not.toBe("failed");
    },
  );

  it.each(asks)(
    "%s over %s keeps a placeholder somebody wrote in after it was asked for",
    async (name, surface) => {
      await failedPlaceholder();
      const asked = await call(name, surface);
      const args = expectConfirmationArgs(asked);
      await service.updateEntity({
        entity: { ...(await read()), content: text },
      });

      const answer = await call(name, surface, args);

      expect(expectToolError(answer).error).toContain("use system_update");
      expect((await read()).content).toContain(text);
    },
  );
});

describe("a generation whose job the queue refuses", () => {
  /** Ask for the letter while the queue takes nothing, after `meanwhile`. */
  async function generate(
    meanwhile: () => Promise<unknown> = async () => undefined,
  ): Promise<ToolResponse> {
    services.jobs.enqueue = async (): Promise<string> => {
      await meanwhile();
      throw new Error("The queue is full");
    };
    const asked = await call("system_generate", "mcp");
    return call("system_generate", "mcp", expectConfirmationArgs(asked));
  }

  it("takes its empty placeholder back", async () => {
    expect(expectToolError(await generate()).error).toBe("The queue is full");

    expect(await service.getEntity(target)).toBeNull();
  });

  it("keeps what somebody wrote in it in the meantime, as their own draft", async () => {
    const answer = await generate(async () =>
      service.updateEntity({ entity: { ...(await read()), content: text } }),
    );

    expect(expectToolError(answer).error).toBe("The queue is full");
    expect(await read()).toMatchObject({
      content: expect.stringContaining(text),
      metadata: { status: "draft" },
    });
    expect((await read()).metadata).not.toHaveProperty("error");
  });
});
