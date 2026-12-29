import { describe, it, expect, beforeEach } from "bun:test";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  type EntityAdapter,
  type MockShell,
  type ServicePluginContext,
} from "@brains/plugins/test";
import type { BaseEntity } from "@brains/plugins";
import { caughtError, createSilentLogger } from "@brains/test-utils";
import type { PublishableMetadata } from "../../src/schemas/publishable";
import { preparePublishContent } from "../../src/tools/publish-content";

/**
 * Minimal entity adapter for test-only entity types where the registry only
 * needs to know the type exists so `getEntity` / `createEntity` work.
 * Implements EntityAdapter directly because BaseEntityAdapter requires a
 * literal entityType discriminant which doesn't fit a generic helper.
 */
function createStubAdapter(entityType: string): EntityAdapter<BaseEntity> {
  return {
    entityType,
    purpose: "Test entity for unit tests.",
    schema: baseEntitySchema,
    toMarkdown: (entity) => entity.content,
    fromMarkdown: (content) => ({ content }),
    extractMetadata: (entity) => entity.metadata,
    parseFrontMatter: (_markdown, schema) => schema.parse({}),
    generateFrontMatter: () => "",
    getBodyTemplate: () => "",
  };
}

function createPublishableEntity(
  content: string,
  metadata: PublishableMetadata = { status: "draft" },
): BaseEntity<PublishableMetadata> {
  return {
    id: "post-1",
    entityType: "social-post",
    content,
    contentHash: "test",
    visibility: "public",
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    // A read's metadata holds every field its file states.
    metadata: { ...readableHeader(content), ...metadata },
  };
}

