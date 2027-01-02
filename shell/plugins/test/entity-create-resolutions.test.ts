import { afterEach, describe, expect, it } from "bun:test";
import { defineJobContract } from "@brains/contracts";
import {
  assetRefSchema,
  EntityRegistry,
  EntityService,
  type CreateExecutionContext,
  type CreateInput,
  type CreateResultAttachment,
  type IEntityService,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createMockShell, type MockShell } from "../src/test/mock-shell";
import {
  defineEntity,
  defineEntityPackage,
  entityRuntime,
  instantiatePluginPackageDefinition,
  type EntityCreateContext,
} from "../src";
import { isDeclaredEntityType } from "../src/test/declared-entity-type";

/**
 * A first-party create route answers as an entity plugin's interceptor did:
 * a pending placeholder and a contract job to fill it, a complete record
 * under the next free id, or the ordinary create with the target it
 * resolved. The runtime performs each.
 */

const scanMetadata = z.object({
  title: z.string(),
  status: z.string().optional(),
});

const scanContract = defineJobContract({
  type: "scans:scan",
  input: z.object({ scanId: z.string(), prompt: z.string() }),
});

const attachment = (entityId: string): CreateResultAttachment => ({
  mediaType: "image/png",
  url: `/api/chat/attachments/scan?id=${entityId}`,
  downloadUrl: `/api/chat/attachments/scan?id=${entityId}&download=1`,
  filename: `${entityId}.png`,
  source: { entityType: "scan", entityId, attachmentType: "generated" },
});

let answer: (context: EntityCreateContext) => { readonly refuse: string };

const scan = defineEntity({
  type: "scan",
  purpose: "A scan its routes queue or store.",
  metadata: scanMetadata,
  create: {
    fromPrompt: {
      resolve: async (context) => answer(context),
    },
  },
});

/** A file kept as its bytes: its content is the bare asset reference. */
const scroll = defineEntity({
  type: "scroll",
  purpose: "A file its route stores as bytes.",
  metadata: scanMetadata,
  config: { binaryStorage: "asset", embeddable: false },
  markdown: { decode: ({ content }) => ({ content, metadata: {} }) },
  create: {
    fromPrompt: {
      resolve: async (context) => answer(context),
    },
  },
});

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function install(): Promise<{
  shell: MockShell;
  service: EntityService;
}> {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const plugins = [
    ...instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "scans", entities: [scan] }),
      {},
      { name: "@fixture/scans", version: "0.1.0" },
      { pluginId: "scans" },
    ),
    ...instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "scrolls", entities: [scroll] }),
      {},
      { name: "@fixture/scrolls", version: "0.1.0" },
      { pluginId: "scrolls" },
    ),
  ];
  for (const plugin of plugins) {
    if (isDeclaredEntityType(plugin)) {
      registry.registerEntityType(
        plugin.entityType,
        plugin.schema,
        plugin.adapter,
        ...(plugin.entityType === "scroll"
          ? [{ binaryStorage: "asset" as const, embeddable: false }]
          : []),
      );
    }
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
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
  const entityService: IEntityService = service;
  const shell = createMockShell({ logger, entityService });
  for (const plugin of plugins) await plugin.register(shell);
  return { shell, service };
}

const caller: CreateExecutionContext = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "usr_admin" },
  userPermissionLevel: "admin",
};

async function create(
  shell: MockShell,
  input: Partial<CreateInput> = {},
  entityType = "scan",
): Promise<unknown> {
  const interceptor = shell
    .getEntityRegistry()
    .getCreateInterceptor(entityType);
  if (!interceptor) throw new Error(`No ${entityType} create route`);
  return interceptor({ entityType, prompt: "A dot", ...input }, caller);
}

const queued = (
  context: EntityCreateContext,
  extra: {
    attributed?:
      | boolean
      | {
          readonly operationType?: "content_operations" | "data_processing";
          readonly channel?: boolean;
        };
    visibility?: "public" | "restricted";
  } = {},
): { readonly refuse: string } =>
  entityRuntime(context).queued({
    entityId: "dot",
    placeholder: {
      content: "pending",
      metadata: { title: "Dot", status: "pending" },
      ...(extra.visibility && { visibility: extra.visibility }),
    },
    job: {
      contract: scanContract,
      data: { scanId: "dot", prompt: context.input.prompt ?? "" },
      ...(extra.attributed !== undefined && { attributed: extra.attributed }),
    },
    attachment: attachment("dot"),
  });

