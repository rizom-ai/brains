import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import {
  createMockShell,
  createServicePluginContext,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { ProviderRegistry } from "../src/provider-registry";
import { PublishExecutor } from "../src/publish-executor";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const BODY =
  "Look:\n\n![The workshop](entity://image/workshop)\n\n![A letter](entity://image/letter)";

/** Real storage: only there does an ordinary read put a picture's bytes in the text. */
describe("a post whose text shows pictures", () => {
  let root: string;
  let service: EntityService;

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "publish-pictures-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "social-post",
      baseEntitySchema,
      createTestEntityAdapter("social-post", { hasBody: true }),
    );
    registry.registerEntityType(
      "image",
      baseEntitySchema,
      createTestEntityAdapter("image", { hasBody: true }),
      { binaryStorage: "asset" },
    );
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${root}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    for (const [id, visibility] of [
      ["workshop", "public"],
      ["letter", "restricted"],
    ] as const)
      await service.createEntity({
        entity: {
          id,
          entityType: "image",
          content: PNG,
          metadata: {},
          visibility,
        },
      });
    await service.createEntity({
      entity: {
        id: "city",
        entityType: "social-post",
        content: BODY,
        metadata: { status: "draft", title: "City", slug: "city" },
        visibility: "public",
      },
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  /** Publishes it: what the provider was handed, and what is stored after. */
  async function published(
    answer: () => Promise<{ id: string }>,
  ): Promise<{ sent: string[]; stored: unknown; status: unknown }> {
    const sent: string[] = [];
    const providerRegistry = ProviderRegistry.createFresh();
    providerRegistry.register("social-post", {
      name: "elsewhere",
      publish: async (content) => {
        sent.push(content);
        return answer();
      },
    });
    const context = createServicePluginContext(
      createMockShell(),
      "content-pipeline",
    );
    await new PublishExecutor({
      context: { ...context, entityService: service },
      providerRegistry,
    }).publish({ entityType: "social-post", id: "city" });
    const stored = await service.getEntityRaw({
      entityType: "social-post",
      id: "city",
    });
    return {
      sent,
      stored: stored?.content.trimEnd(),
      status: stored?.metadata["status"],
    };
  }

  it("is sent and kept as written, and not with their bytes", async () => {
    expect(await published(async () => ({ id: "1" }))).toEqual({
      sent: [BODY],
      stored: BODY,
      status: "published",
    });
  });

  it("is kept as written when it may not have gone out", async () => {
    const { stored } = await published(async () => {
      throw new Error("No answer");
    });
    expect(stored).toBe(BODY);
  });
});
