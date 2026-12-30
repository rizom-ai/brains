import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createMockShell, type MockShell } from "@brains/plugins/test";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { notePlugin } from "./note-plugin";

/** An import that fails, on the brain's own entity store. */

const target = {
  entityType: "note",
  id: "research-notes",
  visibilityScope: "restricted",
} as const;

let shell: MockShell;
let service: EntityService;
let close: () => Promise<void>;

beforeEach(async () => {
  const directory = await createTestDirectory();
  const logger = createSilentLogger();
  const registry = EntityRegistry.createFresh(logger);
  const plugin = notePlugin();
  registry.registerEntityType(plugin.entityType, plugin.schema, plugin.adapter);
  const dbConfig = { url: `file:${directory.dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory.dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    reserveChatArtifact: async () => (): void => {},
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
  shell = createMockShell({
    logger,
    entityService: service,
    dataDir: directory.dir,
  });
  await plugin.register(shell);
  close = async (): Promise<void> => {
    service.close();
    await directory.cleanup();
  };
});

afterEach(() => close());

/** Ask for the import of a file that is gone by the time it is read. */
async function importMissingFile(): Promise<void> {
  const store = shell.getRuntimeUploadRegistry().scoped({
    namespace: "upload",
    refKind: "upload",
    routePath: "/api/chat/uploads",
    createId: () => "upload-00000000-0000-4000-8000-000000000720",
  });
  const upload = await store.save({
    filename: "research-notes.txt",
    mediaType: "text/plain",
    content: Buffer.from("# Research Notes\n\nKept as written.", "utf8"),
  });
  const create = shell.getEntityRegistry().getCreateInterceptor("note");
  if (!create) throw new Error("No create route");
  await create(
    {
      entityType: "note",
      from: { kind: "upload", id: upload.id },
      transform: "extract-markdown",
    },
    { interfaceType: "web-chat", actor: { kind: "user", userId: "admin" } },
  );
  await rm(join(store.getUploadDir(upload.id), "content"));
  const reporter = CallbackProgressReporter.from(async () => {});
  if (!reporter) throw new Error("No progress reporter");
  await shell
    .getJobQueueService()
    .getHandler("note:upload-import")
    ?.process(
      { uploadId: upload.id, entityId: target.id },
      "job-1",
      reporter,
      new AbortController().signal,
    );
}

describe("a note whose import failed", () => {
  it("may be replaced by a new attempt, and by nothing else", async () => {
    await importMissingFile();

    const failed = await service.getEntity(target);
    expect(failed?.metadata["status"]).toBe("failed");
    expect(await service.reviewArtifact(target, async () => false)).toBeNull();
    const proof = await service.replaceableFailure(target);
    if (proof === null) throw new Error("Not proven to be the brain's own");
    expect(
      await service.deleteEntity({
        entityType: target.entityType,
        id: target.id,
        options: { replacedStub: proof },
      }),
    ).toBe(true);
  });

  it("is kept once somebody wrote in it", async () => {
    await importMissingFile();
    const failed = await service.getEntity(target);
    if (!failed) throw new Error("No note");
    await service.updateEntity({
      entity: { ...failed, content: "Typed in by hand." },
    });

    expect(await service.replaceableFailure(target)).toBeNull();
  });
});