describe("a queued create", () => {
  it("writes the placeholder, queues the contract job with its input as written, and answers generating", async () => {
    const { shell, service } = await install();
    answer = (context): { readonly refuse: string } => queued(context);

    const outcome = z
      .object({
        kind: z.literal("handled"),
        result: z.object({
          success: z.literal(true),
          data: z.looseObject({ jobId: z.string() }),
        }),
      })
      .parse(await create(shell));

    expect(outcome.result.data).toEqual({
      entityId: "dot",
      status: "generating",
      jobId: outcome.result.data.jobId,
      attachment: attachment("dot"),
    });
    const job = await shell
      .getJobQueueService()
      .getStatus(outcome.result.data.jobId);
    expect(job?.type).toBe("scans:scan");
    expect(JSON.parse(job?.data ?? "{}")).toEqual({
      scanId: "dot",
      prompt: "A dot",
    });
    expect(
      (await service.getEntity({ entityType: "scan", id: "dot" }))?.metadata,
    ).toEqual({ title: "Dot", status: "pending" });
  });

  it("reuses a record that already has the placeholder's id", async () => {
    const { shell, service } = await install();
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "done",
        metadata: { title: "Dot", status: "draft" },
      },
    });
    answer = (context): { readonly refuse: string } => queued(context);

    await create(shell);

    expect(
      (await service.getEntity({ entityType: "scan", id: "dot" }))?.metadata,
    ).toEqual({ title: "Dot", status: "draft" });
  });

  it("refuses a record that exists at another visibility than asked", async () => {
    const { shell, service } = await install();
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "done",
        metadata: { title: "Dot" },
        visibility: "public",
      },
    });
    answer = (context): { readonly refuse: string } =>
      queued(context, { visibility: "restricted" });

    // Answered as a failed create, as an entity plugin's interceptor
    // answered it, rather than thrown at whoever routed the create.
    expect(await create(shell)).toEqual({
      kind: "handled",
      result: {
        success: false,
        error:
          'Existing scan visibility "public" does not match requested visibility "restricted".',
      },
    });
  });

  it("marks a placeholder with words in it failed when its job is refused, and leaves a record it reused as it is", async () => {
    const { shell, service } = await install();
    shell.getJobQueueService().enqueue = async (): Promise<string> => {
      throw new Error("database is locked");
    };
    const read = (): Promise<unknown> =>
      service.getEntity({ entityType: "scan", id: "dot" });
    answer = (context): { readonly refuse: string } => queued(context);

    await expect(create(shell)).rejects.toThrow("database is locked");
    const failed = await read();
    expect(failed).toMatchObject({
      content: "pending",
      metadata: { title: "Dot", status: "failed" },
    });

    await expect(create(shell)).rejects.toThrow("database is locked");
    expect(await read()).toEqual(failed);
  });

  it("attributes the job to the caller when asked", async () => {
    const { shell } = await install();
    answer = (context): { readonly refuse: string } =>
      queued(context, { attributed: true });

    const outcome = z
      .object({
        result: z.object({ data: z.looseObject({ jobId: z.string() }) }),
      })
      .parse(await create(shell));
    const job = await shell
      .getJobQueueService()
      .getStatus(outcome.result.data.jobId);

    expect(job?.source).toBe("scans");
    expect(job?.metadata).toMatchObject({
      operationType: "content_operations",
      interfaceType: "mcp",
      requestedByActor: { kind: "user", userId: "usr_admin" },
      requestedByUserId: "usr_admin",
      requestedByInterface: "mcp",
    });
  });
});

