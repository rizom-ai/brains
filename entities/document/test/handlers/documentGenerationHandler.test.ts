import { beforeEach, describe, expect, it } from "bun:test";
import { testEpub } from "@brains/document/test";
import {
  CallbackProgressReporter,
  type ProgressReporter,
} from "@brains/utils/progress";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  emptyFrontmatterSchema,
  type BaseEntity,
  type MockShell,
  type ServicePluginContext,
} from "@brains/plugins/test";
import { createMockLogger, createSilentLogger } from "@brains/test-utils";
import { createPdfDataUrl } from "@brains/document";
import { assetRefSchema } from "@brains/entity-service";
import type { Logger } from "@brains/utils/logger";
import {
  getDocumentId,
  type DocumentGenerationHandlerDeps,
  type DocumentGenerationResult,
  type RenderPdf,
} from "../../src";
import { z } from "@brains/utils/zod";

const resultSchema = z.object({
  success: z.literal(true),
  documentId: z.string(),
  reused: z.boolean(),
});
import { documentPlugin } from "../document-plugin";

const socialPostStubSchema = baseEntitySchema;

type SocialPostStub = BaseEntity;

class SocialPostStubAdapter extends BaseEntityAdapter<SocialPostStub> {
  constructor() {
    super({
      entityType: "social-post",
      purpose: "Test entity for unit tests.",
      schema: socialPostStubSchema,
      frontmatterSchema: emptyFrontmatterSchema,
    });
  }

  public fromMarkdown(content: string): Partial<SocialPostStub> {
    return { entityType: "social-post", content };
  }
}

const pdfBuffer = Buffer.from("%PDF-1.7\n%carousel");

function progressReporter(): ProgressReporter {
  const reporter = CallbackProgressReporter.from(async () => undefined);
  if (!reporter) throw new Error("Failed to create progress reporter");
  return reporter;
}

function expectErrorMessage(error: unknown, message: string): void {
  if (!(error instanceof Error)) {
    throw new Error("Expected an Error to be thrown");
  }
  expect(error.message).toContain(message);
}

// The renderer the installed job renders with, as each test gives it.
let currentRenderPdf: RenderPdf = async (): Promise<Buffer> => {
  throw new Error("No renderer given");
};
let shell: MockShell;
let shellLogger: ReturnType<typeof createMockLogger>;

/**
 * The installed `document:generate` job, run as the worker runs it: its
 * data parsed by its contract, then processed. The renderer is the test's;
 * the job logs through the package's logger.
 */
function DocumentGenerationJob(
  _logger: Logger,
  _context: ServicePluginContext,
  deps: DocumentGenerationHandlerDeps,
): {
  process(
    data: unknown,
    jobId: string,
    reporter: ProgressReporter,
  ): Promise<DocumentGenerationResult>;
} {
  if (deps.renderPdf) currentRenderPdf = deps.renderPdf;
  return {
    process: async (
      data,
      jobId,
      reporter,
    ): Promise<DocumentGenerationResult> => {
      const handler = shell
        .getJobQueueService()
        .getHandler("document:generate");
      if (!handler) throw new Error("document:generate is not registered");
      const parsed = handler.validateAndParse(data);
      if (parsed === null) throw new Error("Invalid document:generate data");
      return resultSchema.parse(
        await handler.process(
          parsed,
          jobId,
          reporter,
          new AbortController().signal,
        ),
      );
    },
  };
}

/**
 * A generated document's bytes: stored as an asset, never inline, and
 * read back through its reference.
 */
async function generatedPdf(
  document: { content: string } | null | undefined,
): Promise<Buffer> {
  const ref = assetRefSchema.parse(document?.content);
  return Buffer.from(await shell.getEntityService().readAsset(ref));
}