describe("preparePublishContent", () => {
  let context: ServicePluginContext;
  let mockShell: MockShell;

  beforeEach(() => {
    mockShell = createMockShell({ logger: createSilentLogger() });
    context = createServicePluginContext(mockShell, "content-pipeline");
    mockShell
      .getEntityRegistry()
      .registerEntityType(
        "image",
        baseEntitySchema,
        createStubAdapter("image"),
      );
    mockShell
      .getEntityRegistry()
      .registerEntityType(
        "document",
        baseEntitySchema,
        createStubAdapter("document"),
      );
    mockShell
      .getEntityRegistry()
      .registerEntityType(
        "video",
        baseEntitySchema,
        createStubAdapter("video"),
      );
  });

  it("should strip markdown frontmatter", async () => {
    const content = `---
title: Test Post
status: draft
---
This is the body.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("This is the body.");
    expect(result.imageData).toBeUndefined();
  });

  describe("a type whose reads hand back the body", () => {
    const bodies: Record<string, string> = {
      "a block of fields":
        "---\nTL;DR: we shipped\nAudience: builders\n---\n\nThe actual post text.",
      "a block naming a field the publish reads":
        "---\ncoverImageId: not-this-posts-cover\n---\n\nThe actual post text.",
      "a rule, with a later rule and no YAML between":
        "---\n\nKey: value\nthen a line of prose\n\n- a list\n\n---\n\nThe end.",
      "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
      "an empty block": "---\n---\n\nText under two rules.",
    };

    beforeEach(() => {
      mockShell
        .getEntityRegistry()
        .registerEntityType("social-post", baseEntitySchema, {
          ...createStubAdapter("social-post"),
          metadataFromFrontmatter: true,
        });
    });

    for (const [name, body] of Object.entries(bodies)) {
      it(`publishes a body that opens with ${name} whole`, async () => {
        const result = await preparePublishContent(context, {
          ...createPublishableEntity("", { status: "queued" }),
          content: body,
        });

        expect(result.bodyContent).toBe(body);
        expect(result.imageData).toBeUndefined();
      });
    }

    it("reads the publish fields from the record's metadata", async () => {
      await context.entityService.createEntity({
        entity: {
          id: "cover",
          entityType: "image",
          content: `data:image/png;base64,${Buffer.from("png").toString("base64")}`,
          metadata: {},
        },
      });

      const result = await preparePublishContent(context, {
        ...createPublishableEntity("", { status: "queued" }),
        content: "---\nkey: value\n---\n\nThe actual post text.",
        metadata: { status: "queued", coverImageId: "cover" },
      });

      expect(result.bodyContent).toBe(
        "---\nkey: value\n---\n\nThe actual post text.",
      );
      expect(result.imageData?.mimeType).toBe("image/png");
    });
  });

  it("publishes verbatim when the frontmatter block will not parse", async () => {
    // gray-matter raises on malformed YAML. There is no usable frontmatter to
    // strip, so the post goes out as written rather than failing to publish.
    const content = [
      "---",
      "title: [unclosed",
      "---",
      "This is the body.",
    ].join("\n");

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe(content);
  });

  it("should fetch image data when coverImageId is present", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "cover-image",
        entityType: "image",
        content: "data:image/png;base64,aGVsbG8=",
        metadata: {},
      },
    });

    const content = `---
coverImageId: cover-image
---
Post with image.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("Post with image.");
    expect(result.imageData?.mimeType).toBe("image/png");
    expect(new TextDecoder().decode(result.imageData?.data)).toBe("hello");
  });

  it("decodes a cover whose stored data URL ends in a newline", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "cover-image",
        entityType: "image",
        // An image imported from a markdown file stores the file's newline.
        content: "data:image/png;base64,aGVsbG8=\n",
        metadata: {},
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity("---\ncoverImageId: cover-image\n---\nPost."),
    );

    expect(result.imageData?.mimeType).toBe("image/png");
    expect(new TextDecoder().decode(result.imageData?.data)).toBe("hello");
  });

  it("reads a declared record's cover image from its metadata", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "cover-image",
        entityType: "image",
        content: "data:image/png;base64,aGVsbG8=",
        metadata: {},
      },
    });

    // A declared type reads back as its body, its frontmatter its metadata.
    const result = await preparePublishContent(
      context,
      createPublishableEntity("Post with image.", {
        status: "draft",
        coverImageId: "cover-image",
      }),
    );

    expect(result.bodyContent).toBe("Post with image.");
    expect(result.imageData?.mimeType).toBe("image/png");
  });

  it("reads a staged cover image from its stored chunks", async () => {
    const asset = await context.entityService.stageAsset(Buffer.from("hello"));
    await context.entityService.createEntity({
      entity: {
        id: "cover-image",
        entityType: "image",
        content: asset.ref,
        metadata: { mediaType: "image/png", sizeBytes: 5 },
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
coverImageId: cover-image
---
Post with image.`),
    );

    expect(result.imageData?.mimeType).toBe("image/png");
    expect(Buffer.from(result.imageData?.data ?? []).toString("utf8")).toBe(
      "hello",
    );
  });

  it("publishes no cover that is not public, even when a public image shares its bytes", async () => {
    const asset = await context.entityService.stageAsset(Buffer.from("hello"));
    for (const [id, visibility] of [
      ["private-cover", "restricted"],
      ["public-twin", "public"],
    ] as const) {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "image",
          content: asset.ref,
          metadata: { mediaType: "image/png", sizeBytes: 5 },
          visibility,
        },
      });
    }

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
coverImageId: private-cover
---
Post with image.`),
    );

    expect(result.imageData).toBeUndefined();
  });

  it("should fetch structured document attachment data", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "carousel-pdf",
        entityType: "document",
        content: "data:application/pdf;base64,JVBERi0xLjc=",
        metadata: { filename: "carousel.pdf" },
      },
    });

    const content = `---
documents:
  - id: carousel-pdf
---
Post with PDF carousel.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("Post with PDF carousel.");
    expect(result.documentData).toHaveLength(1);
    expect(result.documentData?.[0]).toMatchObject({
      type: "document",
      mimeType: "application/pdf",
      filename: "carousel.pdf",
    });
    expect(new TextDecoder().decode(result.documentData?.[0]?.data)).toBe(
      "%PDF-1.7",
    );
  });

  it("never sends an EPUB as a post's PDF attachment", async () => {
    const asset = await context.entityService.stageAsset(
      Buffer.from("PK an epub's bytes"),
    );
    await context.entityService.createEntity({
      entity: {
        id: "harbor-book",
        entityType: "document",
        content: asset.ref,
        metadata: {
          filename: "harbor.epub",
          mimeType: "application/epub+zip",
        },
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
documents:
  - id: harbor-book
---
Post with a book.`),
    );

    // A provider is handed documents as PDFs; a book is not one.
    expect(result.documentData ?? []).toEqual([]);
  });

  it("reads a staged document attachment from its stored chunks", async () => {
    const asset = await context.entityService.stageAsset(
      Buffer.from("%PDF-1.7"),
    );
    await context.entityService.createEntity({
      entity: {
        id: "stored-pdf",
        entityType: "document",
        content: asset.ref,
        metadata: {
          filename: "stored.pdf",
          mimeType: "application/pdf",
          sizeBytes: 8,
        },
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
documents:
  - id: stored-pdf
---
Post with PDF carousel.`),
    );

    expect(result.documentData?.[0]).toMatchObject({
      type: "document",
      mimeType: "application/pdf",
      filename: "stored.pdf",
    });
    expect(new TextDecoder().decode(result.documentData?.[0]?.data)).toBe(
      "%PDF-1.7",
    );
  });

  describe("a document's title", () => {
    const titleOf = async (
      metadata: Record<string, string>,
      visibility: "public" | "restricted" = "public",
    ): Promise<string | undefined> => {
      mockShell
        .getEntityRegistry()
        .registerEntityType(
          "pamphlet",
          baseEntitySchema,
          createStubAdapter("pamphlet"),
        );
      await context.entityService.createEntity({
        entity: {
          id: "common-sense",
          entityType: "pamphlet",
          content: "Text",
          metadata: { title: "Common Sense" },
          visibility,
        },
      });
      await context.entityService.createEntity({
        entity: {
          id: "pamphlet-pdf",
          entityType: "document",
          content: "data:application/pdf;base64,JVBERi0xLjc=",
          metadata: { filename: "common-sense-printable.pdf", ...metadata },
        },
      });
      const result = await preparePublishContent(
        context,
        createPublishableEntity(
          "---\ndocuments:\n  - id: pamphlet-pdf\n---\nPost.",
        ),
      );
      const document = result.documentData?.[0];
      return document?.type === "document" ? document.title : undefined;
    };
    const made = {
      sourceEntityType: "pamphlet",
      sourceEntityId: "common-sense",
    };

    it("is that of the entry it was made from", async () => {
      expect(await titleOf(made)).toBe("Common Sense");
    });

    it("is its own when it has one", async () => {
      expect(await titleOf({ ...made, title: "Pocket edition" })).toBe(
        "Pocket edition",
      );
    });

    it("never names an entry that is not public", async () => {
      expect(await titleOf(made, "restricted")).toBeUndefined();
    });

    it("is left out when the entry's type is not in this brain", async () => {
      expect(
        await titleOf({ sourceEntityType: "gone", sourceEntityId: "x" }),
      ).toBeUndefined();
    });
  });

  it("publishes no document that is not public, even when a public one shares its bytes", async () => {
    const asset = await context.entityService.stageAsset(
      Buffer.from("%PDF-1.7"),
    );
    for (const [id, visibility] of [
      ["private-pdf", "restricted"],
      ["public-twin-pdf", "public"],
    ] as const) {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "document",
          content: asset.ref,
          metadata: { filename: `${id}.pdf`, mimeType: "application/pdf" },
          visibility,
        },
      });
    }

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
documents:
  - id: private-pdf
---
Post with PDF carousel.`),
    );

    expect(result.documentData).toBeUndefined();
  });

  it("should resolve source-derived carousel attachments when no explicit documents are set", async () => {
    context.attachments.register("deck", "carousel", {
      resolve: (request) => {
        expect(request.sourceEntityId).toBe("deck-1");
        return {
          type: "document",
          data: Buffer.from("%PDF-carousel"),
          mimeType: "application/pdf",
          filename: "deck-carousel.pdf",
        };
      },
    });

    const content = `---
sourceEntityType: deck
sourceEntityId: deck-1
---
Post with generated carousel.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("Post with generated carousel.");
    expect(result.documentData).toHaveLength(1);
    expect(result.documentData?.[0]?.filename).toBe("deck-carousel.pdf");
    expect(new TextDecoder().decode(result.documentData?.[0]?.data)).toBe(
      "%PDF-carousel",
    );
  });

  it("should prefer explicit document attachments over source-derived attachments", async () => {
    let sourceAttachmentResolved = false;
    context.attachments.register("deck", "carousel", {
      resolve: () => {
        sourceAttachmentResolved = true;
        return {
          type: "document",
          data: Buffer.from("source"),
          mimeType: "application/pdf",
          filename: "source.pdf",
        };
      },
    });
    await context.entityService.createEntity({
      entity: {
        id: "frozen-pdf",
        entityType: "document",
        content: "data:application/pdf;base64,ZXhwbGljaXQ=",
        metadata: { filename: "frozen.pdf" },
      },
    });

    const content = `---
sourceEntityType: deck
sourceEntityId: deck-1
documents:
  - id: frozen-pdf
---
Post with explicit PDF carousel.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(sourceAttachmentResolved).toBe(false);
    expect(result.documentData).toHaveLength(1);
    expect(result.documentData?.[0]?.filename).toBe("frozen.pdf");
    expect(new TextDecoder().decode(result.documentData?.[0]?.data)).toBe(
      "explicit",
    );
  });

  it("should ignore invalid document references", async () => {
    const content = `---
documents:
  - id: ""
  - id: missing-doc
---
Post without usable documents.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("Post without usable documents.");
    expect(result.documentData).toBeUndefined();
  });

  it("should fall through to source-derived attachment when documents is an empty array", async () => {
    context.attachments.register("deck", "carousel", {
      resolve: () => ({
        type: "document",
        data: Buffer.from("%PDF-carousel"),
        mimeType: "application/pdf",
        filename: "deck-carousel.pdf",
      }),
    });

    const content = `---
documents: []
sourceEntityType: deck
sourceEntityId: deck-1
---
Post with empty documents array.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.documentData).toHaveLength(1);
    expect(result.documentData?.[0]?.filename).toBe("deck-carousel.pdf");
  });

  it("should fall through to source-derived attachment when all explicit document refs fail to fetch", async () => {
    context.attachments.register("deck", "carousel", {
      resolve: () => ({
        type: "document",
        data: Buffer.from("%PDF-carousel"),
        mimeType: "application/pdf",
        filename: "deck-carousel.pdf",
      }),
    });

    const content = `---
documents:
  - id: missing-doc
sourceEntityType: deck
sourceEntityId: deck-1
---
Post with unresolvable document refs.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.documentData).toHaveLength(1);
    expect(result.documentData?.[0]?.filename).toBe("deck-carousel.pdf");
  });

  it("streams a post's video, and sends it instead of its documents and cover", async () => {
    const bytes = Buffer.from("....ftypisom video bytes");
    const asset = await context.entityService.stageAsset(bytes);
    await context.entityService.createEntity({
      entity: {
        id: "launch-video",
        entityType: "video",
        content: asset.ref,
        metadata: {
          title: "Building a paperstage",
          filename: "launch.mp4",
          sizeBytes: bytes.byteLength,
        },
      },
    });
    const pdf = await context.entityService.stageAsset(Buffer.from("%PDF-1.7"));
    await context.entityService.createEntity({
      entity: {
        id: "carousel",
        entityType: "document",
        content: pdf.ref,
        metadata: { filename: "c.pdf", mimeType: "application/pdf" },
      },
    });
    const cover = await context.entityService.stageAsset(Buffer.from("png"));
    await context.entityService.createEntity({
      entity: {
        id: "cover",
        entityType: "image",
        content: cover.ref,
        metadata: { mediaType: "image/png", sizeBytes: 3 },
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
videoId: launch-video
coverImageId: cover
documents:
  - id: carousel
---
Post with a video.`),
    );

    expect(result.imageData).toBeUndefined();
    expect(result.documentData).toBeUndefined();
    const video = result.videoData;
    if (!video) throw new Error("no video");
    expect(video).toMatchObject({
      mimeType: "video/mp4",
      filename: "launch.mp4",
      sizeBytes: bytes.byteLength,
      title: "Building a paperstage",
    });
    const chunks: Uint8Array[] = [];
    for await (const chunk of await video.open()) chunks.push(chunk);
    expect(Buffer.concat(chunks).toString()).toBe(bytes.toString());
  });

  it("passes on a video's format, length and frame size as its record has them", async () => {
    const bytes = Buffer.from("webm bytes");
    const asset = await context.entityService.stageAsset(bytes);
    await context.entityService.createEntity({
      entity: {
        id: "clip",
        entityType: "video",
        content: asset.ref,
        metadata: {
          filename: "clip.webm",
          mimeType: "video/webm",
          sizeBytes: bytes.byteLength,
          durationSeconds: 14.5,
          width: 1080,
          height: 1920,
        },
      },
    });

    const result = await preparePublishContent(
      context,
      createPublishableEntity(`---
videoId: clip
---
A clip.`),
    );

    expect(result.videoData).toMatchObject({
      mimeType: "video/webm",
      filename: "clip.webm",
      durationSeconds: 14.5,
      width: 1080,
      height: 1920,
    });
  });

  it("refuses to publish a post whose video is missing, rather than send its text alone", async () => {
    const refused = await preparePublishContent(
      context,
      createPublishableEntity(`---
videoId: gone
---
Post with a lost video.`),
    ).then(
      () => undefined,
      (error: unknown) => caughtError(error).message,
    );
    expect(refused).toContain("video gone");
  });

  it("should ignore missing or invalid image data", async () => {
    await context.entityService.createEntity({
      entity: {
        id: "invalid-image",
        entityType: "image",
        content: "not-a-data-url",
        metadata: {},
      },
    });

    const content = `---
coverImageId: invalid-image
---
Post without usable image.`;

    const result = await preparePublishContent(
      context,
      createPublishableEntity(content),
    );

    expect(result.bodyContent).toBe("Post without usable image.");
    expect(result.imageData).toBeUndefined();
  });
});

/** The fields a readable header states; none for one that will not parse. */
function readableHeader(content: string): Record<string, unknown> {
  try {
    return parseMarkdown(content).frontmatter;
  } catch {
    // A malformed header is what the verbatim-publish test is about.
    return {};
  }
}
