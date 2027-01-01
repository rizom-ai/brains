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
import { spendSettledChannel } from "@brains/contracts";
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
  costMicroUsd?: number;
}): Promise<{
  settled: unknown[];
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
  ): Promise<{ base64: string; dataUrl: string; costMicroUsd?: number }> => {
    prompts.push(prompt);
    const base64 = await (
      options.generate ?? (async (): Promise<string> => greenDrawing())
    )(prompt);
    return {
      base64,
      dataUrl: `data:image/png;base64,${base64}`,
      ...(options.costMicroUsd !== undefined && {
        costMicroUsd: options.costMicroUsd,
      }),
    };
  };
  const settled: unknown[] = [];
  shell.getMessageBus().subscribe(spendSettledChannel.name, async (message) => {
    settled.push(message.payload);
    return { success: true };
  });
  for (const plugin of plugins) await plugin.register(shell);
  const reporter = CallbackProgressReporter.from(async (): Promise<void> => {});
  if (!reporter) throw new Error("No reporter");
  return {
    settled,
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
  it("draws in the stage's family and saves the cut-out, public, as WebP", async () => {
    const draw = await drawing({});
    await draw.run(INPUT);
    expect(draw.prompts[0]).toContain("risograph");
    expect(draw.prompts[0]).toContain("a lighthouse in a storm");
    const stored = await draw.stored(INPUT.id);
    expect(stored?.visibility).toBe("public");
    expect(stored?.metadata).toMatchObject({
      prompt: "a lighthouse in a storm",
      stage: "riso",
      family: "print",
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
    await expect(draw.run(INPUT)).rejects.toThrow("Drawing is not available");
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
    await expect(draw.run(INPUT)).rejects.toThrow("nothing was drawn");
    expect(await draw.stored(INPUT.id)).toBeNull();
  });
});

/**
 * A strip as the model sends it: green over its top half, then rolling
 * ground down to the frame's bottom, with one notch of sky at the left so
 * mirroring shows. 64 wide, 40 high.
 */
function greenStrip(): string {
  const width = 64;
  const height = 40;
  const png = new PNG({ width, height });
  png.data = Buffer.from(
    Array.from({ length: width * height }, (_, index) => {
      const x = index % width;
      const y = Math.floor(index / width);
      const top = 10 + Math.round(4 * Math.sin(x / 6)) + (x < 6 ? 3 : 0);
      return y >= top ? [60, 50, 110, 255] : [0, 255, 0, 255];
    }).flat(),
  );
  return PNG.sync.write(png).toString("base64");
}

/** A WebP's pixels, as RGBA rows. */
async function pixels(bytes: Uint8Array): Promise<PNG> {
  const png = await new Bun.Image(bytes).png().bytes();
  return PNG.sync.read(Buffer.from(png));
}

const alphaAt = (png: PNG, x: number, y: number): number =>
  png.data[(y * png.width + x) * 4 + 3] ?? 0;

describe("drawing a layer of scenery", () => {
  const STRIP = { ...INPUT, prompt: "rolling hills", stage: "theatre" };

  it("draws a strip wide, keeps its full width, and cuts it shallow for its depth", async () => {
    const draw = await drawing({ generate: async () => greenStrip() });
    await draw.run({ ...STRIP, kind: "strip", depth: "far" });
    expect(draw.prompts[0]).toContain("full width");
    const stored = await draw.stored(INPUT.id);
    expect(stored?.metadata).toMatchObject({
      family: "cut-paper",
      kind: "strip",
      depth: "far",
      width: 64,
      height: Math.round(64 * 0.28),
    });
    const png = await pixels(await draw.bytes(INPUT.id));
    expect(png.width).toBe(64);
    // The bottom is the cut: straight and solid edge to edge.
    const bottom = Array.from({ length: 64 }, (_, x) =>
      alphaAt(png, x, png.height - 1),
    );
    expect(bottom.every((alpha) => alpha === 255)).toBe(true);
    // The top is the scenery's own edge, with sky above it.
    expect(alphaAt(png, 0, 0)).toBe(0);
  });

  it("draws near scenery at half size, mirrored once across, so its shapes stay whole", async () => {
    const draw = await drawing({ generate: async () => greenStrip() });
    await draw.run({ ...STRIP, kind: "strip", depth: "near" });
    const stored = await draw.stored(INPUT.id);
    expect(stored?.metadata).toMatchObject({
      kind: "strip",
      depth: "near",
      width: 64,
      height: Math.round(64 * 0.11),
    });
    const png = await pixels(await draw.bytes(INPUT.id));
    const bottom = Array.from({ length: 64 }, (_, x) =>
      alphaAt(png, x, png.height - 1),
    );
    expect(bottom.every((alpha) => alpha === 255)).toBe(true);
    // The notch at the left shows again, mirrored, at the right.
    expect(alphaAt(png, 1, 1)).toBe(0);
    expect(alphaAt(png, 62, 1)).toBe(0);
    expect(alphaAt(png, 32, 1)).toBe(255);
  });

  it("keeps drawing a piece as before when no kind is asked", async () => {
    const draw = await drawing({});
    await draw.run(INPUT);
    expect((await draw.stored(INPUT.id))?.metadata).toMatchObject({
      kind: "piece",
      width: 6,
      height: 4,
    });
  });
});

describe("charging a visitor's draw to the brain's budget", () => {
  const leased = { ...INPUT, spendLeaseId: "lease-1" };

  it("settles the draw's lease to the drawing's measured cost", async () => {
    const draw = await drawing({ costMicroUsd: 53_530 });
    await draw.run(leased);
    expect(draw.settled).toEqual([{ leaseId: "lease-1", cost: 53_530 }]);
  });

  it("records the measured cost even when the provider returns an empty picture", async () => {
    const draw = await drawing({
      generate: async (): Promise<string> => "",
      costMicroUsd: 12_000,
    });
    await expect(draw.run(leased)).rejects.toThrow(
      "The image model sent no picture",
    );
    expect(draw.settled).toEqual([{ leaseId: "lease-1", cost: 12_000 }]);
    expect(await draw.stored(INPUT.id)).toBeNull();
  });

  it("settles to the whole quote when the cost was not measured", async () => {
    const draw = await drawing({});
    await draw.run(leased);
    expect(draw.settled).toEqual([{ leaseId: "lease-1", cost: "unknown" }]);
  });

  it("settles to the whole quote when the drawing fails, as it may have been billed", async () => {
    const draw = await drawing({
      generate: async (): Promise<string> => {
        throw new Error("Image generation failed");
      },
    });
    await expect(draw.run(leased)).rejects.toThrow("Image generation failed");
    expect(draw.settled).toEqual([{ leaseId: "lease-1", cost: "unknown" }]);
  });

  it("frees the lease when the brain has no image model to draw with", async () => {
    const draw = await drawing({ canGenerate: false });
    await expect(draw.run(leased)).rejects.toThrow("Drawing is not available");
    expect(draw.settled).toEqual([{ leaseId: "lease-1", cost: 0 }]);
  });

  it("settles nothing for a draw with no lease", async () => {
    const draw = await drawing({ costMicroUsd: 53_530 });
    await draw.run(INPUT);
    expect(draw.settled).toEqual([]);
  });
});
