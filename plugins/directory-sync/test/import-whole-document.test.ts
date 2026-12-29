import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { BaseEntityAdapter, type BaseEntity } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { DirectorySync } from "../src/lib/directory-sync";

/**
 * A file is a whole document: the import says so, so its header lands as the
 * entity's fields and its body stays its body, whatever the body opens with.
 */

const cardFields = z.object({ title: z.string(), status: z.string() });
const cardSchema = baseEntitySchema.extend({ metadata: cardFields });
type Card = z.infer<typeof cardSchema>;

/** A type whose metadata is its frontmatter and whose content is its body. */
class CardAdapter extends BaseEntityAdapter<Card, Card["metadata"]> {
  public readonly metadataFromFrontmatter = true;
  constructor(entityType = "card") {
    super({
      entityType,
      purpose: "Whole-document import fixture",
      schema: cardSchema,
      frontmatterSchema: cardFields,
    });
  }
  public override toMarkdown(entity: Card): string {
    return generateMarkdownWithFrontmatter(
      this.extractBody(entity.content),
      entity.metadata,
    );
  }
  fromMarkdown(markdown: string): Partial<Card> {
    const parsed = parseMarkdownWithFrontmatter(markdown, cardFields);
    return { content: parsed.content, metadata: parsed.metadata };
  }
  public override extractMetadata(entity: Card): Card["metadata"] {
    return entity.metadata;
  }
}

describe("a file imported by directory-sync", () => {
  let root: string;
  let service: EntityService;
  let sync: DirectorySync;

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "test-import-whole-document-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType("card", cardSchema, new CardAdapter());
    registry.registerEntityType(
      "form",
      cardSchema.extend({ entityType: z.literal("form") }),
      new CardAdapter("form"),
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
    const syncPath = join(root, "brain-data");
    mkdirSync(syncPath, { recursive: true });
    sync = new DirectorySync({
      syncPath,
      entityService: service,
      logger,
      deleteOnFileRemoval: true,
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  const write = (text: string, file = "card/a.md"): void => {
    const path = join(root, "brain-data", file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  const read = async (source: boolean): Promise<BaseEntity> => {
    const entity = await service.getEntity({
      entityType: "card",
      id: "a",
      visibilityScope: "restricted",
      ...(source && { source: true }),
    });
    if (!entity) throw new Error("No card");
    return entity;
  };

  it("has its header as fields and its body as the body, on create and on update", async () => {
    const first = "---\ntitle: One\nstatus: draft\n---\nThe body.\n";
    write(first);
    expect((await sync.importEntities(["card/a.md"])).imported).toBe(1);
    expect((await read(true)).content).toBe(first);
    expect((await read(false)).content).toBe("The body.");
    expect((await read(false)).metadata).toEqual({
      title: "One",
      status: "draft",
    });

    const second = "---\ntitle: Two\nstatus: published\n---\nAnother body.\n";
    write(second);
    expect((await sync.importEntities(["card/a.md"])).imported).toBe(1);
    expect((await read(true)).content).toBe(second);
    expect((await read(false)).metadata).toEqual({
      title: "Two",
      status: "published",
    });
  });

  it("leaves an emptied YAML file for the write that follows", async () => {
    const file = "form/a.yaml";
    write("title: One\nstatus: draft\n", file);
    expect((await sync.importEntities([file])).imported).toBe(1);

    write("", file);
    expect(await sync.importEntities([file])).toMatchObject({
      skipped: 1,
      quarantined: 0,
      failed: 0,
    });
    write("title: Two\nstatus: draft\n", file);
    expect((await sync.importEntities([file])).imported).toBe(1);
  });

  it("keeps a body that opens with a block of fields under the header", async () => {
    const body = "---\nstatus: not a field\n---\nRest.";
    const file = `---\ntitle: One\nstatus: draft\n---\n${body}\n`;
    write(file);
    expect((await sync.importEntities(["card/a.md"])).imported).toBe(1);
    expect((await read(true)).content).toBe(file);
    expect((await read(false)).content).toBe(body);
    expect((await read(false)).metadata).toEqual({
      title: "One",
      status: "draft",
    });
  });
});
