import { afterEach, describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import {
  EntityRegistry,
  EntityService,
  type IEntityService,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { paperstagePiecePackage } from "../src";

/** A drawing on flat green with one red block on it, as the model sends it. */
function greenDrawing(): string {
  const png = new PNG({ width: 16, height: 16 });
  png.data = Buffer.from(
    Array.from({ length: 256 }, (_, index) => {
      const x = index % 16;
      const y = Math.floor(index / 16);
      const inside = x >= 4 && x < 10 && y >= 5 && y < 9;
      return inside ? [200, 40, 30, 255] : [0, 255, 0, 255];
    }).flat(),
  );
  return PNG.sync.write(png).toString("base64");
}

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});

async function drawing(options: {
  canGenerate?: boolean;
  generate?: (prompt: string) => Promise<string>;
}): Promise<{
  run: (data: unknown) => Promise<unknown>;
  stored: (id: string) => ReturnType<IEntityService["getEntityRaw"]>;
  bytes: (id: string) => Promise<Uint8Array>;
  prompts: string[];
}> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const plugins = instantiatePluginPackageDefinition(
    paperstagePiecePackage,
    {},
    { name: "@brains/paperstage", version: "0.0.0-test" },
    { pluginId: "paperstage-piece" },
  );
  for (const plugin of plugins) {
    if (isDeclaredEntityType(plugin))
      registry.registerEntityType(
        plugin.entityType,
        plugin.schema,
        plugin.adapter,
        {
          binaryStorage: "asset",
          fullTextSearchable: false,
        },
      );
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
  cleanups.push(async () => {
    service.close();
    await directory.cleanup();
  });
  const shell = createMockShell({
    logger,
    entityService: service,
    dataDir: directory.dir,
  });
  const prompts: string[] = [];
  shell.canGenerateImages = (): boolean => options.canGenerate ?? true;
  shell.generateImage = async (
    prompt: string,
  ): Promise<{ base64: string; dataUrl: string }> => {
    prompts.push(prompt);
    const base64 = await (
      options.generate ?? (async (): Promise<string> => greenDrawing())
    )(prompt);
    return { base64, dataUrl: `data:image/png;base64,${base64}` };
  };
  for (const plugin of plugins) await plugin.register(shell);
  const reporter = CallbackProgressReporter.from(async (): Promise<void> => {});
  if (!reporter) throw new Error("No reporter");
  return {
    prompts,
    async run(data): Promise<unknown> {
      const job = shell
        .getJobQueueService()
        .getHandler("paperstage-piece:draw");
      if (!job) throw new Error("No draw job");
      const parsed = job.validateAndParse(data);
      if (parsed === null) throw new Error("Invalid draw input");
      return job.process(
        parsed,
        "job-1",
        reporter,
        new AbortController().signal,
      );
    },
    stored: (id): ReturnType<IEntityService["getEntityRaw"]> =>
      service.getEntityRaw({
        entityType: "paperstage-piece",
        id,
        visibilityScope: "public",
      }),
    async bytes(id): Promise<Uint8Array> {
      const record = await service.getEntityRaw({
        entityType: "paperstage-piece",
        id,
        visibilityScope: "public",
      });
      if (!record) throw new Error("No piece");
      const { assetRefSchema } = await import("@brains/entity-service");
      return service.readAsset(assetRefSchema.parse(record.content));
    },
  };
}

const INPUT = {
  id: "drawn-a1b2c3d4e5f6",
  prompt: "a lighthouse in a storm",
  stage: "riso",
};

describe("drawing a piece", () => {
  it("draws in the stage's style and saves the cut-out, public, as WebP", async () => {
    const draw = await drawing({});
    await draw.run(INPUT);
    expect(draw.prompts[0]).toContain("risograph");
    expect(draw.prompts[0]).toContain("a lighthouse in a storm");
    const stored = await draw.stored(INPUT.id);
    expect(stored?.visibility).toBe("public");
    expect(stored?.metadata).toMatchObject({
      prompt: "a lighthouse in a storm",
      stage: "riso",
      mediaType: "image/webp",
      format: "webp",
      width: 6,
      height: 4,
    });
    const bytes = await draw.bytes(INPUT.id);
    expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe("WEBP");
  });

  it("fails, and saves nothing, when the brain has no image model", async () => {
    const draw = await drawing({ canGenerate: false });
    expect(draw.run(INPUT)).rejects.toThrow("Drawing is not available");
    expect(await draw.stored(INPUT.id)).toBeNull();
  });

  it("fails, and saves nothing, when the picture holds only the ground", async () => {
    const empty = new PNG({ width: 4, height: 4 });
    empty.data = Buffer.from(
      Array.from({ length: 16 }, () => [0, 255, 0, 255]).flat(),
    );
    const draw = await drawing({
      generate: async (): Promise<string> =>
        PNG.sync.write(empty).toString("base64"),
    });
    expect(draw.run(INPUT)).rejects.toThrow("nothing was drawn");
    expect(await draw.stored(INPUT.id)).toBeNull();
  });
});