describe("a queued create attributed as data processing in the caller's channel", () => {
  // As the link plugin class queued its capture: data processing, routed to
  // the channel the request came from.
  it("queues the job as the caller's data processing, in their channel", async () => {
    const { shell } = await install();
    answer = (context): { readonly refuse: string } =>
      queued(context, {
        attributed: { operationType: "data_processing", channel: true },
      });
    const interceptor = shell.getEntityRegistry().getCreateInterceptor("scan");
    if (!interceptor) throw new Error("No scan create route");
    const outcome = z
      .object({
        result: z.object({ data: z.looseObject({ jobId: z.string() }) }),
      })
      .parse(
        await interceptor(
          { entityType: "scan", prompt: "A dot" },
          { ...caller, channelId: "room-1", channelName: "Room" },
        ),
      );
    const job = await shell
      .getJobQueueService()
      .getStatus(outcome.result.data.jobId);

    expect(job?.source).toBe("scans");
    expect(job?.metadata).toMatchObject({
      operationType: "data_processing",
      interfaceType: "mcp",
      requestedByActor: { kind: "user", userId: "usr_admin" },
      requestedByUserId: "usr_admin",
      channelId: "room-1",
    });
  });

  it("names no channel for a caller outside one", async () => {
    const { shell } = await install();
    answer = (context): { readonly refuse: string } =>
      queued(context, {
        attributed: { operationType: "data_processing", channel: true },
      });
    const outcome = z
      .object({
        result: z.object({ data: z.looseObject({ jobId: z.string() }) }),
      })
      .parse(await create(shell));
    const job = await shell
      .getJobQueueService()
      .getStatus(outcome.result.data.jobId);

    expect(job?.metadata.operationType).toBe("data_processing");
    expect(job?.metadata).not.toHaveProperty("channelId");
  });
});

describe("a queued create that lands beside a taken id", () => {
  it("takes back only the empty one it wrote when its job is refused", async () => {
    const { shell, service } = await install();
    shell.getJobQueueService().enqueue = async (): Promise<string> => {
      throw new Error("database is locked");
    };
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "done",
        metadata: { title: "Dot", status: "draft" },
      },
    });
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).queued({
        entityId: "dot",
        placeholder: {
          content: "",
          metadata: { title: "Dot", status: "pending" },
          generationStub: "generation",
          deduplicate: true,
        },
        job: {
          contract: scanContract,
          data: { scanId: "dot", prompt: "A dot" },
        },
      });

    await expect(create(shell)).rejects.toThrow("database is locked");

    expect(
      (await service.listEntities({ entityType: "scan" })).map(({ id }) => id),
    ).toEqual(["dot"]);
  });

  const importContract = defineJobContract({
    type: "scans:scan",
    input: z.object({
      scanId: z.string(),
      prompt: z.string(),
      stubHash: z.string(),
    }),
  });

  it("writes the placeholder under the next free id and queues the job from what it wrote", async () => {
    const { shell, service } = await install();
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "done",
        metadata: { title: "Dot", status: "draft" },
      },
    });
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).queued({
        entityId: "dot",
        placeholder: {
          content: "pending",
          metadata: { title: "Dot", status: "pending" },
          deduplicate: true,
        },
        job: {
          contract: importContract,
          data: (written) => ({
            scanId: written.entityId,
            prompt: context.input.prompt ?? "",
            stubHash: written.contentHash,
          }),
        },
      });

    const outcome = z
      .object({
        kind: z.literal("handled"),
        result: z.object({
          success: z.literal(true),
          data: z.looseObject({ jobId: z.string() }),
        }),
      })
      .parse(await create(shell));

    // No attachment: the answer names what was written and the job.
    expect(outcome.result.data).toEqual({
      entityId: "dot-2",
      status: "generating",
      jobId: outcome.result.data.jobId,
    });
    const written = await service.getEntity({
      entityType: "scan",
      id: "dot-2",
    });
    expect(written?.metadata).toEqual({ title: "Dot", status: "pending" });
    const job = await shell
      .getJobQueueService()
      .getStatus(outcome.result.data.jobId);
    expect(JSON.parse(job?.data ?? "{}")).toEqual({
      scanId: "dot-2",
      prompt: "A dot",
      stubHash: written?.contentHash,
    });
    // The record that held the id is left as it was.
    expect(
      (await service.getEntity({ entityType: "scan", id: "dot" }))?.metadata,
    ).toEqual({ title: "Dot", status: "draft" });
  });
});

