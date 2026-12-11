import { PNG } from "pngjs";
import {
  EntityRegistry,
  EntityService,
  assetRefSchema,
  type IEntityService,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createMockShell, isDeclaredEntityType } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { spendSettledChannel } from "@brains/contracts";
import { paperstagePiecePackage } from "../src";

/** A picture on flat green with blocks of the given colors on it, as the model sends it. */
export function greenPicture(
  blocks: readonly {
    x: number;
    y: number;
    w: number;
    h: number;
    rgb: readonly [number, number, number];
  }[],
  size = 32,
): Uint8Array {
  const png = new PNG({ width: size, height: size });
  png.data = Buffer.from(
    Array.from({ length: size * size }, (_, index) => {
      const x = index % size;
      const y = Math.floor(index / size);
      const block = blocks.find(
        (b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h,
      );
      return block ? [...block.rgb, 255] : [0, 255, 0, 255];
    }).flat(),
  );
  return new Uint8Array(PNG.sync.write(png));
}

/** What the image model was asked to edit: the picture's size and the prompt. */
export interface EditCall {
  prompt: string;
  width: number;
  height: number;
  /** The colour at the picture's corner: the green ground it is laid on. */
  corner: number[];
}

export interface PieceJobs {
  settled: unknown[];
  edits: EditCall[];
  run: (jobType: string, data: unknown) => Promise<unknown>;
  stored: (id: string) => ReturnType<IEntityService["getEntityRaw"]>;
  bytes: (id: string) => Promise<Uint8Array>;
  cleanup: () => Promise<void>;
}

/**
 * The paperstage-piece package on a real entity store, with an image model
 * that draws `drawn` and edits into `edited`.
 */
export async function pieceJobs(options: {
  canGenerate?: boolean;
  canEdit?: boolean;
  drawn?: () => Uint8Array;
  edited?: (prompt: string) => Promise<Uint8Array>;
  costMicroUsd?: number;
}): Promise<PieceJobs> {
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
        { binaryStorage: "asset", fullTextSearchable: false },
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
  const shell = createMockShell({
    logger,
    entityService: service,
    dataDir: directory.dir,
  });
  const edits: EditCall[] = [];
  const base64 = (bytes: Uint8Array): string =>
    Buffer.from(bytes).toString("base64");
  shell.canGenerateImages = (): boolean => options.canGenerate ?? true;
  shell.generateImage = async (): Promise<{
    base64: string;
    dataUrl: string;
  }> => {
    const drawn = base64(
      (
        options.drawn ??
        ((): Uint8Array =>
          greenPicture([{ x: 4, y: 5, w: 6, h: 4, rgb: [200, 40, 30] }]))
      )(),
    );
    return { base64: drawn, dataUrl: `data:image/png;base64,${drawn}` };
  };
  shell.canEditImages = (): boolean => options.canEdit ?? true;
  shell.editImage = async (
    image,
    prompt,
  ): Promise<{ base64: string; dataUrl: string; costMicroUsd?: number }> => {
    const sent = PNG.sync.read(Buffer.from(image.bytes));
    edits.push({
      prompt,
      width: sent.width,
      height: sent.height,
      corner: [...sent.data.subarray(0, 4)],
    });
    const edited = base64(
      await (
        options.edited ??
        (async (): Promise<Uint8Array> =>
          greenPicture([{ x: 8, y: 8, w: 10, h: 12, rgb: [24, 19, 42] }]))
      )(prompt),
    );
    return {
      base64: edited,
      dataUrl: `data:image/png;base64,${edited}`,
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
  const stored = (id: string): ReturnType<IEntityService["getEntityRaw"]> =>
    service.getEntityRaw({
      entityType: "paperstage-piece",
      id,
      visibilityScope: "public",
    });
  return {
    settled,
    edits,
    async run(jobType, data): Promise<unknown> {
      const job = shell.getJobQueueService().getHandler(jobType);
      if (!job) throw new Error(`No ${jobType} job`);
      const parsed = job.validateAndParse(data);
      if (parsed === null) throw new Error(`Invalid ${jobType} input`);
      return job.process(
        parsed,
        "job-1",
        reporter,
        new AbortController().signal,
      );
    },
    stored,
    async bytes(id): Promise<Uint8Array> {
      const record = await stored(id);
      if (!record) throw new Error("No piece");
      return service.readAsset(assetRefSchema.parse(record.content));
    },
    async cleanup(): Promise<void> {
      service.close();
      await directory.cleanup();
    },
  };
}
