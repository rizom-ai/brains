import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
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
import { z } from "@brains/utils/zod";
import { DirectoryDeleteJobHandler } from "../src/handlers/directoryDeleteJobHandler";
import { DirectorySync } from "../src/lib/directory-sync";
import { copySeedContentIfNeeded } from "../src/lib/seed-content";
import { memorySyncBase } from "../src/lib/sync-base";
import type { ImportResult } from "../src/types";
import { TINY_PDF_BYTES, TINY_PNG_BYTES } from "./fixtures";

/** A type that refuses a text holding "invalid", as a schema would. */
class PlainAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Content link test type",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    if (markdown.includes("invalid")) z.string().parse(undefined);
    return { content: markdown };
  }
}

/**
 * Whoever can push to the content repository can commit a symbolic link, and
 * Git makes it in the checkout. Nothing the brain does in its content folder
 * goes through one: not a read, a write, a rename or a removal.
 */
describe("symbolic links in the content folder", () => {
  let root: string;
  let service: EntityService;
  let sync: DirectorySync;

  /** A file of the content folder, and one of the server beside it. */
  const file = (path: string): string => join(root, "brain-data", path);
  const server = (path: string): string => join(root, "server", path);
  const write = (path: string, text: string | Uint8Array): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  /** As a pull leaves a link that was committed in the repository. */
  const link = (path: string, target: string): void => {
    mkdirSync(dirname(file(path)), { recursive: true });
    symlinkSync(target, file(path));
  };
  const isLink = (path: string): boolean =>
    lstatSync(file(path)).isSymbolicLink();
  const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
    service.getEntity({
      entityType,
      id,
      visibilityScope: "restricted",
      source: true,
    });
  const create = async (
    entityType: string,
    id: string,
    content: string,
  ): Promise<BaseEntity> => {
    await service.createEntity({
      entity: { entityType, id, content, metadata: {} },
    });
    const entity = await stored(entityType, id);
    if (!entity) throw new Error(`${entityType}/${id} was not stored`);
    return entity;
  };
  const failureOf = async (operation: Promise<unknown>): Promise<string> =>
    operation.then(
      () => "",
      (error: unknown) => String(error),
    );
  const issuesOf = (result: ImportResult): [string, boolean][] =>
    (result.issues ?? []).map(({ path, message }) => [
      path,
      message.includes("symbolic link"),
    ]);

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "test-content-links-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    for (const type of ["note", "post", "conflict"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new PlainAdapter(type),
      );
    for (const type of ["image", "document"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new PlainAdapter(type),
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
    mkdirSync(file(""), { recursive: true });
    mkdirSync(server(""), { recursive: true });
    sync = new DirectorySync({
      syncPath: file(""),
      entityService: service,
      logger,
      deleteOnFileRemoval: true,
      conflicts: {
        base: memorySyncBase(),
        record: async (): Promise<boolean> => true,
        report: async (): Promise<void> => undefined,
      },
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  it("imports no note through a link, and says which link it left", async () => {
    write(server("secret.txt"), "the server's secret\n");
    write(server("more/inside.md"), "another secret\n");
    write(file("post/real.md"), "A real post\n");
    link("leak.md", server("secret.txt"));
    link("post/linked", server("more"));

    // As the watcher asks, which followed both links.
    const result = await sync.importEntities([
      "leak.md",
      "post/linked/inside.md",
      "post/real.md",
    ]);

    expect(await stored("note", "leak")).toBeNull();
    expect(await stored("post", "linked:inside")).toBeNull();
    expect((await stored("post", "real"))?.content).toBe("A real post\n");
    expect(issuesOf(result)).toEqual([
      ["leak.md", true],
      ["post/linked/inside.md", true],
    ]);
    expect(result.issues?.[0]?.message).toContain("leak.md");
    expect(result.issues?.[1]?.message).toContain("post/linked");
  });

  it("sets aside no file outside the folder that it cannot read", async () => {
    write(server("more/inside.md"), "invalid\n");
    link("post/linked", server("more"));

    await sync.importEntities(["post/linked/inside.md"]);

    expect(readFileSync(server("more/inside.md"), "utf8")).toBe("invalid\n");
    expect(existsSync(server("more/inside.md.invalid"))).toBe(false);
  });

  it("writes its error log through no link", async () => {
    write(server("app.env"), "KEY=value\n");
    link(".import-errors.log", server("app.env"));
    write(file("post/bad.md"), "invalid\n");

    const result = await sync.importEntities(["post/bad.md"]);

    expect(readFileSync(server("app.env"), "utf8")).toBe("KEY=value\n");
    expect(result.quarantinedFiles).toEqual(["post/bad.md"]);
  });

  it("moves no file into or out of a linked folder", async () => {
    write(server("notes/x.md"), "the server's\n");
    link("note", server("notes"));
    write(file("post/y.md"), "the brain's\n");
    link("image", server("notes"));

    expect(
      await failureOf(sync.fileOps.moveEntityFile("note/x.md", "x.md")),
    ).toContain("symbolic link");
    expect(
      await failureOf(sync.fileOps.moveEntityFile("post/y.md", "image/y.md")),
    ).toContain("symbolic link");

    expect(readFileSync(server("notes/x.md"), "utf8")).toBe("the server's\n");
    expect(existsSync(file("x.md"))).toBe(false);
    expect(existsSync(server("notes/y.md"))).toBe(false);
    expect(existsSync(file("post/y.md"))).toBe(true);
  });

  it("exports neither through a linked folder nor over a linked file", async () => {
    write(server("motd"), "the server's\n");
    mkdirSync(server("posts"));
    link("post", server("posts"));
    link("motd.md", server("motd"));

    expect(
      await failureOf(sync.writeEntityFile(await create("post", "a", "A\n"))),
    ).toContain("post is a symbolic link");
    expect(
      await failureOf(
        sync.writeEntityFile(await create("note", "motd", "Mine\n")),
      ),
    ).toContain("motd.md is a symbolic link");

    expect(existsSync(server("posts/a.md"))).toBe(false);
    expect(readFileSync(server("motd"), "utf8")).toBe("the server's\n");
    expect(isLink("motd.md")).toBe(true);
  });

  it("makes no folder behind a link", async () => {
    mkdirSync(server("posts"));
    link("post", server("posts"));

    await failureOf(
      sync.writeEntityFile(await create("post", "2026:a", "A\n")),
    );

    expect(existsSync(server("posts/2026"))).toBe(false);
  });

  it("removes no file behind a link when its entry is deleted", async () => {
    write(server("posts/a.md"), "the server's\n");
    link("post", server("posts"));
    link("gone.md", server("posts/a.md"));

    await sync.removeEntityFiles("post", "a");
    await sync.removeEntityFiles("note", "gone");

    expect(readFileSync(server("posts/a.md"), "utf8")).toBe("the server's\n");
    expect(isLink("gone.md")).toBe(true);
  });

  it("deletes no entry whose file a link stands in front of", async () => {
    await sync.writeEntityFile(await create("post", "a", "A\n"));
    await sync.writeEntityFile(await create("note", "b", "B\n"));
    rmSync(file("post"), { recursive: true });
    rmSync(file("b.md"));
    // The folder leads to one without the file, and the note nowhere at all.
    mkdirSync(server("empty"));
    link("post", server("empty"));
    link("b.md", server("nowhere"));

    const removed = new DirectoryDeleteJobHandler(
      createSilentLogger(),
      createMockServicePluginContext(),
      sync,
    );
    await removed.process(
      { entityType: "post", entityId: "a", filePath: file("post/a.md") },
      "job",
      createMockProgressReporter(),
    );
    const cleanup = await sync.removeOrphanedEntities();

    expect(cleanup.deleted).toBe(0);
    expect((await stored("post", "a"))?.content).toBe("A\n");
    expect((await stored("note", "b"))?.content).toBe("B\n");
  });

  it("reads no details or image beside a file through a link", async () => {
    write(file("document/report.pdf"), TINY_PDF_BYTES);
    write(server("details.json"), JSON.stringify({ title: "the server's" }));
    link("document/report.pdf.meta.json", server("details.json"));
    write(server("photo.png"), TINY_PNG_BYTES);
    link("image/photo.png", server("photo.png"));

    const result = await sync.importEntities([
      "document/report.pdf",
      "image/photo.png",
    ]);

    expect(await stored("document", "report")).toBeNull();
    expect(await stored("image", "photo")).toBeNull();
    expect(issuesOf(result)).toEqual([
      ["document/report.pdf", true],
      ["image/photo.png", true],
    ]);
  });

  it("copies seed content through no link", async () => {
    write(server("app.env"), "KEY=value\n");
    write(join(root, "seed/welcome.md"), "Welcome\n");
    const mark = ".seed-content.brains-write";
    link(mark, server("app.env"));

    await failureOf(
      copySeedContentIfNeeded(
        file(""),
        createSilentLogger(),
        join(root, "seed"),
      ),
    );

    expect(readFileSync(server("app.env"), "utf8")).toBe("KEY=value\n");
  });
});
