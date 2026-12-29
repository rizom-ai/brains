import { describe, expect, it, mock } from "bun:test";
import { createMockAssetStore } from "@brains/entity-service/test";
import {
  createArtifactResponse,
  getArtifactEntityFilename,
  parseArtifactDataUrl,
  readArtifactContent,
  resolveArtifactEntityRefFromCard,
  resolveArtifactEntityRefFromUrl,
} from "../../src/message-interface/artifact-entity";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB", "base64");

async function stagedImage(): Promise<{
  reader: ReturnType<typeof createMockAssetStore>;
  entity: { content: string; metadata: Record<string, unknown> };
}> {
  const reader = createMockAssetStore();
  const asset = await reader.stageAsset(png);
  return {
    reader,
    entity: {
      content: asset.ref,
      metadata: { mediaType: "image/png", sizeBytes: png.byteLength },
    },
  };
}

async function body(response: Response | undefined): Promise<Buffer> {
  if (!response) throw new Error("Missing response");
  return Buffer.from(await response.arrayBuffer());
}

describe("artifact entity helpers", () => {
  it("resolves artifact entity refs from attachment card source metadata", () => {
    expect(
      resolveArtifactEntityRefFromCard({
        attachment: {
          mediaType: "application/pdf",
          url: "/api/chat/attachments/document?id=ignored",
          source: { entityType: "document", entityId: "deck-1" },
        },
      }),
    ).toEqual({ entityType: "document", id: "deck-1" });
  });

  it("resolves artifact entity refs from web-chat attachment URLs", () => {
    expect(
      resolveArtifactEntityRefFromUrl(
        "/api/chat/attachments/image?id=robot-1&download=1",
      ),
    ).toEqual({ entityType: "image", id: "robot-1" });
    expect(
      resolveArtifactEntityRefFromUrl(
        "https://brain.test/api/chat/attachments/document?id=deck-1",
      ),
    ).toEqual({ entityType: "document", id: "deck-1" });
  });

  it("rejects non-artifact URLs and missing ids", () => {
    expect(
      resolveArtifactEntityRefFromUrl("/api/chat/uploads?id=upload-1"),
    ).toBeUndefined();
    expect(
      resolveArtifactEntityRefFromUrl("/api/chat/attachments/image"),
    ).toBeUndefined();
  });

  it("parses generated artifact data URLs", () => {
    const parsed = parseArtifactDataUrl(
      "document",
      `data:application/pdf;base64,${Buffer.from("pdf").toString("base64")}`,
    );

    expect(parsed?.mimeType).toBe("application/pdf");
    expect(Buffer.from(parsed?.data ?? new ArrayBuffer(0)).toString()).toBe(
      "pdf",
    );
  });

  it("decodes a stored data URL that ends in a newline to its exact bytes", () => {
    // An image imported from a markdown file stores the file's newline.
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const parsed = parseArtifactDataUrl(
      "image",
      `data:image/png;base64,${bytes.toString("base64")}\n`,
    );

    expect(parsed?.mimeType).toBe("image/png");
    expect(Buffer.from(parsed?.data ?? new ArrayBuffer(0))).toEqual(bytes);
  });

  it("rejects mismatched artifact media types", () => {
    expect(
      parseArtifactDataUrl(
        "document",
        `data:image/png;base64,${Buffer.from("png").toString("base64")}`,
      ),
    ).toBeUndefined();
    expect(parseArtifactDataUrl("image", "not a data url")).toBeUndefined();
  });

  it("derives artifact filenames from metadata or media type", () => {
    expect(
      getArtifactEntityFilename(
        { filename: "report.pdf" },
        "deck-1",
        "document",
        "application/pdf",
      ),
    ).toBe("report.pdf");
    expect(
      getArtifactEntityFilename(
        undefined,
        "deck-1",
        "document",
        "application/pdf",
      ),
    ).toBe("deck-1.pdf");
    expect(
      getArtifactEntityFilename(
        { format: "jpeg" },
        "robot-1",
        "image",
        "image/jpeg",
      ),
    ).toBe("robot-1.jpg");
    expect(
      getArtifactEntityFilename(undefined, "robot-1", "image", "image/svg+xml"),
    ).toBe("robot-1.svg");
  });

  describe("readArtifactContent", () => {
    it("reads an asset-backed artifact from its stored chunks", async () => {
      const { reader, entity } = await stagedImage();

      const content = await readArtifactContent(reader, "image", entity);

      expect(content?.status).toBe("ready");
      if (content?.status !== "ready") return;
      expect(content.mimeType).toBe("image/png");
      expect(Buffer.from(content.data)).toEqual(png);
    });

    it("reads an inline data URL artifact", async () => {
      const content = await readArtifactContent(
        createMockAssetStore(),
        "image",
        {
          content: `data:image/png;base64,${png.toString("base64")}`,
          metadata: {},
        },
      );

      expect(content).toMatchObject({ status: "ready", mimeType: "image/png" });
    });

    it("refuses an oversized asset from its recorded size without loading it", async () => {
      const { reader, entity } = await stagedImage();
      const openAsset = mock(reader.openAsset);

      const content = await readArtifactContent(
        { openAsset },
        "image",
        entity,
        png.byteLength - 1,
      );

      expect(content).toEqual({
        status: "oversized",
        sizeBytes: png.byteLength,
      });
      expect(openAsset).not.toHaveBeenCalled();
    });

    it("derives a missing media type from the stored format, as image reads do", async () => {
      const { reader, entity } = await stagedImage();

      const image = await readArtifactContent(reader, "image", {
        content: entity.content,
        metadata: { format: "jpg", sizeBytes: png.byteLength },
      });
      const document = await readArtifactContent(reader, "document", {
        content: entity.content,
        metadata: { sizeBytes: png.byteLength },
      });
      const response = await createArtifactResponse(reader, {
        entityType: "image",
        id: "robot-1",
        entity: { content: entity.content, metadata: { format: "webp" } },
        disposition: "inline",
      });

      expect(image).toMatchObject({ status: "ready", mimeType: "image/jpeg" });
      expect(document).toMatchObject({
        status: "ready",
        mimeType: "application/pdf",
      });
      expect(response?.headers.get("Content-Type")).toBe("image/webp");
    });

    it("refuses an asset whose media type does not match the artifact type", async () => {
      const { reader, entity } = await stagedImage();

      expect(
        await readArtifactContent(reader, "document", entity),
      ).toBeUndefined();
    });
  });

  describe("an EPUB document", () => {
    const epub = Buffer.from("PK\u0003\u0004 an epub's bytes");

    async function stagedEpub(metadata: Record<string, unknown> = {}): Promise<{
      reader: ReturnType<typeof createMockAssetStore>;
      entity: { content: string; metadata: Record<string, unknown> };
    }> {
      const reader = createMockAssetStore();
      const asset = await reader.stageAsset(epub);
      return {
        reader,
        entity: {
          content: asset.ref,
          metadata: {
            mimeType: "application/epub+zip",
            sizeBytes: epub.byteLength,
            ...metadata,
          },
        },
      };
    }

    it("is served under its own media type and name", async () => {
      const { reader, entity } = await stagedEpub({ filename: "harbor.epub" });

      const response = await createArtifactResponse(reader, {
        entityType: "document",
        id: "harbor",
        entity,
        disposition: "attachment",
      });

      expect(response?.headers.get("Content-Type")).toBe(
        "application/epub+zip",
      );
      expect(response?.headers.get("Content-Disposition")).toStartWith(
        'attachment; filename="harbor.epub"',
      );
      expect(await body(response)).toEqual(epub);
    });

    it("is read with its media type", async () => {
      const { reader, entity } = await stagedEpub();

      expect(
        await readArtifactContent(reader, "document", entity),
      ).toMatchObject({ status: "ready", mimeType: "application/epub+zip" });
    });

    it("takes its extension when it has no filename", () => {
      expect(
        getArtifactEntityFilename(
          {},
          "harbor",
          "document",
          "application/epub+zip",
        ),
      ).toBe("harbor.epub");
      expect(
        getArtifactEntityFilename({}, "brief", "document", "application/pdf"),
      ).toBe("brief.pdf");
    });

    it("is never served under a media type a document cannot have", async () => {
      const { reader, entity } = await stagedEpub({ mimeType: "text/html" });

      expect(
        await createArtifactResponse(reader, {
          entityType: "document",
          id: "harbor",
          entity,
          disposition: "inline",
        }),
      ).toBeUndefined();
    });
  });

  describe("createArtifactResponse", () => {
    it("streams an asset-backed artifact with its media type and size", async () => {
      const { reader, entity } = await stagedImage();

      const response = await createArtifactResponse(reader, {
        entityType: "image",
        id: "robot-1",
        entity,
        disposition: "inline",
      });

      expect(response?.headers.get("Content-Type")).toBe("image/png");
      expect(response?.headers.get("Content-Length")).toBe(
        String(png.byteLength),
      );
      expect(response?.headers.get("Content-Disposition")).toStartWith(
        "inline",
      );
      expect(await body(response)).toEqual(png);
    });

    it("fails the response body when the stored bytes fail their integrity check", async () => {
      const { entity } = await stagedImage();
      const integrityFailure = new Error("Asset integrity check failed");
      const reader = {
        openAsset: async (): Promise<AsyncIterable<Uint8Array>> =>
          (async function* (): AsyncGenerator<Uint8Array> {
            yield png.subarray(0, 8);
            throw integrityFailure;
          })(),
      };

      const response = await createArtifactResponse(reader, {
        entityType: "image",
        id: "robot-1",
        entity,
        disposition: "attachment",
      });

      await expect(body(response)).rejects.toBe(integrityFailure);
    });

    it("serves an inline data URL artifact as bytes", async () => {
      const response = await createArtifactResponse(createMockAssetStore(), {
        entityType: "image",
        id: "robot-1",
        entity: {
          content: `data:image/png;base64,${png.toString("base64")}`,
          metadata: {},
        },
        disposition: "attachment",
      });

      expect(response?.headers.get("Content-Type")).toBe("image/png");
      expect(response?.headers.get("Content-Disposition")).toStartWith(
        "attachment",
      );
      expect(await body(response)).toEqual(png);
    });

    it("refuses content that is not this artifact type", async () => {
      const { reader, entity } = await stagedImage();
      const openAsset = mock(reader.openAsset);

      expect(
        await createArtifactResponse(
          { openAsset },
          {
            entityType: "document",
            id: "deck-1",
            entity,
            disposition: "inline",
          },
        ),
      ).toBeUndefined();
      expect(
        await createArtifactResponse(
          { openAsset },
          {
            entityType: "image",
            id: "robot-1",
            entity: { content: "# not an image", metadata: {} },
            disposition: "inline",
          },
        ),
      ).toBeUndefined();
      expect(openAsset).not.toHaveBeenCalled();
    });

    it("never lets a served SVG run script on the serving origin", async () => {
      const { reader } = await stagedImage();
      const svg = `data:image/svg+xml;base64,${Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      ).toString("base64")}`;

      const response = await createArtifactResponse(reader, {
        entityType: "image",
        id: "evil",
        entity: { content: svg, metadata: {} },
        disposition: "inline",
      });

      expect(response?.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response?.headers.get("Content-Security-Policy")).toContain(
        "sandbox",
      );
      expect(response?.headers.get("Content-Security-Policy")).toContain(
        "default-src 'none'",
      );
    });

    it("marks every artifact response nosniff", async () => {
      const { reader, entity } = await stagedImage();

      const response = await createArtifactResponse(reader, {
        entityType: "image",
        id: "robot-1",
        entity,
        disposition: "inline",
      });

      expect(response?.headers.get("X-Content-Type-Options")).toBe("nosniff");
    });
  });
});
