import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ContentVisibility } from "@brains/contracts";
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
import type { BaseEntity } from "@brains/plugins";
import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { CoverImageConversionJobHandler } from "../src/handlers/image-conversion-handler";
import { InlineImageConversionJobHandler } from "../src/handlers/inline-image-conversion-handler";
import { DirectorySync } from "../src/lib/directory-sync";
import type { JobRequest } from "../src/types";
import { TINY_PNG_DATA_URL } from "./fixtures";

const COVER = "https://img.example/a.png";
const LETTER = "https://img.example/b.png";

/** Real storage, the real import and the real jobs; only the fetch is fake. */
describe("images fetched for an imported note", () => {
  let root: string;
  let service: EntityService;
  let sync: DirectorySync;
  let queued: JobRequest[];
  let fetched: string[];

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "images-of-private-notes-"));
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note", { hasBody: true }),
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
    const syncPath = join(root, "brain-data");
    mkdirSync(syncPath, { recursive: true });
    sync = new DirectorySync({ syncPath, entityService: service, logger });
    queued = [];
    fetched = [];
    sync.setJobQueueCallback(async (job) => {
      queued.push(job);
      return "job";
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  const fileOf = (id: string): string => join(root, "brain-data", `${id}.md`);
  const write = (id: string, level: string): void => {
    writeFileSync(
      fileOf(id),
      `---
title: Settlement with Anna
slug: ${id}
visibility: ${level}
coverImageUrl: ${COVER}
---

Private.

![Scan of the signed letter](${LETTER})
`,
    );
  };

  /** Runs what the import queued, in order. */
  const runQueued = async (): Promise<unknown[]> => {
    const logger = createSilentLogger();
    const context = {
      ...createMockServicePluginContext(),
      entityService: service,
    };
    const fetcher = async (url: string): Promise<string> => {
      fetched.push(url);
      return TINY_PNG_DATA_URL;
    };
    const progress = CallbackProgressReporter.from(async () => {});
    if (!progress) throw new Error("No progress");
    return queued.splice(0).reduce<Promise<unknown[]>>(async (before, job) => {
      const done = await before;
      if (job.type === "cover-image-convert")
        return [
          ...done,
          await new CoverImageConversionJobHandler(
            context,
            logger,
            sync.fileOps,
            fetcher,
          ).process(job.data, "cover", progress),
        ];
      if (job.type === "inline-image-convert")
        return [
          ...done,
          await new InlineImageConversionJobHandler(
            context,
            logger,
            sync.fileOps,
            fetcher,
          ).process(job.data, "inline", progress),
        ];
      return done;
    }, Promise.resolve([]));
  };
  const imagesFor = (
    visibilityScope: ContentVisibility,
  ): Promise<BaseEntity[]> =>
    service.listEntities({
      entityType: "image",
      options: { filter: { visibilityScope } },
    });
  const ids = async (scope: ContentVisibility): Promise<string[]> =>
    (await imagesFor(scope)).map(({ id }) => id).sort();

  /** Saves a note's file at another level; the images anyone may read then. */
  const turn = async (id: string, level: string): Promise<string[]> => {
    const text = readFileSync(fileOf(id), "utf8");
    expect(text).toMatch(/^visibility: \w+$/m);
    writeFileSync(
      fileOf(id),
      text.replace(/^visibility: \w+$/m, `visibility: ${level}`),
    );
    await sync.importEntities();
    return ids("public");
  };

  it.each(["restricted", "shared"] as const)(
    "are read by nobody who may not read a %s note, before and after it names them",
    async (level) => {
      write("anna", level);
      await sync.importEntities();
      expect(await runQueued()).toEqual([
        { success: true, imageId: "anna-cover" },
        { success: true, convertedCount: 1 },
      ]);

      expect(await ids("public")).toEqual([]);
      expect(await ids("shared")).toEqual(
        level === "shared" ? ["anna-cover", "anna-inline-0"] : [],
      );
      expect(
        (await imagesFor("restricted")).map(({ visibility }) => visibility),
      ).toEqual([level, level]);

      await sync.importEntities();
      expect(await ids("public")).toEqual([]);
      expect(readFileSync(fileOf("anna"), "utf8")).toContain(
        "coverImageId: anna-cover",
      );
    },
  );

  it("are kept for the group the note is kept for", async () => {
    await service.createEntity({
      entity: {
        id: "anna",
        entityType: "note",
        content: "Private.",
        metadata: {},
        visibility: "restricted",
        groups: ["grp_board"],
      },
    });
    write("anna", "restricted");
    await sync.importEntities();
    await runQueued();
    expect((await imagesFor("restricted")).map(({ groups }) => groups)).toEqual(
      [["grp_board"], ["grp_board"]],
    );
  });

  it("are public with a public note, and reused by the next one", async () => {
    write("anna", "public");
    await sync.importEntities();
    await runQueued();
    expect(await ids("public")).toEqual(["anna-cover", "anna-inline-0"]);

    write("bob", "public");
    await sync.importEntities();
    await runQueued();
    expect(await ids("public")).toEqual(["anna-cover", "anna-inline-0"]);
    expect(fetched).toEqual([COVER, LETTER]);

    // They came from both notes, and are for whoever may read one of them.
    expect(await turn("anna", "restricted")).toEqual([
      "anna-cover",
      "anna-inline-0",
    ]);
    expect(await turn("bob", "restricted")).toEqual([]);
  });

  it("leave an image that was in the library by itself on its own", async () => {
    await service.createEntity({
      entity: {
        id: "logo",
        entityType: "image",
        content: TINY_PNG_DATA_URL,
        metadata: { sourceUrl: COVER },
      },
    });
    write("anna", "public");
    await sync.importEntities();
    await runQueued();
    await sync.importEntities();
    expect(readFileSync(fileOf("anna"), "utf8")).toContain(
      "coverImageId: logo",
    );
    expect(await turn("anna", "restricted")).toEqual(["logo"]);
  });

  it("are not found again through the address another private note took them from", async () => {
    write("anna", "restricted");
    await sync.importEntities();
    await runQueued();

    write("bob", "public");
    await sync.importEntities();
    await runQueued();
    expect(await ids("public")).toEqual(["bob-cover", "bob-inline-0"]);
    expect(readFileSync(fileOf("bob"), "utf8")).not.toContain("anna-");
  });

  it("are found again by the note's own job when it runs twice", async () => {
    write("anna", "restricted");
    await sync.importEntities();
    const jobs = [...queued];
    await runQueued();

    write("anna", "restricted");
    queued.push(...jobs);
    await runQueued();
    expect(await ids("restricted")).toEqual(["anna-cover", "anna-inline-0"]);
    expect(fetched).toEqual([COVER, LETTER]);
  });

  it("follow the note when it is made private, and when it is public again", async () => {
    write("anna", "public");
    await sync.importEntities();
    await runQueued();
    await sync.importEntities();

    expect(await turn("anna", "restricted")).toEqual([]);
    expect(await turn("anna", "public")).toEqual([
      "anna-cover",
      "anna-inline-0",
    ]);
  });

  it("are not fetched for a note that is gone", async () => {
    write("anna", "restricted");
    await sync.importEntities();
    await service.deleteEntity({ entityType: "note", id: "anna" });
    expect(await runQueued()).toMatchObject([
      { success: false },
      { success: false },
    ]);
    expect(fetched).toEqual([]);
    expect(await ids("restricted")).toEqual([]);
  });
});
