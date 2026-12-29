import { describe, expect, it, spyOn } from "bun:test";
import { createTempDir } from "@brains/test-utils";
import { createPluginHarness } from "@brains/plugins/test";
import { createPdfDataUrl } from "@brains/document";
import { testEpub } from "@brains/document/test";
import { assetRefSchema } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { documentPlugin, type DocumentEntityPlugin } from "./document-plugin";

const uploadedPdf = "%PDF-1.4\n<< /Type /Pages /Count 3 >>\n%EOF\n";

describe("DocumentPlugin", () => {
  it("registers the document entity type", () => {
    const plugin = documentPlugin();

    expect(plugin.entityType).toBe("document");
    expect(plugin.adapter.entityType).toBe("document");
  });

  it("factory returns a plugin", () => {
    expect(documentPlugin().id).toBe("document");
  });

  it("does not expose document_generate as a competing model-visible tool", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    const capabilities = await harness.installPlugin(documentPlugin());

    expect(
      harness.getEntityRegistry().getEntityTypeConfig("document"),
    ).toMatchObject({ binaryStorage: "asset" });
    expect(capabilities.tools.map((tool) => tool.name)).not.toContain(
      "document_generate",
    );
  });

  it("is found by the text of an uploaded document, never of a rendered one", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    await harness.installPlugin(documentPlugin());

    const reader = harness.getEntityRegistry().getAdapter("document").readText;
    const pdf = { mimeType: "application/pdf", filename: "a.pdf" };
    expect(reader?.appliesTo({ ...pdf, origin: "uploaded" })).toBe(true);
    expect(reader?.appliesTo({ ...pdf, origin: "rendered" })).toBe(false);
    // Stored before origins were declared: a source entity means rendered.
    expect(reader?.appliesTo(pdf)).toBe(true);
    expect(
      reader?.appliesTo({
        ...pdf,
        sourceEntityType: "post",
        sourceEntityId: "launch",
      }),
    ).toBe(false);
    expect(await reader?.read(testEpub({ chapters: 2 }))).toEqual({
      status: "read",
      text: "Chapter 1\n\nChapter 2",
      unit: "section",
      read: 2,
      total: 2,
    });
  });

  it("is published once stored, unless it is still rendering or failed", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    await harness.installPlugin(documentPlugin());

    const adapter = harness.getEntityRegistry().getAdapter("document");
    expect(adapter.unpublishedStatuses).toEqual(["pending", "failed"]);
    expect(adapter.publishedStatuses).toBeUndefined();
  });

  it("registers a system_create interceptor for attachment-derived documents", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    await harness.installPlugin(documentPlugin());

    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("document");
    expect(interceptor).toBeDefined();
  });

  it("registers a PDF upload-save handler", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    await harness.installPlugin(documentPlugin());

    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("application/pdf");
    expect(registration?.entityType).toBe("document");
    // Uploads may be as large as a stored document.
    expect(registration?.maxBytes).toBe(25 * 1024 * 1024);
  });

  it("handles system_create document from a source attachment by enqueueing generation", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>({
      dataDir: await createTempDir("test-document-source-"),
    });
    await harness.installPlugin(documentPlugin());
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("document");
    if (!interceptor) throw new Error("document interceptor not registered");

    const result = await interceptor(
      {
        entityType: "document",
        from: {
          kind: "entity-attachment",
          sourceEntityType: "deck",
          sourceEntityId: "deck-1",
          attachmentType: "carousel",
        },
        replace: true,
        targetEntityType: "social-post",
        targetEntityId: "post-1",
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    if (result.kind !== "handled" || !result.result.success) {
      throw new Error("Expected handled success");
    }
    const entityId = result.result.data.entityId;
    expect(result).toMatchObject({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId,
          jobId: expect.any(String),
          status: "generating",
          attachment: {
            mediaType: "application/pdf",
            url: expect.stringContaining("/api/chat/attachments/document?id="),
            downloadUrl: expect.stringContaining(
              "/api/chat/attachments/document?id=",
            ),
            filename: expect.stringMatching(/\.pdf$/),
            source: {
              entityType: "document",
              entityId,
              attachmentType: "carousel",
            },
          },
        },
      },
    });
    const documents = await harness.getEntityService().listEntities({
      entityType: "document",
    });
    const pending = documents.find((document) => document.id === entityId);
    // A pending document claims no bytes until its job fills it.
    expect(pending?.content).toBe("");
    expect(pending?.metadata).toMatchObject({
      status: "pending",
      sourceEntityType: "deck",
      sourceEntityId: "deck-1",
      attachmentType: "carousel",
      origin: "rendered",
    });
  });

  it("promotes an uploaded PDF into a durable document entity", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>({
      dataDir: await createTempDir("test-document-upload-"),
    });
    await harness.installPlugin(documentPlugin());
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000101",
      });
    const record = await store.save({
      filename: "brief.pdf",
      mediaType: "application/pdf",
      content: Buffer.from(uploadedPdf),
    });
    const createSpy = spyOn(harness.getEntityService(), "createEntity");
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("application/pdf");
    if (!registration)
      throw new Error("document upload handler not registered");

    const result = await registration.handler(
      {
        title: "Brief",
        visibility: "shared",
        upload: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );

    expect(result).toEqual({
      success: true,
      data: {
        entityId: "brief",
        status: "created",
        attachment: {
          mediaType: "application/pdf",
          url: "/api/chat/attachments/document?id=brief",
          downloadUrl: "/api/chat/attachments/document?id=brief&download=1",
          filename: "brief.pdf",
          source: {
            entityType: "document",
            entityId: "brief",
            attachmentType: "uploaded",
          },
        },
      },
    });
    const entity = await harness.getEntityService().getEntity({
      entityType: "document",
      id: "brief",
      visibilityScope: "shared",
    });
    // The bytes are stored as an asset; the record holds their reference.
    const ref = assetRefSchema.parse(entity?.content);
    expect(
      Buffer.from(await harness.getEntityService().readAsset(ref)).toString(),
    ).toBe(uploadedPdf);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        stagedAsset: expect.objectContaining({ ref }),
      }),
    );
    expect(entity?.metadata).toMatchObject({
      title: "Brief",
      filename: "brief.pdf",
      mimeType: "application/pdf",
      sizeBytes: Buffer.byteLength(uploadedPdf),
      // Counted from the file, as a PDF saved to the drive is.
      pageCount: 3,
      attachmentType: "uploaded",
      origin: "uploaded",
    });
    expect(entity?.visibility).toBe("shared");
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          eventContext: {
            actor: { kind: "user", userId: "operator" },
            interfaceType: "web-chat",
          },
        }),
      }),
    );
  });

  it("keeps an uploaded EPUB with the sections of its spine", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>({
      dataDir: await createTempDir("test-document-epub-"),
    });
    await harness.installPlugin(documentPlugin());
    const epub = testEpub({ chapters: 4 });
    const record = await harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000103",
      })
      .save({
        filename: "harbor.epub",
        mediaType: "application/epub+zip",
        content: Buffer.from(epub),
      });
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("application/epub+zip");
    if (!registration) throw new Error("no handler claims EPUB uploads");

    const result = await registration.handler(
      { upload: { kind: "upload", id: record.ref.id } },
      { interfaceType: "studio", actor: { kind: "user", userId: "operator" } },
    );

    expect(result).toMatchObject({
      success: true,
      data: {
        entityId: "harbor",
        attachment: {
          mediaType: "application/epub+zip",
          filename: "harbor.epub",
        },
      },
    });
    const entity = await harness.getEntityService().getEntity({
      entityType: "document",
      id: "harbor",
      visibilityScope: "restricted",
    });
    expect(entity?.metadata).toMatchObject({
      mimeType: "application/epub+zip",
      sectionCount: 4,
      filename: "harbor.epub",
      origin: "uploaded",
    });
    expect(entity?.metadata).not.toHaveProperty("pageCount");
  });

  it("refuses a file whose bytes are not what it is called, with the reason", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>({
      dataDir: await createTempDir("test-document-fake-epub-"),
    });
    await harness.installPlugin(documentPlugin());
    const record = await harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000104",
      })
      .save({
        filename: "harbor.epub",
        mediaType: "application/epub+zip",
        content: Buffer.from("just some text"),
      });
    const registration = harness
      .getEntityRegistry()
      .getUploadSaveHandler("application/epub+zip");
    if (!registration) throw new Error("no handler claims EPUB uploads");

    expect(
      await registration.handler(
        { upload: { kind: "upload", id: record.ref.id } },
        {
          interfaceType: "studio",
          actor: { kind: "user", userId: "operator" },
        },
      ),
    ).toEqual({ success: false, error: "The file is not a PDF or an EPUB" });
  });

  it("rejects non-PDF upload promotion to document", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>({
      dataDir: await createTempDir("test-document-upload-"),
    });
    await harness.installPlugin(documentPlugin());
    const store = harness
      .getMockShell()
      .getRuntimeUploadRegistry()
      .scoped({
        namespace: "upload",
        refKind: "upload",
        routePath: "/api/chat/uploads",
        createId: () => "upload-00000000-0000-4000-8000-000000000102",
      });
    const record = await store.save({
      filename: "notes.txt",
      mediaType: "text/plain",
      content: Buffer.from("hello"),
    });
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("document");
    if (!interceptor) throw new Error("document interceptor not registered");

    const result = await interceptor(
      {
        entityType: "document",
        from: { kind: "upload", id: record.ref.id },
      },
      {
        interfaceType: "web-chat",
        actor: { kind: "user", userId: "operator" },
      },
    );

    expect(result).toEqual({
      kind: "handled",
      result: {
        success: false,
        error: "Only PDF and EPUB uploads can be kept as documents",
      },
    });
  });

  it("returns an existing deduped document id for system_create attachment cards", async () => {
    const harness = createPluginHarness<DocumentEntityPlugin>();
    await harness.installPlugin(documentPlugin());
    harness.addEntities([
      {
        id: "post-1",
        entityType: "post",
        content: "---\ntitle: Post\n---\nBody",
        contentHash: "source-hash",
        metadata: { title: "Post" },
      },
      {
        id: "existing-printable",
        entityType: "document",
        content: "data:application/pdf;base64,JVBERi0=",
        metadata: {
          filename: "post-printable.pdf",
          mimeType: "application/pdf",
          dedupKey: "printable:post:post-1:resolved-attachment:source-hash",
        },
      },
    ]);
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("document");
    if (!interceptor) throw new Error("document interceptor not registered");

    const result = await interceptor(
      {
        entityType: "document",
        from: {
          kind: "entity-attachment",
          sourceEntityType: "post",
          sourceEntityId: "post-1",
          attachmentType: "printable",
        },
      },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );

    expect(result).toMatchObject({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: "existing-printable",
          attachment: {
            url: "/api/chat/attachments/document?id=existing-printable",
            source: {
              entityType: "document",
              entityId: "existing-printable",
              attachmentType: "printable",
            },
          },
        },
      },
    });
  });
});