describe("DocumentGenerationJobHandler", () => {
  let context: ServicePluginContext;

  beforeEach(async (): Promise<void> => {
    shellLogger = createMockLogger();
    shell = createMockShell({ logger: shellLogger });
    await documentPlugin({
      renderPdf: (url, options) => currentRenderPdf(url, options),
    }).register(shell);
    shell
      .getEntityRegistry()
      .registerEntityType(
        "social-post",
        socialPostStubSchema,
        new SocialPostStubAdapter(),
      );
    context = createServicePluginContext(shell, "document");
  });

  it("renders and stores a generated PDF document", async () => {
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => pdfBuffer,
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        filename: "carousel.pdf",
        pageCount: 3,
        maxPageCount: 10,
        maxBytes: 1024,
        timeoutMs: 1000,
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toEqual({
      success: true,
      documentId: "carousel",
      reused: false,
    });

    const document = await context.entityService.getEntity({
      entityType: "document",
      id: "carousel",
    });
    expect(await generatedPdf(document)).toEqual(Buffer.from(pdfBuffer));
    expect(document?.metadata).toMatchObject({
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      pageCount: 3,
      sourceEntityType: "social-post",
      sourceEntityId: "post-1",
      attachmentType: "carousel",
      // A view of its source entry.
      origin: "rendered",
    });
  });

  it("updates an existing pending document when generation completes", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "carousel",
        entityType: "document",
        content: createPdfDataUrl(Buffer.from("%PDF-1.4\n%pending")),
        metadata: {
          title: "carousel",
          mimeType: "application/pdf",
          filename: "carousel.pdf",
          status: "pending",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
        },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => pdfBuffer,
    });

    await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        filename: "carousel.pdf",
      },
      "job-1",
      progressReporter(),
    );

    const document = await context.entityService.getEntity({
      entityType: "document",
      id: "carousel",
    });
    expect(await generatedPdf(document)).toEqual(Buffer.from(pdfBuffer));
    expect(document?.metadata).toMatchObject({
      status: "draft",
      filename: "carousel.pdf",
      sourceEntityType: "social-post",
      sourceEntityId: "post-1",
      attachmentType: "carousel",
    });
  });

  it("marks a pending document failed when generation fails", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "carousel",
        entityType: "document",
        content: createPdfDataUrl(Buffer.from("%PDF-1.4\n%pending")),
        metadata: {
          title: "carousel",
          mimeType: "application/pdf",
          filename: "carousel.pdf",
          status: "pending",
        },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("render failed");
      },
    });

    try {
      await handler.process(
        {
          renderUrl: "http://localhost/_media/carousel/template/post-1",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          filename: "carousel.pdf",
        },
        "job-1",
        progressReporter(),
      );
    } catch (error) {
      expectErrorMessage(error, "render failed");
    }

    const document = await context.entityService.getEntity({
      entityType: "document",
      id: "carousel",
    });
    expect(document?.metadata).toMatchObject({
      status: "failed",
      processingError: expect.stringContaining("render failed"),
    });
  });

  it("marks a pending document failed when its job is refused before rendering", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "carousel",
        entityType: "document",
        content: createPdfDataUrl(Buffer.from("%PDF-1.4\n%pending")),
        metadata: {
          title: "carousel",
          mimeType: "application/pdf",
          filename: "carousel.pdf",
          status: "pending",
        },
      },
    });

    await expect(
      DocumentGenerationJob(createSilentLogger(), context, {}).process(
        {
          renderUrl: "http://localhost/_media/carousel/template/post-1",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          filename: "carousel.pdf",
          pageCount: 21,
        },
        "job-1",
        progressReporter(),
      ),
    ).rejects.toThrow("Refusing to render 21 page PDF");

    expect(
      (
        await context.entityService.getEntity({
          entityType: "document",
          id: "carousel",
        })
      )?.metadata["status"],
    ).toBe("failed");
  });

  it("reuses an existing document with the same dedup key", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "existing-doc",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "existing.pdf",
          dedupKey: "same-key",
        },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should not render");
      },
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "same-key",
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toEqual({
      success: true,
      documentId: "existing-doc",
      reused: true,
    });
  });

  it("creates the requested document id when a different deduped document exists", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "existing-doc",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "existing.pdf",
          dedupKey: "same-key",
        },
      },
    });

    const requestedPdf = Buffer.from("%PDF-1.7\n%requested");
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => requestedPdf,
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "same-key",
        documentId: "requested-carousel",
        filename: "requested-carousel.pdf",
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toEqual({
      success: true,
      documentId: "requested-carousel",
      reused: false,
    });
    const requested = await context.entityService.getEntity({
      entityType: "document",
      id: "requested-carousel",
    });
    expect(await generatedPdf(requested)).toEqual(Buffer.from(requestedPdf));

    const existing = await context.entityService.getEntity({
      entityType: "document",
      id: "existing-doc",
    });
    expect(existing?.content).toBe(createPdfDataUrl(pdfBuffer));
  });

  it("attaches a reused deduped document to the requested target", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "existing-doc",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "existing.pdf",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          dedupKey: "same-key",
        },
      },
    });
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        content: `---\ntitle: Test\n---\nPost body`,
        metadata: { title: "Test" },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should not render");
      },
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "same-key",
        targetEntityType: "social-post",
        targetEntityId: "post-1",
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toEqual({
      success: true,
      documentId: "existing-doc",
      reused: true,
    });
    const post = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    expect(post?.content).toContain("id: existing-doc");
  });

  describe("retiring earlier renders", () => {
    const source = {
      sourceEntityType: "deck",
      sourceEntityId: "launch",
      attachmentType: "carousel",
    };
    const job = {
      ...source,
      renderUrl: "https://example.org/render",
      dedupKey: "next-key",
    };

    async function earlier(
      id: string,
      fields: Record<string, unknown> = {},
    ): Promise<void> {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "document",
          content: createPdfDataUrl(pdfBuffer),
          created: "2025-01-01T00:00:00Z",
          metadata: {
            ...source,
            filename: `${id}.pdf`,
            mimeType: "application/pdf",
            origin: "rendered",
            status: "draft",
            dedupKey: `key-${id}`,
            versionedRender: true,
            ...fields,
          },
        },
      });
    }

    const read = (id: string): Promise<BaseEntity | null> =>
      context.entityService.getEntity({ entityType: "document", id });
    const run = (
      options: Record<string, unknown> = {},
    ): Promise<DocumentGenerationResult> =>
      DocumentGenerationJob(createSilentLogger(), context, {
        renderPdf: async () => pdfBuffer,
      }).process({ ...job, ...options }, "render", progressReporter());

    it("retires only older versions of this attachment after a successful save", async () => {
      await earlier("previous-key", {
        dedupKey: "previous-key",
        versionedRender: undefined,
      });
      await earlier("previous-copy");
      await earlier("other-format", { attachmentType: "printable" });
      await earlier("other-deck", { sourceEntityId: "intro" });
      await earlier("upload", { origin: "uploaded" });
      await earlier("fixed-book", { versionedRender: undefined });
      await earlier("unfinished", { status: "pending" });
      await earlier("described", { descriptionSource: "owner" });
      const result = await run();
      expect((await read(result.documentId))?.metadata).toMatchObject({
        status: "draft",
        versionedRender: true,
      });
      expect(await read("previous-key")).toBeNull();
      expect(await read("previous-copy")).toBeNull();
      for (const id of [
        "other-format",
        "other-deck",
        "upload",
        "fixed-book",
        "unfinished",
        "described",
      ])
        expect(await read(id)).not.toBeNull();
    });

    it("keeps attachments in private drafts, published posts and chat, without rewriting a published target", async () => {
      for (const id of ["in-draft", "in-post", "in-chat", "unused"])
        await earlier(id);
      shell.setConversationService({
        ...shell.getConversationService(),
        mentionsArtifact: async (id) => id === "in-chat",
      });
      await context.entityService.createEntity({
        entity: {
          entityType: "social-post",
          id: "draft",
          visibility: "restricted",
          content: "Draft",
          metadata: { status: "draft", documents: [{ id: "in-draft" }] },
        },
      });
      const published =
        "---\nstatus: published\ndocuments:\n  - id: in-post\n---\nBody\n";
      await context.entityService.createEntity({
        entity: {
          entityType: "social-post",
          id: "published",
          content: published,
          metadata: {},
        },
      });
      await run({
        replace: true,
        targetEntityType: "social-post",
        targetEntityId: "published",
      });
      expect(
        (
          await context.entityService.getEntity({
            entityType: "social-post",
            id: "published",
          })
        )?.content,
      ).toBe(published);
      for (const id of ["in-draft", "in-post", "in-chat"])
        expect(await read(id)).not.toBeNull();
      expect(await read("unused")).toBeNull();
    });

    it("does not retire on a failed target link or a named, in-place render", async () => {
      await earlier("original");
      await expect(
        run({ targetEntityType: "social-post", targetEntityId: "missing" }),
      ).rejects.toThrow("Target entity not found");
      // The file is good; only the link to it was not made.
      const saved = (
        await context.entityService.listEntities({ entityType: "document" })
      ).filter(({ id }) => id !== "original");
      expect(saved.map(({ metadata }) => metadata["status"])).toEqual([
        "draft",
      ]);
      await run({ documentId: "pinned" });
      expect(await read("original")).not.toBeNull();
    });

    it("leaves both files usable if a reference check fails", async () => {
      await earlier("original");
      shell.setConversationService({
        ...shell.getConversationService(),
        mentionsArtifact: async () => {
          throw new Error("unavailable");
        },
      });
      const result = await run();
      expect((await read(result.documentId))?.metadata["status"]).toBe("draft");
      expect(await read("original")).not.toBeNull();
    });
  });

  it("replace true bypasses dedup and keeps a separately named artifact", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "existing-doc",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "existing.pdf",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          dedupKey: "same-key",
        },
      },
    });

    const replacementPdf = Buffer.from("%PDF-1.7\n%replacement");
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => replacementPdf,
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "same-key",
        replace: true,
      },
      "job-1",
      progressReporter(),
    );

    expect(result.success).toBe(true);
    expect(result.reused).toBe(false);
    expect(result.documentId).not.toBe("existing-doc");

    const existing = await context.entityService.getEntity({
      entityType: "document",
      id: "existing-doc",
    });
    expect(existing?.content).toBe(createPdfDataUrl(pdfBuffer));

    const replacement = await context.entityService.getEntity({
      entityType: "document",
      id: result.documentId,
    });
    expect(await generatedPdf(replacement)).toEqual(
      Buffer.from(replacementPdf),
    );
  });

  describe("an EPUB a source keeps current", () => {
    const epub = Buffer.from(testEpub({ chapters: 4 }));
    const job = {
      sourceEntityType: "social-post",
      sourceEntityId: "post-1",
      attachmentType: "epub",
      documentId: "post-1-epub",
      filename: "post-1.epub",
      visibility: "public",
    };

    function provide(
      key: () => string,
      bytes: () => Uint8Array = () => epub,
    ): { resolved: number } {
      const calls = { resolved: 0 };
      context.attachments.register("social-post", "epub", {
        resolve: async () => {
          calls.resolved += 1;
          return {
            type: "document",
            data: bytes(),
            mimeType: "application/epub+zip",
            filename: "from-provider.epub",
          };
        },
        key,
      });
      return calls;
    }

    const run = (): Promise<DocumentGenerationResult> =>
      DocumentGenerationJob(createSilentLogger(), context, {}).process(
        job,
        "job-epub",
        progressReporter(),
      );

    const stored = (): ReturnType<typeof context.entityService.getEntity> =>
      context.entityService.getEntity({
        entityType: "document",
        id: "post-1-epub",
      });

    it("is stored as an EPUB with its sections, public as asked", async () => {
      provide(() => "v1");

      expect(await run()).toEqual({
        success: true,
        documentId: "post-1-epub",
        reused: false,
      });

      const document = await stored();
      expect(await generatedPdf(document)).toEqual(epub);
      expect(document?.visibility).toBe("public");
      expect(document?.metadata).toMatchObject({
        mimeType: "application/epub+zip",
        sectionCount: 4,
        filename: "post-1.epub",
        origin: "rendered",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "epub",
      });
      expect(document?.metadata).not.toHaveProperty("pageCount");
    });

    it("is not made again while what it depends on is unchanged", async () => {
      const calls = provide(() => "v1");
      await run();

      expect(await run()).toMatchObject({ reused: true });
      expect(calls.resolved).toBe(1);
    });

    it("is made again, over the same document, when what it depends on changes", async () => {
      let key = "v1";
      let bytes: Uint8Array = epub;
      const calls = provide(
        () => key,
        () => bytes,
      );
      await run();
      key = "v2";
      bytes = Buffer.from(testEpub({ chapters: 5 }));

      expect(await run()).toMatchObject({
        documentId: "post-1-epub",
        reused: false,
      });

      expect(calls.resolved).toBe(2);
      expect((await stored())?.metadata).toMatchObject({ sectionCount: 5 });
      expect(
        await context.entityService.listEntities({ entityType: "document" }),
      ).toHaveLength(1);
    });

    /** Whoever may read the EPUB from now on, and what the brain marked. */
    async function readBy(
      visibility: "shared" | "restricted",
      metadata: Record<string, unknown> = {},
    ): Promise<void> {
      const document = await stored();
      if (!document) throw new Error("no EPUB stored");
      await context.entityService.updateEntity({
        entity: {
          ...document,
          visibility,
          metadata: { ...document.metadata, ...metadata },
        },
      });
    }

    const storedForAnyone = (): ReturnType<
      typeof context.entityService.getEntity
    > =>
      context.entityService.getEntity({
        entityType: "document",
        id: "post-1-epub",
        visibilityScope: "restricted",
      });

    it("keeps the readers a person chose, and is not made again for them", async () => {
      let key = "v1";
      const calls = provide(() => key);
      await run();
      await readBy("restricted");

      expect(await run()).toMatchObject({ reused: true });
      expect(calls.resolved).toBe(1);

      key = "v2";
      expect(await run()).toMatchObject({ reused: false });
      expect((await storedForAnyone())?.visibility).toBe("restricted");
    });

    it("is given back to the public when the brain withdrew it", async () => {
      provide(() => "v1");
      await run();
      await readBy("restricted", { withdrawn: true });

      expect(await run()).toMatchObject({ reused: false });

      const document = await storedForAnyone();
      expect(document?.visibility).toBe("public");
      expect(document?.metadata).not.toHaveProperty("withdrawn");
    });

    it("stays withdrawn when that happened while it was being made", async () => {
      let key = "v1";
      let meanwhile = async (): Promise<void> => {};
      context.attachments.register("social-post", "epub", {
        resolve: async () => {
          await meanwhile();
          return {
            type: "document",
            data: epub,
            mimeType: "application/epub+zip",
            filename: "from-provider.epub",
          };
        },
        key: () => key,
      });
      await run();
      key = "v2";
      meanwhile = (): Promise<void> =>
        readBy("restricted", { withdrawn: true });

      await run();

      const document = await storedForAnyone();
      expect(document?.visibility).toBe("restricted");
      expect(document?.metadata).toMatchObject({ withdrawn: true });
    });

    it("keeps the previous file and says why when making it again fails", async () => {
      let key = "v1";
      let fail = false;
      provide(
        () => key,
        () => {
          if (fail) throw new Error("the book would not render");
          return epub;
        },
      );
      await run();
      key = "v2";
      fail = true;

      await expect(run()).rejects.toThrow("the book would not render");
      await Bun.sleep(0);

      const document = await stored();
      expect(await generatedPdf(document)).toEqual(epub);
      expect(document?.metadata).toMatchObject({
        status: "failed",
        processingError: expect.stringContaining("the book would not render"),
      });
    });

    describe("withdrawn from the public with its source", () => {
      const source = {
        id: "post-1",
        entityType: "social-post",
        content: "# Post",
        metadata: {},
      };

      /** A kept EPUB, taken from the public, whose next making fails. */
      async function withdrawnThenFailing(
        sourceVisibility: "public" | "restricted",
      ): Promise<BaseEntity | null> {
        let key = "v1";
        let gone = false;
        provide(
          () => key,
          () => {
            if (gone) throw new Error("the public cannot read it");
            return epub;
          },
        );
        await run();
        await context.entityService.createEntity({
          entity: { ...source, visibility: sourceVisibility },
        });
        const document = await stored();
        if (!document) throw new Error("no EPUB stored");
        await context.entityService.updateEntity({
          entity: { ...document, visibility: "restricted" },
        });
        key = "v2";
        gone = true;
        await expect(run()).rejects.toThrow("the public cannot read it");
        return context.entityService.getEntity({
          entityType: "document",
          id: "post-1-epub",
          visibilityScope: "restricted",
        });
      }

      it("stays as it is when a job asked for before finds nothing to make", async () => {
        const document = await withdrawnThenFailing("restricted");

        expect(document?.visibility).toBe("restricted");
        expect(document?.metadata).toMatchObject({ status: "draft" });
        expect(document?.metadata).not.toHaveProperty("processingError");
        expect(await generatedPdf(document)).toEqual(epub);
      });

      it("says why making it failed once the public can read its source again", async () => {
        expect((await withdrawnThenFailing("public"))?.metadata).toMatchObject({
          status: "failed",
          processingError: "the public cannot read it",
        });
      });
    });

    it("is tried again after a failure, though what it depends on is the same", async () => {
      let fail = true;
      const calls = provide(
        () => "v1",
        () => {
          if (fail) throw new Error("not yet");
          return epub;
        },
      );
      // A first render stores the document a later failure is recorded on.
      fail = false;
      await run();
      fail = true;
      const again = DocumentGenerationJob(createSilentLogger(), context, {});
      await again
        .process({ ...job, replace: true }, "job-fail", progressReporter())
        .catch(() => undefined);
      fail = false;

      expect(await run()).toMatchObject({ reused: false });
      expect(calls.resolved).toBe(3);
      expect((await stored())?.metadata).toMatchObject({ status: "draft" });
    });
  });

  it("freezes a source-derived document attachment into a document entity", async () => {
    context.attachments.register("social-post", "carousel", {
      resolve: async () => ({
        type: "document",
        data: pdfBuffer,
        mimeType: "application/pdf",
        filename: "from-provider.pdf",
      }),
    });
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should resolve attachment instead of render URL");
      },
    });

    const result = await handler.process(
      {
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        documentId: "frozen-carousel",
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toEqual({
      success: true,
      documentId: "frozen-carousel",
      reused: false,
    });

    const document = await context.entityService.getEntity({
      entityType: "document",
      id: "frozen-carousel",
    });
    expect(await generatedPdf(document)).toEqual(Buffer.from(pdfBuffer));
    expect(document?.metadata).toMatchObject({
      filename: "from-provider.pdf",
      attachmentType: "carousel",
      origin: "rendered",
      sourceEntityType: "social-post",
      sourceEntityId: "post-1",
    });
  });

  it("includes the source content hash in attachment-derived dedup keys", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        content: `---\ntitle: Test\n---\nPost body`,
        metadata: { title: "Test" },
      },
    });
    context.attachments.register("social-post", "carousel", {
      resolve: async () => ({
        type: "document",
        data: pdfBuffer,
        mimeType: "application/pdf",
        filename: "from-provider.pdf",
      }),
    });
    const source = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    if (!source) throw new Error("source not created");

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should resolve attachment instead of render URL");
      },
    });

    await handler.process(
      {
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        documentId: "source-hash-doc",
      },
      "job-1",
      progressReporter(),
    );

    const document = await context.entityService.getEntity({
      entityType: "document",
      id: "source-hash-doc",
    });
    expect(document?.metadata["dedupKey"]).toContain(source.contentHash);
  });

  it("bounds generated document ids while keeping content-hash variants distinct", () => {
    const data = {
      sourceEntityType: "post",
      sourceEntityId: "align-the-misaligned",
      attachmentType: "printable",
    };
    const longHashA = "a".repeat(64);
    const longHashB = "b".repeat(64);

    const idA = getDocumentId(
      data,
      `printable:post:align-the-misaligned:resolved-attachment:${longHashA}`,
    );
    const idB = getDocumentId(
      data,
      `printable:post:align-the-misaligned:resolved-attachment:${longHashB}`,
    );

    expect(idA.length).toBeLessThanOrEqual(80);
    expect(idA).toMatch(/^printable-post-align-the-misaligned/);
    expect(idA).not.toContain(longHashA);
    expect(idB.length).toBeLessThanOrEqual(80);
    expect(idB).not.toBe(idA);
  });

  it("attaches the generated document to a target social post documents field", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        content: `---\ntitle: Test\nplatform: linkedin\nstatus: draft\n---\nPost body`,
        metadata: { title: "Test", platform: "linkedin", status: "draft" },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => pdfBuffer,
    });

    await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        documentId: "carousel-pdf",
        targetEntityType: "social-post",
        targetEntityId: "post-1",
      },
      "job-1",
      progressReporter(),
    );

    const post = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    expect(post?.content).toContain("documents:");
    expect(post?.content).toContain("id: carousel-pdf");
  });

  it("replace true repoints target document references for the same source attachment", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "old-carousel",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "old.pdf",
          sourceEntityType: "deck",
          sourceEntityId: "deck-1",
          attachmentType: "carousel",
          dedupKey: "old-key",
        },
      },
    });
    await context.entityService.createEntity({
      entity: {
        id: "unrelated-doc",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        metadata: {
          mimeType: "application/pdf",
          filename: "unrelated.pdf",
          sourceEntityType: "deck",
          sourceEntityId: "other-deck",
          attachmentType: "carousel",
        },
      },
    });
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        content: `---\ntitle: Test\ndocuments:\n  - id: old-carousel\n  - id: unrelated-doc\n---\nPost body`,
        metadata: { title: "Test" },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => Buffer.from("%PDF-new"),
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/deck-1",
        sourceEntityType: "deck",
        sourceEntityId: "deck-1",
        attachmentType: "carousel",
        dedupKey: "old-key",
        replace: true,
        targetEntityType: "social-post",
        targetEntityId: "post-1",
      },
      "job-1",
      progressReporter(),
    );

    const post = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    expect(post?.content).not.toContain("id: old-carousel");
    expect(post?.content).toContain("id: unrelated-doc");
    expect(post?.content).toContain(`id: ${result.documentId}`);
  });

  it("replace true keeps a reference to a same-source document it cannot read public", async () => {
    // The document plugin read the referenced documents public, so a
    // restricted one was not found and stayed listed.
    await context.entityService.createEntity({
      entity: {
        id: "private-carousel",
        entityType: "document",
        content: createPdfDataUrl(pdfBuffer),
        visibility: "restricted",
        metadata: {
          mimeType: "application/pdf",
          filename: "private.pdf",
          sourceEntityType: "deck",
          sourceEntityId: "deck-1",
          attachmentType: "carousel",
        },
      },
    });
    await context.entityService.createEntity({
      entity: {
        id: "post-1",
        entityType: "social-post",
        content: `---\ntitle: Test\ndocuments:\n  - id: private-carousel\n---\nPost body`,
        metadata: { title: "Test" },
      },
    });

    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => Buffer.from("%PDF-new"),
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/deck-1",
        sourceEntityType: "deck",
        sourceEntityId: "deck-1",
        attachmentType: "carousel",
        replace: true,
        targetEntityType: "social-post",
        targetEntityId: "post-1",
      },
      "job-1",
      progressReporter(),
    );

    const post = await context.entityService.getEntity({
      entityType: "social-post",
      id: "post-1",
    });
    expect(post?.content).toContain("id: private-carousel");
    expect(post?.content).toContain(`id: ${result.documentId}`);
  });

  it("warns when multiple documents share a dedup key and reuses the first", async () => {
    for (const id of ["dup-a", "dup-b"]) {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "document",
          content: createPdfDataUrl(pdfBuffer),
          metadata: {
            mimeType: "application/pdf",
            filename: `${id}.pdf`,
            dedupKey: "shared-key",
          },
        },
      });
    }

    const logger = shellLogger;
    const handler = DocumentGenerationJob(logger, context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should not render");
      },
    });

    const result = await handler.process(
      {
        renderUrl: "http://localhost/_media/carousel/template/post-1",
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "shared-key",
      },
      "job-1",
      progressReporter(),
    );

    expect(result).toMatchObject({ success: true, reused: true });
    expect(logger.warn).toHaveBeenCalled();
  });

  it("rejects jobs exceeding the max page count before rendering", async () => {
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => {
        throw new Error("should not render");
      },
    });

    try {
      await handler.process(
        {
          renderUrl: "http://localhost/_media/carousel/template/post-1",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          pageCount: 21,
          maxPageCount: 20,
        },
        "job-1",
        progressReporter(),
      );
      throw new Error("Expected handler to reject");
    } catch (error) {
      expectErrorMessage(error, "Refusing to render 21 page PDF");
    }
  });

  it("rejects rendered PDFs that exceed the max page count even when pageCount is not declared", async () => {
    const oversizedPdf = Buffer.from(
      `%PDF-1.7\n${"\n/Type /Pages /Count 30\n".repeat(1)}%%EOF`,
    );
    const handler = DocumentGenerationJob(createSilentLogger(), context, {
      renderPdf: async (): Promise<Buffer> => oversizedPdf,
    });

    try {
      await handler.process(
        {
          renderUrl: "http://localhost/_media/carousel/template/post-1",
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          maxPageCount: 20,
        },
        "job-1",
        progressReporter(),
      );
      throw new Error("Expected handler to reject");
    } catch (error) {
      expectErrorMessage(error, "Rendered PDF has 30 pages");
    }

    const stored = await context.entityService.listEntities({
      entityType: "document",
    });
    expect(stored).toHaveLength(0);
  });
});
