import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { existsSync, promises as fs } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { strFromU8, unzipSync } from "fflate";
import { siteBuildStagingContract } from "@brains/contracts";
import documentPackage from "@brains/document-plugin";
import { assetRefSchema } from "@brains/entity-service";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { createBookPlugins } from "./book-plugins";
import { book, section } from "./helpers/books";
import { fetchBookData } from "../src/datasources/book-datasource";
import { bookEpubDocumentId } from "../src/lib/book-epub";
import { keptBookEpub } from "../src/lib/book-epub-staging";

describe("book EPUB", () => {
  let harness: PluginTestHarness;
  let outputDir: string;
  const failures: string[] = [];

  const stage = (): Promise<unknown> =>
    harness.sendMessage(
      siteBuildStagingContract.name,
      {
        outputDir,
        environment: "production",
        routesBuilt: 1,
        siteConfig: { title: "Erfundene Bibliothek" },
        generateEntityUrl: (_type: string, slug: string): string =>
          `/books/${slug}`,
        renderMarkdown: (markdown: string): string => markdown,
        reportFailure: (detail: string): void => {
          failures.push(detail);
        },
      },
      "site-builder",
      true,
    );

  /** The document type, as a brain with books composes it. */
  const installDocuments = async (): Promise<void> => {
    for (const plugin of instantiatePluginPackageDefinition(
      documentPackage,
      {},
      { name: "@brains/document-plugin", version: "0.0.0-test" },
      { pluginId: "document" },
    ))
      await harness.installPlugin(plugin);
  };

  /** Run the job a change asks for, as the worker runs it. */
  const keep = async (bookId: string): Promise<unknown> => {
    const handler = harness
      .getMockShell()
      .getJobQueueService()
      .getHandler("document:generate");
    if (!handler) throw new Error("document:generate is not registered");
    const reporter = CallbackProgressReporter.from(async () => undefined);
    if (!reporter) throw new Error("no reporter");
    const data = handler.validateAndParse({
      sourceEntityType: "book",
      sourceEntityId: bookId,
      attachmentType: "epub",
      documentId: bookEpubDocumentId(bookId),
      filename: `${bookId}.epub`,
      visibility: "public",
    });
    if (data === null) throw new Error("invalid job data");
    return handler.process(data, "job", reporter, new AbortController().signal);
  };

  const keptDocument = (
    bookId: string,
  ): ReturnType<
    ReturnType<PluginTestHarness["getEntityService"]>["getEntity"]
  > =>
    harness.getEntityService().getEntity({
      entityType: "document",
      id: bookEpubDocumentId(bookId),
      visibilityScope: "restricted",
    });

  const keptBytes = async (bookId: string): Promise<Buffer> =>
    Buffer.from(
      await harness
        .getEntityService()
        .readAsset(assetRefSchema.parse((await keptDocument(bookId))?.content)),
    );

  /** The files of the EPUB kept for one book. */
  const keptBook = async (id: string): Promise<(path: string) => string> => {
    await keep(id);
    const files = unzipSync(await keptBytes(id));
    return (path) => {
      const file = files[path];
      if (!file) throw new Error(`no ${path} in ${id}.epub`);
      return strFromU8(file);
    };
  };

  const queued = (): Promise<Array<Record<string, unknown>>> =>
    harness
      .getMockShell()
      .getJobQueueService()
      .getActiveJobs(["document:generate"])
      .then((jobs) => jobs.map((job) => JSON.parse(job.data)));

  const changed = (
    channel: "entity:created" | "entity:updated" | "entity:deleted",
    entity: { id: string; entityType: string; visibility?: string },
    withEntity = true,
  ): Promise<unknown> =>
    harness.sendMessage(
      channel,
      {
        entityType: entity.entityType,
        entityId: entity.id,
        ...(withEntity && { entity }),
      },
      "entity-service",
      true,
    );

  beforeEach(async () => {
    failures.length = 0;
    outputDir = await fs.mkdtemp(join(tmpdir(), "book-epub-"));
    harness = createPluginHarness({
      dataDir: await fs.mkdtemp(join(tmpdir(), "book-epub-data-")),
    });
    await installDocuments();
    for (const plugin of createBookPlugins())
      await harness.installPlugin(plugin);
    const entities = harness.getEntityService();
    await entities.createEntity({
      entity: book("erstes", "Erstes Buch"),
      options: { contentForm: "document" },
    });
    await entities.createEntity({
      entity: section("erstes:00002-mitte", "erstes", 2, "Mitte"),
      options: { contentForm: "document" },
    });
    await entities.createEntity({
      entity: section("erstes:00001-vorrede", "erstes", 1, "Vorrede"),
      options: { contentForm: "document" },
    });
    await entities.createEntity({
      entity: book("leeres", "Leeres Buch"),
      options: { contentForm: "document" },
    });
  });

  afterEach(async () => {
    await fs.rm(outputDir, { recursive: true, force: true });
  });

  it("registers the book view in the EPUB format", () => {
    expect(
      harness.getEntityContext("book").views.hasRenderer("book:epub", "epub"),
    ).toBe(true);
  });

  describe("made from a book", () => {
    it("carries its sections in reading order, as a document made from the book", async () => {
      const file = await keptBook("erstes");

      expect(file("OEBPS/chapter-1.xhtml")).toContain("Vorrede");
      expect(file("OEBPS/chapter-1.xhtml")).toContain("Erfundener Text 1.");
      // The text alone: the site's styling means nothing in a reader.
      expect(file("OEBPS/chapter-1.xhtml")).not.toContain("prose");
      expect(file("OEBPS/chapter-2.xhtml")).toContain("Mitte");
      const document = await keptDocument("erstes");
      expect(document?.visibility).toBe("public");
      expect(document?.metadata).toMatchObject({
        mimeType: "application/epub+zip",
        filename: "erstes.epub",
        // Two sections and the colophon.
        sectionCount: 3,
        origin: "rendered",
        sourceEntityType: "book",
        sourceEntityId: "erstes",
        attachmentType: "epub",
      });
    });

    it("joins a section split over several entries into one chapter", async () => {
      const entities = harness.getEntityService();
      await entities.createEntity({
        entity: book("geteilt", "Geteiltes Buch", "\ncontinuations: [2]"),
        options: { contentForm: "document" },
      });
      for (const [order, title] of [
        [1, "Lang"],
        [2, "Lang"],
        [3, "Kurz"],
      ] as const) {
        await entities.createEntity({
          entity: section(`geteilt:0000${order}`, "geteilt", order, title),
          options: { contentForm: "document" },
        });
      }

      const file = await keptBook("geteilt");

      expect(file("OEBPS/chapter-1.xhtml")).toContain("Erfundener Text 1.");
      expect(file("OEBPS/chapter-1.xhtml")).toContain("Erfundener Text 2.");
      expect(file("OEBPS/chapter-2.xhtml")).toContain("Erfundener Text 3.");
      expect(file("OEBPS/content.opf")).not.toContain("chapter-4");
    });

    it("nests the contents by headings, opening each heading once in the text", async () => {
      const entities = harness.getEntityService();
      await entities.createEntity({
        entity: book("teile", "Buch in Teilen"),
        options: { contentForm: "document" },
      });
      for (const [order, headings] of [
        [1, ["Erster Theil"]],
        [2, ["Erster Theil"]],
        [3, ["Zweiter Theil"]],
      ] as const) {
        await entities.createEntity({
          entity: section(
            `teile:0000${order}`,
            "teile",
            order,
            `Abschnitt ${order}`,
            `T-${order}`,
            [...headings],
          ),
          options: { contentForm: "document" },
        });
      }

      const file = await keptBook("teile");

      expect(file("OEBPS/chapter-1.xhtml")).toContain("<h1>Erster Theil</h1>");
      expect(file("OEBPS/chapter-2.xhtml")).not.toContain("Erster Theil</h1>");
      expect(file("OEBPS/chapter-3.xhtml")).toContain("<h1>Zweiter Theil</h1>");
    });

    it("closes with a colophon naming the edition, its source and its license", async () => {
      const file = await keptBook("erstes");
      const colophon = file("OEBPS/chapter-3.xhtml");

      for (const fact of [
        "Colophon",
        "Erfundener Autor",
        "1888",
        "Testausgabe",
        "https://example.org/erstes",
        "Public domain",
      ])
        expect(colophon).toContain(fact);
    });

    it("is not made again for an unchanged book", async () => {
      await keep("erstes");
      const first = await keptBytes("erstes");

      expect(await keep("erstes")).toMatchObject({ reused: true });
      expect(await keptBytes("erstes")).toEqual(first);
    });

    it("is made again, over the same document, when a section changes", async () => {
      await keep("erstes");
      const entities = harness.getEntityService();
      const changedSection = section(
        "erstes:00002-mitte",
        "erstes",
        2,
        "Mitte",
      );
      await entities.updateEntity({
        entity: {
          ...changedSection,
          content: changedSection.content.replace(
            "Erfundener Text 2.",
            "Neu gesetzter Text.",
          ),
          contentHash: "changed",
        },
        options: { contentForm: "document" },
      });

      expect(await keep("erstes")).toMatchObject({
        documentId: "erstes-epub",
        reused: false,
      });

      const files = unzipSync(await keptBytes("erstes"));
      expect(
        strFromU8(files["OEBPS/chapter-2.xhtml"] ?? new Uint8Array()),
      ).toContain("Neu gesetzter Text.");
      expect(
        await entities.listEntities({
          entityType: "document",
          options: { filter: { visibilityScope: "restricted" } },
        }),
      ).toHaveLength(1);
    });
  });

  describe("for a book with a very long name", () => {
    // A document's id is at most 80 characters; a title can run longer.
    const long =
      "resolutions-of-the-conference-of-delegates-of-the-international-working-mens-association";

    beforeEach(async () => {
      const entities = harness.getEntityService();
      await entities.createEntity({
        entity: book(long, "Resolutions"),
        options: { contentForm: "document" },
      });
      await entities.createEntity({
        entity: section(`${long}:00001-erstes`, long, 1, "Erstes"),
        options: { contentForm: "document" },
      });
    });

    it("is kept as one document the build finds, and is not made twice", async () => {
      const first = await keep(long);
      const second = await keep(long);

      expect(first).toMatchObject({ reused: false });
      expect(second).toMatchObject({ reused: true });
      const reads = harness.getEntityService();
      expect(await keptBookEpub(reads, long)).toBeDefined();
      await stage();
      expect(failures).toEqual([]);
      expect(existsSync(join(outputDir, "books", `${long}.epub`))).toBe(true);
    });

    it("is asked for under the id the document is stored as", async () => {
      await changed("entity:updated", book(long, "Resolutions"));
      const [job] = await queued();
      await keep(long);

      const documents = await harness.getEntityService().listEntities({
        entityType: "document",
        options: { filter: { visibilityScope: "restricted" } },
      });
      expect(documents.map((document) => document.id)).toEqual([
        String(job?.["documentId"]),
      ]);
      expect(String(job?.["documentId"]).length).toBeLessThanOrEqual(80);
    });
  });

  describe("kept when a book changes", () => {
    it("asks for a public book's EPUB when the book or one of its sections changes", async () => {
      await changed("entity:updated", book("erstes", "Erstes Buch"));
      await changed(
        "entity:created",
        section("erstes:00003-ende", "erstes", 3, "Ende"),
      );

      const jobs = await queued();
      expect(jobs.length).toBeGreaterThan(0);
      for (const job of jobs)
        expect(job).toMatchObject({
          sourceEntityType: "book",
          sourceEntityId: "erstes",
          attachmentType: "epub",
          documentId: "erstes-epub",
          filename: "erstes.epub",
          title: "Erstes Buch",
          visibility: "public",
        });
    });

    it("asks for nothing for a book without sections", async () => {
      await changed("entity:updated", book("leeres", "Leeres Buch"));

      expect(await queued()).toEqual([]);
    });

    it("asks for every public book's EPUB once the brain's content has settled", async () => {
      await harness.sendMessage(
        "system:startup-content:settled",
        {},
        "shell",
        true,
      );

      expect((await queued()).map((job) => job["sourceEntityId"])).toEqual([
        "erstes",
      ]);
    });

    it("withdraws the EPUB from the public when its book is", async () => {
      await keep("erstes");
      const entities = harness.getEntityService();
      const withdrawn = { ...book("erstes", "Erstes Buch") };
      await entities.updateEntity({
        entity: { ...withdrawn, visibility: "restricted" },
      });

      await changed("entity:updated", {
        ...withdrawn,
        visibility: "restricted",
      });

      expect((await keptDocument("erstes"))?.visibility).toBe("restricted");
      expect(await queued()).toEqual([]);
    });

    it("withdraws the EPUB once the public can read none of its sections", async () => {
      await keep("erstes");
      const entities = harness.getEntityService();
      const [mitte, vorrede] = [
        section("erstes:00002-mitte", "erstes", 2, "Mitte"),
        section("erstes:00001-vorrede", "erstes", 1, "Vorrede"),
      ];
      await entities.deleteEntity({
        entityType: "book-section",
        id: mitte.id,
      });
      await entities.updateEntity({
        entity: { ...vorrede, visibility: "restricted" },
      });

      await changed("entity:updated", vorrede);

      expect((await keptDocument("erstes"))?.visibility).toBe("restricted");
      expect(await queued()).toEqual([]);
    });

    it("withdraws an EPUB that was finished after its book was hidden", async () => {
      await keep("erstes");
      await harness.getEntityService().updateEntity({
        entity: { ...book("erstes", "Erstes Buch"), visibility: "restricted" },
      });
      const late = await keptDocument("erstes");
      if (!late) throw new Error("no EPUB");

      await changed("entity:updated", late);

      expect((await keptDocument("erstes"))?.visibility).toBe("restricted");
    });

    it("removes an EPUB that was finished after its book was deleted", async () => {
      await keep("erstes");
      await harness
        .getEntityService()
        .deleteEntity({ entityType: "book", id: "erstes" });
      const late = await keptDocument("erstes");
      if (!late) throw new Error("no EPUB");

      await changed("entity:created", late);

      expect(await keptDocument("erstes")).toBeNull();
    });

    it("asks for nothing when a public book's EPUB was made", async () => {
      await keep("erstes");
      const made = await keptDocument("erstes");
      if (!made) throw new Error("no EPUB");

      await changed("entity:created", made);

      expect((await keptDocument("erstes"))?.visibility).toBe("public");
      expect(await queued()).toEqual([]);
    });

    it("removes the EPUB of a book that is gone once the brain's content has settled", async () => {
      await keep("erstes");
      await harness
        .getEntityService()
        .deleteEntity({ entityType: "book", id: "erstes" });

      await harness.sendMessage(
        "system:startup-content:settled",
        {},
        "shell",
        true,
      );

      expect(await keptDocument("erstes")).toBeNull();
    });

    it("removes the EPUB with its book", async () => {
      await keep("erstes");
      await harness
        .getEntityService()
        .deleteEntity({ entityType: "book", id: "erstes" });

      await changed("entity:deleted", book("erstes", "Erstes Buch"), false);

      expect(await keptDocument("erstes")).toBeNull();
    });
  });

  describe("in a site build", () => {
    it("is carried beside the book's title page, as kept", async () => {
      await keep("erstes");

      await stage();

      expect(failures).toEqual([]);
      const carried = await fs.readFile(
        join(outputDir, "books", "erstes.epub"),
      );
      expect(carried.equals(await keptBytes("erstes"))).toBe(true);
    });

    it("is not made by the build: a book whose EPUB is not kept yet has none", async () => {
      await stage();

      expect(failures).toEqual([]);
      expect(existsSync(join(outputDir, "books", "erstes.epub"))).toBe(false);
    });

    it("is offered on the book's page only when it is kept", async () => {
      const reads = harness.getEntityService();
      const page = async (): Promise<unknown> =>
        fetchBookData(
          { entityType: "book", query: { id: "erstes" } },
          reads,
          async (bookId) => (await keptBookEpub(reads, bookId)) !== undefined,
        );

      expect(await page()).toMatchObject({ epub: false });
      await keep("erstes");
      expect(await page()).toMatchObject({ epub: true });
    });

    it("is never another document that happens to bear its name", async () => {
      const entities = harness.getEntityService();
      const { ref } = await entities.stageAsset(
        Buffer.from("%PDF-1.4\n%%EOF\n"),
      );
      await entities.createEntity({
        entity: {
          id: "erstes-epub",
          entityType: "document",
          content: ref,
          metadata: {
            mimeType: "application/pdf",
            filename: "erstes-epub.pdf",
            origin: "uploaded",
          },
          visibility: "public",
        },
      });

      await stage();

      expect(existsSync(join(outputDir, "books", "erstes.epub"))).toBe(false);
    });
  });
});