describe("the document adapter", () => {
  const pdfDataUrl = createPdfDataUrl(Buffer.from("%PDF-1.7\n%test"));

  it("validates raw PDF content and leaves metadata to the import pipeline", () => {
    const partial = documentPlugin().adapter.fromMarkdown(pdfDataUrl);

    expect(partial.entityType).toBe("document");
    expect(partial.content).toBe(pdfDataUrl);
    // metadata is intentionally absent: filename/mimeType/dedupKey/source
    // provenance come from the directory-sync sidecar, not from the bytes.
    expect(partial.metadata).toBeUndefined();
  });

  it("reads a document stored before origins were declared with the origin its fields imply", () => {
    const { schema } = documentPlugin();
    const stored = {
      id: "old",
      entityType: "document",
      content: "",
      created: "2026-07-01T00:00:00.000Z",
      updated: "2026-07-01T00:00:00.000Z",
      contentHash: "hash",
    };
    const metadata = { mimeType: "application/pdf", filename: "old.pdf" };
    const originOf = (legacy: Record<string, unknown>): unknown =>
      z
        .object({ metadata: z.record(z.string(), z.unknown()) })
        .parse(schema.parse({ ...stored, metadata: legacy })).metadata[
        "origin"
      ];

    expect(originOf(metadata)).toBe("uploaded");
    expect(
      originOf({
        ...metadata,
        sourceEntityType: "deck",
        sourceEntityId: "deck-1",
      }),
    ).toBe("rendered");
    // A declared origin is read as declared.
    expect(
      originOf({
        ...metadata,
        origin: "uploaded",
        sourceEntityType: "deck",
        sourceEntityId: "deck-1",
      }),
    ).toBe("uploaded");
  });

  it("reads an asset reference, and the empty content of a pending document", () => {
    const ref = `asset://sha256/${"a".repeat(64)}`;
    expect(documentPlugin().adapter.fromMarkdown(ref).content).toBe(ref);
    expect(documentPlugin().adapter.fromMarkdown("").content).toBe("");
  });

  it("rejects non-PDF content via fromMarkdown", () => {
    expect(() =>
      documentPlugin().adapter.fromMarkdown("data:text/plain;base64,aGVsbG8="),
    ).toThrow("Invalid PDF document data URL");
  });

  it("stores its PDF data URL as it is, with no frontmatter", () => {
    expect(
      documentPlugin().adapter.toMarkdown({
        id: "doc-1",
        entityType: "document",
        content: pdfDataUrl,
        contentHash: "hash",
        visibility: "public",
        metadata: { mimeType: "application/pdf", filename: "doc-1.pdf" },
        created: "2026-01-01T00:00:00.000Z",
        updated: "2026-01-01T00:00:00.000Z",
      }),
    ).toBe(pdfDataUrl);
  });
});
