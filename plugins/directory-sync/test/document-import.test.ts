import { createMockEntityService } from "@brains/entity-service/test";
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { BaseEntity } from "@brains/plugins";
import { computeAssetDigest, createAssetRef } from "@brains/plugins";
import { createSilentLogger } from "@brains/test-utils";
import { DirectorySync } from "../src/lib/directory-sync";
import { TINY_PDF_BYTES, TINY_PDF_DATA_URL } from "./fixtures";
import { testEpub } from "@brains/document/test";

/**
 * A PDF file of an asset-backed document type is staged from a file stream
 * and stored as its reference; its sidecar is the document's metadata.
 */
describe("importing a PDF file of an asset-backed document type", () => {
  let dirSync: DirectorySync;
  let testDir: string;
  let mockEntityService: ReturnType<typeof createMockEntityService>;
  const ref = createAssetRef(computeAssetDigest(TINY_PDF_BYTES));

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "test-document-import-"));
    mockEntityService = createMockEntityService({
      entityTypes: ["document"],
    });
    spyOn(mockEntityService, "getEntityTypeConfig").mockImplementation(
      (type: string) => (type === "document" ? { binaryStorage: "asset" } : {}),
    );
    spyOn(mockEntityService, "serializeEntity").mockImplementation(
      (entity: BaseEntity): string => entity.content,
    );
    spyOn(mockEntityService, "deserializeEntity").mockImplementation(
      (): Partial<BaseEntity> => ({ metadata: {} }),
    );
    dirSync = new DirectorySync({
      syncPath: testDir,
      entityService: mockEntityService,
      logger: createSilentLogger("test"),
    });
    mkdirSync(join(testDir, "document"), { recursive: true });
  });

  afterEach(() => {
    if (existsSync(testDir)) rmSync(testDir, { recursive: true, force: true });
  });

  function captureUpserts(): Array<{
    entity: Partial<BaseEntity>;
    stagedAsset?: unknown;
  }> {
    const requests: Array<{
      entity: Partial<BaseEntity>;
      stagedAsset?: unknown;
    }> = [];
    spyOn(mockEntityService, "upsertEntity").mockImplementation(
      async (request: {
        entity: Partial<BaseEntity>;
        stagedAsset?: unknown;
      }) => {
        requests.push(request);
        return {
          entityId: request.entity.id ?? "test-id",
          jobId: "test-job",
          created: true,
          skipped: false,
        };
      },
    );
    return requests;
  }

  function writePdf(sidecar?: Record<string, unknown>): void {
    writeFileSync(join(testDir, "document", "carousel.pdf"), TINY_PDF_BYTES);
    if (sidecar) {
      writeFileSync(
        join(testDir, "document", "carousel.pdf.meta.json"),
        JSON.stringify(sidecar),
      );
    }
  }

  function store(content: string, metadata: Record<string, unknown>): void {
    const stored: BaseEntity = {
      id: "carousel",
      entityType: "document",
      content,
      contentHash: "stored",
      metadata,
      visibility: "public",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
    };
    mockEntityService.getEntityWriteSnapshot = async (): Promise<{
      entity: BaseEntity;
      revision: string;
    }> => ({ entity: stored, revision: "stored" });
  }

  it("stages the file from a stream and upserts its reference with the sidecar's metadata", async () => {
    writePdf({ filename: "carousel.pdf", pageCount: 4 });
    const upserts = captureUpserts();
    const stage = spyOn(mockEntityService, "stageAsset");

    const result = await dirSync.importEntities();

    expect(result.imported).toBe(1);
    expect(upserts[0]?.entity.content).toBe(ref);
    expect(upserts[0]?.entity.metadata).toEqual({
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      pageCount: 4,
      // A file a person put in the folder.
      origin: "uploaded",
      sizeBytes: TINY_PDF_BYTES.byteLength,
    });
    expect(upserts[0]?.stagedAsset).toMatchObject({ ref });
    const source = stage.mock.calls[0]?.[0];
    expect(source instanceof Uint8Array).toBe(false);
    expect(Symbol.asyncIterator in Object(source)).toBe(true);
  });

  it("restores a non-public file's visibility on a fresh import, separate from metadata", async () => {
    await dirSync.writeEntityFile({
      entityType: "document",
      id: "carousel",
      content: TINY_PDF_DATA_URL,
      visibility: "restricted",
      contentHash: "stored",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      metadata: {
        filename: "carousel.pdf",
        mimeType: "application/pdf",
        visibility: "public",
      },
    });
    const upserts = captureUpserts();
    const result = await dirSync.importEntities();
    expect(result.imported).toBe(1);
    expect(upserts[0]?.entity.visibility).toBe("restricted");
    expect(upserts[0]?.entity.metadata).not.toHaveProperty("visibility");
  });

  it("applies a visibility-only change without restaging the file", async () => {
    writePdf({ visibility: "restricted" });
    store(ref, {
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      sizeBytes: TINY_PDF_BYTES.byteLength,
    });
    const upserts = captureUpserts();
    const result = await dirSync.importEntities();
    expect(result.imported).toBe(1);
    expect(upserts[0]?.entity.visibility).toBe("restricted");
    expect(upserts[0]?.stagedAsset).toBeUndefined();
  });

  it("carries the groups a document is kept for in its sidecar, apart from its metadata", async () => {
    await dirSync.writeEntityFile({
      entityType: "document",
      id: "carousel",
      content: TINY_PDF_DATA_URL,
      visibility: "restricted",
      groups: ["Board"],
      contentHash: "stored",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      metadata: { filename: "carousel.pdf", mimeType: "application/pdf" },
    });
    expect(
      JSON.parse(
        readFileSync(
          join(testDir, "document", "carousel.pdf.meta.json"),
          "utf-8",
        ),
      ),
    ).toMatchObject({ visibility: "restricted", groups: ["Board"] });
    const upserts = captureUpserts();
    expect((await dirSync.importEntities()).imported).toBe(1);
    expect(upserts[0]?.entity.groups).toEqual(["Board"]);
    expect(upserts[0]?.entity.metadata).not.toHaveProperty("groups");
  });

  it("carries the brains a document was written from in its sidecar, whoever may read it", async () => {
    await dirSync.writeEntityFile({
      entityType: "document",
      id: "carousel",
      content: TINY_PDF_DATA_URL,
      visibility: "public",
      fromBrains: ["third.example"],
      contentHash: "stored",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      metadata: { filename: "carousel.pdf", mimeType: "application/pdf" },
    });
    const upserts = captureUpserts();
    expect((await dirSync.importEntities()).imported).toBe(1);
    expect(upserts[0]?.entity.fromBrains).toEqual(["third.example"]);
    expect(upserts[0]?.entity.metadata).not.toHaveProperty("fromBrains");
  });

  it("does not import a document that names a group on a public record", async () => {
    const upserts = captureUpserts();
    const stage = spyOn(mockEntityService, "stageAsset");
    writePdf({ groups: ["Board"] });
    expect((await dirSync.importEntities()).failed).toBe(1);
    expect(upserts).toHaveLength(0);
    expect(stage).not.toHaveBeenCalled();
    expect(existsSync(join(testDir, "document", "carousel.pdf"))).toBe(true);
  });

  it("does not restore a malformed sidecar as a public document", async () => {
    const upserts = captureUpserts();
    writePdf({ visibility: "invalid" });
    expect((await dirSync.importEntities()).failed).toBe(1);
    writeFileSync(join(testDir, "document", "carousel.pdf.meta.json"), "{");
    expect((await dirSync.importEntities()).failed).toBe(1);
    expect(upserts).toHaveLength(0);
  });

  it("imports a file whose sidecar names its source entry as rendered", async () => {
    writePdf({
      filename: "carousel.pdf",
      sourceEntityType: "deck",
      sourceEntityId: "harbor",
    });
    const upserts = captureUpserts();

    await dirSync.importEntities();

    expect(upserts[0]?.entity.metadata).toMatchObject({ origin: "rendered" });
  });

  it("skips a document stored before origins were declared, read with the origin its sidecar implies", async () => {
    // The sidecar on disk predates the field; the stored document reads
    // with the origin its fields imply.
    writePdf({ filename: "carousel.pdf" });
    store(ref, {
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      origin: "uploaded",
      sizeBytes: TINY_PDF_BYTES.byteLength,
    });
    const upserts = captureUpserts();

    const result = await dirSync.importEntities();

    expect(result.skipped).toBe(1);
    expect(upserts).toHaveLength(0);
  });

  it("skips a file whose bytes and sidecar match the stored document, without staging", async () => {
    writePdf({ filename: "carousel.pdf" });
    store(ref, {
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      sizeBytes: TINY_PDF_BYTES.byteLength,
    });
    const upserts = captureUpserts();
    const stage = spyOn(mockEntityService, "stageAsset");

    const result = await dirSync.importEntities();

    expect(result.skipped).toBe(1);
    expect(upserts).toHaveLength(0);
    expect(stage).not.toHaveBeenCalled();
  });

  it("leaves an inline document whose bytes and sidecar match for the offline migration", async () => {
    writePdf({ filename: "carousel.pdf" });
    store(TINY_PDF_DATA_URL, {
      mimeType: "application/pdf",
      filename: "carousel.pdf",
    });
    const upserts = captureUpserts();

    const result = await dirSync.importEntities();

    expect(result.skipped).toBe(1);
    expect(upserts).toHaveLength(0);
  });

  it("keeps the stored bytes and takes a changed sidecar's metadata", async () => {
    writePdf({ filename: "carousel.pdf", title: "Renamed" });
    store(ref, {
      mimeType: "application/pdf",
      filename: "carousel.pdf",
      sizeBytes: TINY_PDF_BYTES.byteLength,
    });
    const upserts = captureUpserts();
    const stage = spyOn(mockEntityService, "stageAsset");

    const result = await dirSync.importEntities();

    expect(result.imported).toBe(1);
    expect(stage).not.toHaveBeenCalled();
    expect(upserts[0]?.entity.content).toBe(ref);
    expect(upserts[0]?.stagedAsset).toBeUndefined();
    expect(upserts[0]?.entity.metadata).toMatchObject({ title: "Renamed" });
  });

  it("reports a file that is not a PDF and leaves it in place", async () => {
    writeFileSync(
      join(testDir, "document", "carousel.pdf"),
      Buffer.from("hello"),
    );
    const upserts = captureUpserts();

    const result = await dirSync.importEntities();

    expect(upserts).toHaveLength(0);
    expect(result.skipped).toBe(1);
    expect(JSON.stringify(result)).toContain("not a PDF");
    expect(existsSync(join(testDir, "document", "carousel.pdf"))).toBe(true);
  });

  it("imports an EPUB under its own media type, without holding it whole", async () => {
    const epub = Buffer.from(testEpub());
    writeFileSync(join(testDir, "document", "harbor.epub"), epub);
    const upserts = captureUpserts();
    const stage = spyOn(mockEntityService, "stageAsset");

    const result = await dirSync.importEntities();

    expect(result.imported).toBe(1);
    expect(upserts[0]?.entity).toMatchObject({
      entityType: "document",
      id: "harbor",
      content: createAssetRef(computeAssetDigest(epub)),
      metadata: {
        mimeType: "application/epub+zip",
        filename: "harbor.epub",
        origin: "uploaded",
        sizeBytes: epub.byteLength,
      },
    });
    const source = stage.mock.calls[0]?.[0];
    expect(source instanceof Uint8Array).toBe(false);
  });

  it("reports an .epub that is not one, and a file under the other format's name, and leaves them", async () => {
    writeFileSync(join(testDir, "document", "fake.epub"), Buffer.from("PK.."));
    writeFileSync(
      join(testDir, "document", "really-a-book.pdf"),
      Buffer.from(testEpub()),
    );
    const upserts = captureUpserts();

    const result = await dirSync.importEntities();

    expect(upserts).toHaveLength(0);
    expect(result.skipped).toBe(2);
    expect(JSON.stringify(result)).toContain("the file is not an EPUB");
    expect(JSON.stringify(result)).toContain("the file is not a PDF");
    expect(existsSync(join(testDir, "document", "fake.epub"))).toBe(true);
  });

  describe("the old pending placeholder an earlier export mirrored", () => {
    const placeholder = Buffer.from(
      "%PDF-1.4\n% Pending document placeholder\n%%EOF\n",
    );
    const path = (): string => join(testDir, "document", "carousel.pdf");

    function writePlaceholder(): void {
      writeFileSync(path(), placeholder);
      writeFileSync(
        `${path()}.meta.json`,
        JSON.stringify({ filename: "carousel.pdf", status: "failed" }),
      );
    }

    it("never becomes the bytes of a document awaiting them", async () => {
      writePlaceholder();
      store("", {
        mimeType: "application/pdf",
        filename: "carousel.pdf",
        status: "failed",
      });
      const upserts = captureUpserts();
      const stage = spyOn(mockEntityService, "stageAsset");

      const result = await dirSync.importEntities();

      expect(upserts).toHaveLength(0);
      expect(stage).not.toHaveBeenCalled();
      expect(result.skipped).toBe(1);
      expect(JSON.stringify(result)).toContain("old pending placeholder");
      expect(existsSync(path())).toBe(true);
    });

    it("never becomes a document of its own", async () => {
      writePlaceholder();
      const upserts = captureUpserts();
      const stage = spyOn(mockEntityService, "stageAsset");

      const result = await dirSync.importEntities();

      expect(upserts).toHaveLength(0);
      expect(stage).not.toHaveBeenCalled();
      expect(result.skipped).toBe(1);
    });
  });
});
