import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { BaseEntityAdapter, type BaseEntity } from "@brains/plugins";
import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { DirectoryDeleteJobHandler } from "../src/handlers/directoryDeleteJobHandler";
import { DirectorySync } from "../src/lib/directory-sync";
import { memorySyncBase, type SyncBaseStore } from "../src/lib/sync-base";
import { TINY_PDF_BYTES, TINY_PNG_BYTES } from "./fixtures";

class PlainAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string, frontmatterSchema = z.object({})) {
    super({
      entityType,
      purpose: "Rename test type",
      schema: baseEntitySchema,
      frontmatterSchema,
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown };
  }
}

describe("settling renamed files", () => {
  let root: string;
  let service: EntityService;
  let base: SyncBaseStore;
  let sync: DirectorySync;
  let conflicts: string[];

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "test-settle-renames-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "form",
      baseEntitySchema,
      new PlainAdapter(
        "form",
        z.object({ title: z.string().meta({ translatable: true }).optional() }),
      ),
    );
    for (const type of ["post", "page", "conflict", "translation"]) {
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new PlainAdapter(type),
      );
    }
    registry.registerEntityType(
      "draft",
      baseEntitySchema,
      new PlainAdapter("draft"),
      { contentRepo: false },
    );
    for (const type of ["image", "document"]) {
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new PlainAdapter(type),
        { binaryStorage: "asset" },
      );
    }
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${root}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    base = memorySyncBase();
    conflicts = [];
    sync = createSync();
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  function createSync(deleteOnFileRemoval = true): DirectorySync {
    return new DirectorySync({
      syncPath: join(root, "brain-data"),
      entityService: service,
      logger: createSilentLogger(),
      deleteOnFileRemoval,
      conflicts: {
        base,
        record: async ({ text }): Promise<boolean> => {
          conflicts.push(text);
          return true;
        },
        report: async (): Promise<void> => undefined,
      },
    });
  }

  const file = (path: string): string => join(root, "brain-data", path);
  const write = (path: string, text: string | Uint8Array): void => {
    mkdirSync(dirname(file(path)), { recursive: true });
    writeFileSync(file(path), text);
  };
  const move = (from: string, to: string): void => {
    mkdirSync(dirname(file(to)), { recursive: true });
    renameSync(file(from), file(to));
  };
  const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
    service.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  /** When an entity was created, which only the same entity keeps. */
  const CREATED = "2025-01-01T00:00:00.000Z";
  const isTheSame = async (type: string, id: string): Promise<boolean> =>
    (await stored(type, id))?.created === CREATED;
  /** A post and its file that agree, as after any earlier sync. */
  async function synced(
    id: string,
    text: string,
    { entityType, path } = { entityType: "post", path: `post/${id}.md` },
  ): Promise<void> {
    await service.createEntity({
      entity: { id, entityType, content: text, metadata: {}, created: CREATED },
    });
    write(path, text);
    await sync.importEntities([path]);
  }

  it("moves the version the file and its entity last agreed on", async () => {
    await synced("a", "First version\n");
    move("post/a.md", "post/b.md");
    const rename = { from: "post/a.md", to: "post/b.md" };

    expect(await sync.settleRenames([rename])).toEqual([rename]);

    expect(await stored("post", "a")).toBeNull();
    expect(await isTheSame("post", "b")).toBe(true);
    expect(await base.get("post", "a")).toBeUndefined();
    expect(await base.get("post", "b")).toBe(
      computeContentHash("First version\n"),
    );
    // Its file holds it already: there is nothing to export.
    expect(await service.hasPendingEntityExports()).toBe(false);
  });

  it("renames nothing the brain changed since its file last held it", async () => {
    await synced("a", "First version\n");
    const current = await stored("post", "a");
    if (!current) throw new Error("Nothing to edit");
    await service.updateEntity({
      entity: { ...current, content: "Edited in Studio\n" },
    });
    move("post/a.md", "post/b.md");

    await sync.sync();

    expect(await isTheSame("post", "a")).toBe(true);
    expect((await stored("post", "a"))?.content).toBe("Edited in Studio\n");
    expect(readFileSync(file("post/a.md"), "utf8")).toBe("Edited in Studio\n");
    expect((await stored("post", "b"))?.content).toBe("First version\n");
    expect(readFileSync(file("post/b.md"), "utf8")).toBe("First version\n");
    expect(conflicts).toEqual([]);
  });

  it("leaves a rename onto an entity that exists to a removal and an import", async () => {
    await synced("a", "One\n");
    await synced("b", "Two\n");
    move("post/a.md", "post/b.md");

    expect(
      await sync.settleRenames([{ from: "post/a.md", to: "post/b.md" }]),
    ).toEqual([]);

    expect((await stored("post", "a"))?.content).toBe("One\n");
    expect((await stored("post", "b"))?.content).toBe("Two\n");
    expect(await base.get("post", "a")).toBe(computeContentHash("One\n"));
  });

  it("settles nothing for another type, a file still there or a type without files", async () => {
    await synced("a", "One\n");
    await synced("kept", "Two\n");
    move("post/a.md", "page/a.md");
    write("post/copy.md", "Two\n");
    write("draft/new.md", "Three\n");

    expect(
      await sync.settleRenames([
        { from: "post/a.md", to: "page/a.md" },
        { from: "post/kept.md", to: "post/copy.md" },
        { from: "draft/old.md", to: "draft/new.md" },
        { from: "post/never.md", to: "post/copy.md" },
      ]),
    ).toEqual([]);
    expect(await isTheSame("post", "kept")).toBe(true);
  });

  it("settles nothing where a removed file leaves its entity", async () => {
    await synced("a", "One\n");
    move("post/a.md", "post/b.md");

    expect(
      await createSync(false).settleRenames([
        { from: "post/a.md", to: "post/b.md" },
      ]),
    ).toEqual([]);
    expect(await isTheSame("post", "a")).toBe(true);
  });

  describe("an entry with a language version", () => {
    beforeEach(async () => {
      await synced("a", "Hello\n", { entityType: "form", path: "form/a.md" });
      await synced("form:a:fr", "Bonjour\n", {
        entityType: "translation",
        path: "form/a.fr.md",
      });
      await sync.sync();
      move("form/a.md", "form/b.md");
    });

    /** The entry and its version are the ones there were, under new names. */
    async function expectRenamed(): Promise<void> {
      expect(await isTheSame("form", "b")).toBe(true);
      expect(await isTheSame("translation", "form:b:fr")).toBe(true);
      expect(await stored("form", "a")).toBeNull();
      expect(await stored("translation", "form:a:fr")).toBeNull();
      expect(existsSync(file("form/a.fr.md"))).toBe(false);
      expect(readFileSync(file("form/b.fr.md"), "utf8")).toBe("Bonjour\n");
      expect(conflicts).toEqual([]);
    }

    it("takes the version along when its file alone is renamed", async () => {
      await sync.sync();
      await expectRenamed();
      await sync.sync();
      await expectRenamed();
    });

    it("is one rename each when both files are renamed", async () => {
      move("form/a.fr.md", "form/b.fr.md");
      const renames = [
        { from: "form/a.md", to: "form/b.md" },
        { from: "form/a.fr.md", to: "form/b.fr.md" },
      ];

      expect(await sync.settleRenames(renames)).toEqual(
        expect.arrayContaining(renames),
      );
      expect(await service.hasPendingEntityExports()).toBe(false);
      await sync.sync();
      await expectRenamed();
    });
  });

  describe("a document with details beside its file", () => {
    const REPORT = "document/report.pdf";
    const ANNUAL = "document/annual.pdf";
    const details = (path: string): string => `${path}.meta.json`;

    /** A restricted document and its two files, as after any earlier sync. */
    async function syncedReport(): Promise<void> {
      write(REPORT, TINY_PDF_BYTES);
      write(
        details(REPORT),
        JSON.stringify({ title: "Report", visibility: "restricted" }),
      );
      await sync.importEntities([REPORT]);
      expect((await stored("document", "report"))?.visibility).toBe(
        "restricted",
      );
    }

    /** What the delete job makes of a file that was removed. */
    async function removed(path: string, entityId: string): Promise<boolean> {
      const result = await new DirectoryDeleteJobHandler(
        createSilentLogger(),
        createMockServicePluginContext(),
        sync,
      ).process(
        { entityType: "document", entityId, filePath: file(path) },
        "job-1",
        createMockProgressReporter(),
      );
      if (Array.isArray(result)) throw new Error("Expected one deletion");
      return result.deleted;
    }

    it("is deleted when its file is removed and only the details stay", async () => {
      await syncedReport();
      rmSync(file(REPORT));

      expect(await removed(REPORT, "report")).toBe(true);

      expect(await stored("document", "report")).toBeNull();
      expect(existsSync(file(REPORT))).toBe(false);
    });

    it("stays when only the details are removed", async () => {
      await syncedReport();
      rmSync(file(details(REPORT)));

      expect(await removed(REPORT, "report")).toBe(false);

      expect((await stored("document", "report"))?.visibility).toBe(
        "restricted",
      );
    });

    it("stays when another file of it is still there", async () => {
      await syncedReport();
      rmSync(file(REPORT));
      write("document/report.epub", "Not read here");

      expect(await removed(REPORT, "report")).toBe(false);

      expect(await stored("document", "report")).not.toBeNull();
    });

    it("keeps its details when its file alone is renamed", async () => {
      await syncedReport();
      move(REPORT, ANNUAL);

      await sync.sync();

      expect(await stored("document", "report")).toBeNull();
      const after = await stored("document", "annual");
      expect(after?.visibility).toBe("restricted");
      expect(after?.metadata["title"]).toBe("Report");
      expect(existsSync(file(details(REPORT)))).toBe(false);
      expect(JSON.parse(readFileSync(file(details(ANNUAL)), "utf8"))).toEqual({
        title: "Report",
        visibility: "restricted",
      });
    });

    it("leaves the details where they are when the new name is taken", async () => {
      await syncedReport();
      await service.createEntity({
        entity: {
          id: "annual",
          entityType: "document",
          content: (await stored("document", "report"))?.content ?? "",
          metadata: { title: "Annual" },
        },
      });
      move(REPORT, ANNUAL);

      expect(await sync.settleRenames([{ from: REPORT, to: ANNUAL }])).toEqual(
        [],
      );

      expect(existsSync(file(details(REPORT)))).toBe(true);
      expect(existsSync(file(details(ANNUAL)))).toBe(false);
    });
  });

  describe("over a whole directory", () => {
    it("tells files that held the same apart by their names", async () => {
      await synced("one", "The same words\n");
      await synced("two", "The same words\n");
      move("post/one.md", "post/moved/one.md");
      move("post/two.md", "post/moved/two.md");
      const renamed: string[][] = [];
      const rename = service.renameEntity.bind(service);
      service.renameEntity = async (request): ReturnType<typeof rename> => {
        renamed.push([request.id, request.newId]);
        return rename(request);
      };

      await sync.settleMovedFiles();

      expect(renamed.sort()).toEqual([
        ["one", "moved:one"],
        ["two", "moved:two"],
      ]);
    });

    it("takes a file with other text, or none, for a new one", async () => {
      await synced("a", "One\n");
      await synced("blank", "\n");
      rmSync(file("post/a.md"));
      move("post/blank.md", "post/also-blank.md");
      write("post/b.md", "Other words\n");

      await sync.sync();

      expect(await stored("post", "a")).toBeNull();
      expect(await isTheSame("post", "b")).toBe(false);
      expect(await isTheSame("post", "also-blank")).toBe(false);
    });

    it("tells a renamed image by its bytes", async () => {
      write("image/harbor.png", TINY_PNG_BYTES);
      await sync.sync();
      const before = await stored("image", "harbor");
      move("image/harbor.png", "image/quay.png");
      const renamed: string[] = [];
      const rename = service.renameEntity.bind(service);
      service.renameEntity = async (request): ReturnType<typeof rename> => {
        renamed.push(request.newId);
        return rename(request);
      };

      await sync.sync();

      expect(renamed).toEqual(["quay"]);
      expect(await stored("image", "harbor")).toBeNull();
      expect((await stored("image", "quay"))?.content).toBe(
        before?.content ?? "",
      );
    });
  });
});
