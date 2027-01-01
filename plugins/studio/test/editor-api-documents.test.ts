import { testEpub } from "@brains/document/test";
import { type MockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { baseEntitySchema } from "@brains/plugins";
import type { EntityReadText } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import { type StudioPlugin } from "./studio-plugins";
import {
  TestAdapter,
  createEditorTestShell,
  seedPost,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
  expectLaterSaveRefused,
} from "./editor-api-fixture";

describe("studio documents", () => {
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");

  const usePayloadSchema = z.object({
    usedIn: z.array(z.object({ entityType: z.string(), id: z.string() })),
  });

  async function documentShell(): Promise<{
    shell: MockShell;
    plugin: StudioPlugin;
    cookie: string;
    ref: string;
  }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "document",
      baseEntitySchema,
      new TestAdapter({
        entityType: "document",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const { ref } = await shell.getEntityService().stageAsset(pdf);
    const store = async (
      id: string,
      updated: string,
      metadata: Record<string, unknown>,
      visibility: "public" | "private" = "public",
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "document",
          content: ref,
          metadata: { mimeType: "application/pdf", ...metadata },
          visibility,
          created: updated,
          updated,
        },
      });
    };
    await store("field-report", "2026-07-01T00:00:00.000Z", {
      title: "Field report",
      filename: "field-report.pdf",
      pageCount: 12,
      sizeBytes: pdf.byteLength,
    });
    await store("harbor-deck-carousel", "2026-07-03T00:00:00.000Z", {
      filename: "harbor-deck.pdf",
      sourceEntityType: "post",
      sourceEntityId: "hello-world",
    });
    await seedPost(shell);
    const plugin = await registerPlugin(shell);
    return { shell, plugin, cookie: await createSessionCookie(shell), ref };
  }

  it("serves the Documents page from the Studio shell", async () => {
    const { plugin } = await documentShell();

    expect(findRoute(plugin, "/studio/documents").handler).toBe(
      findRoute(plugin, "/studio/images").handler,
    );
  });

  it("lists the brain's documents, newest first, with their format and facts", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-library",
    ).handler(apiRequest("/studio/api/document-library?limit=10", { cookie }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      total: 2,
      documents: [
        {
          id: "harbor-deck-carousel",
          title: "harbor-deck.pdf",
          format: "PDF",
          updated: "2026-07-03T00:00:00.000Z",
        },
        {
          id: "field-report",
          title: "Field report",
          format: "PDF",
          pageCount: 12,
          sizeBytes: pdf.byteLength,
          updated: "2026-07-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("requires an auth session to list documents", async () => {
    const { plugin } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-library",
    ).handler(apiRequest("/studio/api/document-library"));

    expect(response.status).toBe(401);
  });

  it("streams a document's file to view in the browser", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=field-report", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toStartWith(
      'inline; filename="field-report.pdf"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(pdf);
  });

  it("serves a document as a download under its filename", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=field-report&download=1", {
        cookie,
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toStartWith(
      'attachment; filename="field-report.pdf"',
    );
  });

  it("answers 404 for a document that is not there", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=missing", { cookie }),
    );

    expect(response.status).toBe(404);
  });

  it("reads a document's title, facts and version", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "field-report",
      title: "Field report",
      format: "PDF",
      filename: "field-report.pdf",
      pageCount: 12,
      sizeBytes: pdf.byteLength,
      updated: "2026-07-01T00:00:00.000Z",
      contentHash: expect.any(String),
      usedIn: [],
    });
  });

  it("says an uploaded document is not read yet, and a rendered one is not read", async () => {
    const { plugin, cookie } = await documentShell();
    const details = async (id: string): Promise<unknown> =>
      (
        await findRoute(plugin, "/studio/api/document-details").handler(
          apiRequest(`/studio/api/document-details?id=${id}`, { cookie }),
        )
      ).json();

    expect(await details("field-report")).toMatchObject({
      reading: { status: "waiting" },
    });
    expect(await details("harbor-deck-carousel")).not.toHaveProperty("reading");
  });

  it("says how far a document's text was read", async () => {
    const { shell, plugin, cookie } = await documentShell();
    shell.getEntityService().fileTextOf =
      async (): Promise<EntityReadText> => ({
        status: "read",
        text: "Soundings",
        unit: "page",
        read: 200,
        total: 340,
      });

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );

    expect(await response.json()).toMatchObject({
      reading: { status: "read", read: 200, total: 340, unit: "page" },
    });
  });

  it("names the posts that attach a document", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const write = async (
      id: string,
      frontmatter: string,
      body: string,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "post",
          content: `---\ntitle: ${id}\n${frontmatter}---\n\n${body}\n`,
          metadata: { title: id },
          visibility: "public",
          created: "2026-07-01T00:00:00.000Z",
          updated: "2026-07-01T00:00:00.000Z",
        },
      });
    };
    await write("launch-post", "documentIds:\n  - field-report\n", "Launch.");
    // A mention in prose is not an attachment.
    await write("aside", "", "See field-report for the numbers.");

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );
    const { usedIn } = usePayloadSchema.parse(await response.json());

    expect(usedIn.map((use) => `${use.entityType}/${use.id}`)).toEqual([
      "post/launch-post",
    ]);
  });

  it("names the entry a rendered document was made from", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=harbor-deck-carousel", {
        cookie,
      }),
    );

    expect(await response.json()).toMatchObject({
      madeFrom: { entityType: "post", id: "hello-world", title: "Hello World" },
    });
  });

  describe("an EPUB", () => {
    async function epubShell(): Promise<{
      plugin: StudioPlugin;
      cookie: string;
      epub: Buffer;
    }> {
      const { shell, plugin, cookie } = await documentShell();
      const epub = Buffer.from(Uint8Array.from(testEpub({ chapters: 3 })));
      const { ref } = await shell.getEntityService().stageAsset(epub);
      await shell.getEntityService().createEntity({
        entity: {
          id: "harbor",
          entityType: "document",
          content: ref,
          metadata: {
            mimeType: "application/epub+zip",
            filename: "harbor.epub",
            title: "Harbor and Tide",
            sectionCount: 3,
            sizeBytes: epub.byteLength,
          },
          visibility: "public",
          created: "2026-07-05T00:00:00.000Z",
          updated: "2026-07-05T00:00:00.000Z",
        },
      });
      return { plugin, cookie, epub };
    }

    it("is listed with its format and the sections of its spine", async () => {
      const { plugin, cookie, epub } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-library",
      ).handler(apiRequest("/studio/api/document-library?limit=1", { cookie }));

      expect(await response.json()).toMatchObject({
        total: 3,
        documents: [
          {
            id: "harbor",
            title: "Harbor and Tide",
            format: "EPUB",
            sectionCount: 3,
            sizeBytes: epub.byteLength,
          },
        ],
      });
    });

    it("opens with its table of contents", async () => {
      const { plugin, cookie } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=harbor", { cookie }),
      );

      expect(await response.json()).toMatchObject({
        format: "EPUB",
        filename: "harbor.epub",
        contents: [
          { title: "Part One", depth: 0 },
          { title: "Leaving & arriving", depth: 1 },
          { title: "The long watch", depth: 1 },
          { title: "Afterword", depth: 0 },
        ],
      });
    });

    it("downloads under its own media type and name", async () => {
      const { plugin, cookie, epub } = await epubShell();

      const response = await findRoute(plugin, "/studio/api/document").handler(
        apiRequest("/studio/api/document?id=harbor&download=1", { cookie }),
      );

      expect(response.headers.get("Content-Type")).toBe("application/epub+zip");
      expect(response.headers.get("Content-Disposition")).toStartWith(
        'attachment; filename="harbor.epub"',
      );
      expect(Buffer.from(await response.arrayBuffer()).equals(epub)).toBe(true);
    });

    it("gives a PDF no table of contents", async () => {
      const { plugin, cookie } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      );

      expect(await response.json()).not.toHaveProperty("contents");
    });
  });

  it("saves a document's title, keeping the file and its facts", async () => {
    const { shell, plugin, cookie, ref } = await documentShell();
    const read = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );
    const { version } = z
      .object({ version: z.string() })
      .parse(await read.json());

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/document-details", {
        cookie,
        method: "PUT",
        body: {
          id: "field-report",
          title: "Field report, spring",
          baseVersion: version,
        },
      }),
    );

    expect(response.status).toBe(200);
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "document",
      id: "field-report",
      visibilityScope: "restricted",
      source: true,
    });
    expect(stored?.content).toBe(ref);
    expect(stored?.metadata).toMatchObject({
      title: "Field report, spring",
      filename: "field-report.pdf",
      pageCount: 12,
      mimeType: "application/pdf",
    });
  });

  it("refuses the later of two saves of the same title and description", async () => {
    await expectLaterSaveRefused(await documentShell(), {
      type: "document",
      id: "field-report",
      text: "description",
    });
  });

  it("lists and reads a document's description, and who wrote it", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "document",
      id: "field-report",
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error("No field report");
    await shell.getEntityService().updateEntity({
      entity: {
        ...stored,
        metadata: {
          ...stored.metadata,
          description: "Spring readings of the harbor sensors.",
          descriptionSource: "generated",
        },
      },
    });

    const library = await (
      await findRoute(plugin, "/studio/api/document-library").handler(
        apiRequest("/studio/api/document-library", { cookie }),
      )
    ).json();
    const details = await (
      await findRoute(plugin, "/studio/api/document-details").handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      )
    ).json();

    expect(library).toMatchObject({
      documents: expect.arrayContaining([
        expect.objectContaining({
          id: "field-report",
          description: "Spring readings of the harbor sensors.",
        }),
      ]),
    });
    expect(details).toMatchObject({
      description: "Spring readings of the harbor sensors.",
      descriptionSource: "generated",
    });
  });

  it("makes a description a person changed theirs, and leaves one they kept", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const save = async (body: Record<string, unknown>): Promise<void> => {
      const read = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      );
      const { contentHash } = z
        .object({ contentHash: z.string() })
        .parse(await read.json());
      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
        "PUT",
      ).handler(
        apiRequest("/studio/api/document-details", {
          cookie,
          method: "PUT",
          body: { id: "field-report", baseContentHash: contentHash, ...body },
        }),
      );
      expect(response.status).toBe(200);
    };
    const metadata = async (): Promise<Record<string, unknown> | undefined> =>
      (
        await shell.getEntityService().getEntityRaw({
          entityType: "document",
          id: "field-report",
          visibilityScope: "restricted",
        })
      )?.metadata;

    // A title save with the description as it was leaves it unclaimed.
    await save({ title: "Field report", description: "" });
    expect(await metadata()).not.toHaveProperty("descriptionSource");

    await save({ title: "Field report", description: "Our sensor readings" });
    expect(await metadata()).toMatchObject({
      description: "Our sensor readings",
      descriptionSource: "owner",
    });
  });

  it("refuses a save made against an older version of the document", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/document-details", {
        cookie,
        method: "PUT",
        body: { id: "field-report", title: "Other", baseVersion: "stale" },
      }),
    );

    expect(response.status).toBe(409);
  });
});