describe("a queued create that says which records its job may fill", () => {
  const queue = async (status: string): Promise<unknown> => {
    const { shell, service } = await install();
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "done",
        metadata: { title: "Somebody's", status },
        visibility: "restricted",
      },
    });
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).queued({
        entityId: "dot",
        placeholder: {
          content: "pending",
          metadata: { title: "Dot", status: "pending" },
          fills: ({ metadata }) => metadata["status"] === "pending",
        },
        job: {
          contract: scanContract,
          data: ({ entityId }) => ({ scanId: entityId, prompt: "A dot" }),
        },
      });
    const { result } = z
      .object({ result: z.object({ data: z.looseObject({}) }) })
      .parse(await create(shell));
    const [job] = await shell.getJobQueueService().getActiveJobs();
    const kept = await service.getEntity({
      entityType: "scan",
      id: "dot",
      visibilityScope: "restricted",
    });
    expect(kept?.metadata["title"]).toBe("Somebody's");
    return [result.data["entityId"], JSON.parse(job?.data ?? "{}")["scanId"]];
  };

  it("fills one it may fill", async () => {
    expect(await queue("pending")).toEqual(["dot", "dot"]);
  });

  it("leaves any other as it is, and lands beside it", async () => {
    expect(await queue("draft")).toEqual(["dot-2", "dot-2"]);
  });
});

describe("a stored create", () => {
  it("stores the record under the next free id and answers created with its link", async () => {
    const { shell, service } = await install();
    await service.createEntity({
      entity: {
        id: "dot",
        entityType: "scan",
        content: "earlier",
        metadata: { title: "Dot" },
      },
    });
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).stored({
        record: { id: "dot", content: "stored", metadata: { title: "Dot" } },
        attachment: ({ entityId }) => attachment(entityId),
      });

    expect(await create(shell, { visibility: "restricted" })).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: "dot-2",
          status: "created",
          attachment: attachment("dot-2"),
        },
      },
    });
    expect(
      (
        await service.getEntity({
          entityType: "scan",
          id: "dot-2",
          visibilityScope: "restricted",
        })
      )?.visibility,
    ).toBe("restricted");
  });
});

describe("a stored create with bytes", () => {
  it("stages the bytes and publishes them with the record, its content their reference", async () => {
    const { shell, service } = await install();
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).stored({
        record: { id: "dot", metadata: { title: "Dot" } },
        bytes,
        attachment: ({ entityId }) => attachment(entityId),
      });

    expect(await create(shell, {}, "scroll")).toMatchObject({
      kind: "handled",
      result: { success: true, data: { entityId: "dot", status: "created" } },
    });
    const stored = await service.getEntity({
      entityType: "scroll",
      id: "dot",
    });
    const ref = assetRefSchema.parse(stored?.content);
    expect(Buffer.from(await service.readAsset(ref))).toEqual(bytes);
  });

  it("refuses bytes for a type that does not store them, writing nothing", async () => {
    const { shell, service } = await install();
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).stored({
        record: { id: "dot", metadata: { title: "Dot" } },
        bytes: Buffer.from("bytes"),
        attachment: ({ entityId }) => attachment(entityId),
      });

    await expect(create(shell)).rejects.toThrow(
      "not registered for asset-backed storage",
    );
    expect(
      await service.getEntity({ entityType: "scan", id: "dot" }),
    ).toBeNull();
  });
});

describe("an ordinary create", () => {
  it("hands on the target the route resolved", async () => {
    const { shell } = await install();
    answer = (context): { readonly refuse: string } =>
      entityRuntime(context).ordinaryCreate(undefined, {
        targetEntityId: "resolved-post",
      });

    expect(
      await create(shell, { targetEntityType: "post", targetEntityId: "Post" }),
    ).toEqual({
      kind: "continue",
      input: {
        entityType: "scan",
        prompt: "A dot",
        targetEntityType: "post",
        targetEntityId: "resolved-post",
      },
    });
  });
});
