import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { DirectorySync } from "../src/lib/directory-sync";
import { memorySyncBase } from "../src/lib/sync-base";

class PlainAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Text encoding test type",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown };
  }
}

const TEXT = "Café naïve\n";
/** The same text as programs that do not write UTF-8 save it. */
const encodings = {
  "Latin-1": Buffer.from(TEXT, "latin1"),
  "UTF-16 with its mark": Buffer.from(`\uFEFF${TEXT}`, "utf16le"),
  // Each letter and a NUL: valid UTF-8, which the database cuts at the first.
  "UTF-16 without a mark": Buffer.from("Cafe\n", "utf16le"),
};

/**
 * A text file in another encoding cannot be read as what its author wrote.
 * Importing it would keep damaged text, and the next export would write that
 * over the only good copy.
 */
describe("text files that are not UTF-8", () => {
  let root: string;
  let service: EntityService;
  let sync: DirectorySync;
  let base: ReturnType<typeof memorySyncBase>;

  const file = (path: string): string => join(root, "brain-data", path);
  const write = (path: string, text: string | Uint8Array): void => {
    mkdirSync(dirname(file(path)), { recursive: true });
    writeFileSync(file(path), text);
  };
  const bytes = (path: string): Buffer => readFileSync(file(path));
  const stored = async (
    id: string,
    entityType = "note",
  ): Promise<BaseEntity | null> =>
    service.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  const create = async (
    id: string,
    content: string,
    entityType = "note",
  ): Promise<BaseEntity> => {
    await service.createEntity({
      entity: { entityType, id, content, metadata: {} },
    });
    const entity = await stored(id, entityType);
    if (!entity) throw new Error(`${entityType}/${id} was not stored`);
    return entity;
  };
  const edit = async (id: string, content: string): Promise<BaseEntity> => {
    const entity = await stored(id);
    if (!entity) throw new Error(`${id} was not stored`);
    await service.updateEntity({ entity: { ...entity, content } });
    return { ...entity, content, contentHash: computeContentHash(content) };
  };
  const failureOf = (operation: Promise<unknown>): Promise<string> =>
    operation.then(
      () => "",
      (error: unknown) => String(error),
    );

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "test-files-not-in-utf8-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      new PlainAdapter("note"),
    );
    registry.registerEntityType(
      "form",
      baseEntitySchema,
      new PlainAdapter("form"),
      { storage: "yaml" },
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
    mkdirSync(file(""), { recursive: true });
    base = memorySyncBase();
    sync = new DirectorySync({
      syncPath: file(""),
      entityService: service,
      logger,
      deleteOnFileRemoval: true,
      conflicts: { base, record: async (): Promise<boolean> => true },
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  for (const [encoding, written] of Object.entries(encodings)) {
    it(`imports none in ${encoding}, says so, and leaves it as it is`, async () => {
      write("old.md", written);
      write("new.md", TEXT);

      const result = await sync.importEntities(["old.md", "new.md"]);

      expect(await stored("old")).toBeNull();
      expect((await stored("new"))?.content).toBe(TEXT);
      expect(result).toMatchObject({ imported: 1, skipped: 1, failed: 0 });
      expect(result.issues).toEqual([
        { path: "old.md", message: expect.stringContaining("UTF-8") },
      ]);
      expect(bytes("old.md")).toEqual(written);
    });

    it(`writes nothing over one in ${encoding}`, async () => {
      await sync.writeEntityFile(await create("old", "Before.\n"));
      write("old.md", written);

      const failure = await failureOf(
        sync.writeEntityFile(await edit("old", "A new title.\n")),
      );

      expect(failure).toContain("old.md");
      expect(failure).toContain("UTF-8");
      expect(bytes("old.md")).toEqual(written);
      expect((await stored("old"))?.content).toBe("A new title.\n");
    });
  }

  it("keeps the file of a note that was imported damaged before", async () => {
    const written = encodings["Latin-1"];
    write("old.md", written);
    const damaged = await create("old", written.toString("utf8"));
    await base.set("note", "old", damaged.contentHash);

    await failureOf(
      sync.writeEntityFile(await edit("old", `# New\n${damaged.content}`)),
    );

    expect(bytes("old.md")).toEqual(written);
  });

  it("imports the file once it is saved as UTF-8", async () => {
    write("old.md", encodings["Latin-1"]);
    await sync.importEntities(["old.md"]);
    write("old.md", TEXT);

    const result = await sync.importEntities(["old.md"]);

    expect((await stored("old"))?.content).toBe(TEXT);
    expect(result.issues).toEqual([]);
  });

  it("still imports UTF-8 that opens with a mark", async () => {
    write("marked.md", `\uFEFF${TEXT}`);

    await sync.importEntities(["marked.md"]);

    expect((await stored("marked"))?.content).toBe(TEXT);
  });

  it("treats a YAML file alike, and the Markdown file it would take the place of", async () => {
    const latin = Buffer.from("title: Café\n", "latin1");
    write("form/contact.yaml", latin);
    const old = Buffer.from("---\ntitle: Café\n---\n", "latin1");
    write("form/order.md", old);

    const result = await sync.importEntities(["form/contact.yaml"]);
    // As it was imported before: what the damaged file reads as.
    const failure = await failureOf(
      sync.writeEntityFile(await create("order", old.toString("utf8"), "form")),
    );

    expect(await stored("contact", "form")).toBeNull();
    expect(result.issues?.map(({ path }) => path)).toEqual([
      "form/contact.yaml",
    ]);
    expect(bytes("form/contact.yaml")).toEqual(latin);
    expect(failure).toContain("form/order.md");
    expect(existsSync(file("form/order.yaml"))).toBe(false);
    expect(bytes("form/order.md")).toEqual(old);
  });
});
