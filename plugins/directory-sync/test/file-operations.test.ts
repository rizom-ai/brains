import { computeAssetDigest, createAssetRef } from "@brains/plugins";
import {
  createMockAssetStore,
  createTestEntity,
} from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { createHash } from "node:crypto";
import { FileOperations, type OwnWrite } from "../src/lib/file-operations";
import {
  mkdirSync,
  rmSync,
  writeFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  mkdtempSync,
  utimesSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";
import type { BaseEntity } from "@brains/plugins";
import type { FileOperationsEntityService } from "../src/lib/file-operations";
import type { RawEntity } from "../src/types";
import {
  TINY_PDF_BYTES,
  TINY_PDF_DATA_URL,
  TINY_PNG_BYTES,
  TINY_PNG_DATA_URL,
} from "./fixtures";

describe("FileOperations", () => {
  let fileOps: FileOperations;
  let testDir: string;
  let mockEntityService: FileOperationsEntityService;
  let assetStore: ReturnType<typeof createMockAssetStore>;

  beforeEach(() => {
    // Create a unique test directory
    testDir = mkdtempSync(join(tmpdir(), "test-file-ops-"));

    assetStore = createMockAssetStore();
    mockEntityService = {
      serializeEntity: (entity: BaseEntity): string =>
        `# ${entity.id}\n\n${entity.content}`,
      hasEntityType: (): boolean => true,
      openAsset: assetStore.openAsset,
      getEntityTypes: (): string[] => [],
      fileExtension: (): ".md" | ".yaml" => ".md",
      deserializeEntity: (): Record<string, never> => ({}),
      unkeptFrontmatterKeys: (): string[] => [],
      unkeptText: (): string[] => [],
      getEntityTypeConfig: (): { containedIn?: string } => ({}),
    };

    fileOps = new FileOperations(testDir, mockEntityService);
  });

  afterEach(() => {
    // Clean up test directory
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
  });

  describe("writing entity files", () => {
    it("never lets a reader see an exported note before it is complete", async () => {
      // A plain write creates the file before its content lands; a reader
      // polling for the file (the watcher, Git, a test) could see it empty.
      const entities = Array.from({ length: 200 }, (_, index) =>
        createTestEntity("note", {
          id: `exported-${index}`,
          content: "The new body.",
        }),
      );
      const expected = new Map(
        entities.map((entity) => [
          fileOps.getFilePath(entity.id, entity.entityType),
          mockEntityService.serializeEntity(entity),
        ]),
      );
      let done = false;
      const incomplete = new Set<string>();
      const observe = async (): Promise<void> => {
        for (const [path, content] of expected)
          if (existsSync(path) && readFileSync(path, "utf-8") !== content)
            incomplete.add(path);
        if (done) return;
        await new Promise((resolve) => setImmediate(resolve));
        return observe();
      };
      const writes = Promise.all(
        entities.map((entity) => fileOps.writeEntity(entity)),
      ).finally(() => {
        done = true;
      });

      await Promise.all([writes, observe()]);

      expect([...incomplete]).toEqual([]);
      expect(
        readdirSync(testDir).filter((name) => name.startsWith(".")),
      ).toEqual([]);
    });
  });

  describe("reporting its own writes", () => {
    const sha256 = (data: string | Uint8Array): string =>
      createHash("sha256").update(data).digest("hex");
    let writes: OwnWrite[];

    beforeEach(() => {
      writes = [];
      fileOps.onOwnWrite((write) => writes.push(write));
    });

    it("reports the bytes it left in a file it wrote", async () => {
      const note = createTestEntity("note", { id: "a", content: "Body" });

      await fileOps.writeEntity(note);

      const path = fileOps.getFilePath("a", "note");
      expect(writes).toEqual([{ path, digest: sha256(readFileSync(path)) }]);
    });

    it("reports nothing for an export that writes nothing", async () => {
      const note = createTestEntity("note", { id: "a", content: "Body" });
      await fileOps.writeEntity(note);
      writes = [];
      fileOps.onOwnWrite((write) => writes.push(write));

      // The file already holds this version.
      await fileOps.writeEntity(note);
      // A placeholder has no bytes to write.
      await fileOps.writeEntity(
        createTestEntity("image", { id: "pending", content: "" }),
      );
      // Nothing is there to remove.
      await fileOps.deleteEntityFiles("note", "never-written");

      expect(writes).toEqual([]);
    });

    it("reports an image's bytes, and the file of another format it replaced", async () => {
      mkdirSync(join(testDir, "image"), { recursive: true });
      const stale = join(testDir, "image", "cover.jpg");
      writeFileSync(stale, "an earlier format");

      await fileOps.writeEntity(
        createTestEntity("image", { id: "cover", content: TINY_PNG_DATA_URL }),
      );

      expect(writes).toContainEqual({ path: stale, digest: null });
      expect(writes).toContainEqual({
        path: join(testDir, "image", "cover.png"),
        digest: sha256(TINY_PNG_BYTES),
      });
      expect(writes).toHaveLength(2);
    });

    it("reports a file it removed as gone", async () => {
      await fileOps.writeEntity(
        createTestEntity("note", { id: "a", content: "Body" }),
      );
      writes = [];
      fileOps.onOwnWrite((write) => writes.push(write));

      await fileOps.deleteEntityFiles("note", "a");

      expect(writes).toEqual([
        { path: fileOps.getFilePath("a", "note"), digest: null },
      ]);
    });
  });

  describe("Entity ID Reconstruction from Path", () => {
    it("should reconstruct colon-based IDs from nested paths", async () => {
      // Create a nested file structure
      const nestedDir = join(testDir, "site-content", "landing");
      mkdirSync(nestedDir, { recursive: true });

      const filePath = join(nestedDir, "hero.md");
      writeFileSync(filePath, "# Hero Content");

      // Read entity
      const entity = await fileOps.readEntity("site-content/landing/hero.md");

      expect(entity.entityType).toBe("site-content");
      expect(entity.id).toBe("landing:hero");
    });

    it("should handle simple files without subdirectories", async () => {
      mkdirSync(join(testDir, "topic"), { recursive: true });
      writeFileSync(join(testDir, "topic", "simple.md"), "# Topic");

      const entity = await fileOps.readEntity("topic/simple.md");

      expect(entity.entityType).toBe("topic");
      expect(entity.id).toBe("simple");
    });

    it("should handle deeply nested structures", async () => {
      const deepDir = join(testDir, "topic", "tech", "web", "frontend");
      mkdirSync(deepDir, { recursive: true });
      writeFileSync(join(deepDir, "react.md"), "# React");

      const entity = await fileOps.readEntity(
        "topic/tech/web/frontend/react.md",
      );

      expect(entity.entityType).toBe("topic");
      expect(entity.id).toBe("tech:web:frontend:react");
    });

    it("should roundtrip entities with colon IDs correctly", async () => {
      // Write entity with colon ID
      const entityContent = "# Hero Section";
      const entity = createTestEntity("site-content", {
        id: "landing:hero",
        content: entityContent,
        metadata: {},
      });

      await fileOps.writeEntity(entity);

      // Verify file was created in the right place
      const expectedPath = join(testDir, "site-content", "landing", "hero.md");
      expect(existsSync(expectedPath)).toBe(true);

      // Read it back
      const readEntity = await fileOps.readEntity(
        "site-content/landing/hero.md",
      );
      expect(readEntity.id).toBe("landing:hero");
      expect(readEntity.entityType).toBe("site-content");
    });
  });

  describe("Entity ID Path Mapping", () => {
    describe("getEntityFilePath", () => {
      it("should map simple entity IDs to flat files", () => {
        const testContent = "test";
        const entity = createTestEntity("topic", {
          id: "simple-id",
          content: testContent,
          metadata: {},
        });

        const path = fileOps.getEntityFilePath(entity);
        expect(path).toBe(join(testDir, "topic", "simple-id.md"));
      });

      it("should map entity IDs with colons to subdirectories", () => {
        const content = "test";
        const entity = createTestEntity("summary", {
          id: "daily:2024-01-27",
          content,
          metadata: {},
        });

        const path = fileOps.getEntityFilePath(entity);
        expect(path).toBe(join(testDir, "summary", "daily", "2024-01-27.md"));
      });

      it("should handle multiple colons creating nested directories", () => {
        const content = "test";
        const entity = createTestEntity("topic", {
          id: "tech:ai:llms:gpt4",
          content,
          metadata: {},
        });

        const path = fileOps.getEntityFilePath(entity);
        expect(path).toBe(
          join(testDir, "topic", "tech", "ai", "llms", "gpt4.md"),
        );
      });

      it("keeps a nested note's diagnostic path without stripping its prefix", () => {
        const content = "test";
        const entity = createTestEntity("note", {
          id: "note:entity:test",
          content,
          metadata: {},
        });

        // The write guard refuses this historical ID; the builder remains diagnostic.
        const path = fileOps.getEntityFilePath(entity);
        expect(path).toBe(join(testDir, "note", "entity", "test.md"));
      });

      it("should handle empty ID parts gracefully", () => {
        const content = "test";
        const entity = createTestEntity("summary", {
          id: "summary::2024", // Double colon
          content,
          metadata: {},
        });

        const path = fileOps.getEntityFilePath(entity);
        // Should skip empty parts
        expect(path).toBe(join(testDir, "summary", "summary", "2024.md"));
      });
    });

    describe("writeEntity with subdirectories", () => {
      it("refuses a nested note without creating its parent directories", async () => {
        const entity = createTestEntity("note", {
          id: "book-1:part-1:chapter-2",
          content: "Nested note",
          metadata: {},
        });
        const error = await fileOps
          .writeEntity(entity)
          .catch((failure: unknown) => failure);
        expect(error).toMatchObject({
          name: "EntityPlacementError",
          owner: { entityType: "book-1", id: "part-1:chapter-2" },
        });
        expect(existsSync(join(testDir, "book-1"))).toBe(false);
        expect(existsSync(join(testDir, "note"))).toBe(false);
        expect(entity.id).toBe("book-1:part-1:chapter-2");
      });
      it("should create necessary subdirectories when writing", async () => {
        const entityContent = "Daily summary content";
        const entity = createTestEntity("summary", {
          id: "daily:2024:01:27",
          content: entityContent,
          metadata: {},
        });

        await fileOps.writeEntity(entity);

        const expectedPath = join(
          testDir,
          "summary",
          "daily",
          "2024",
          "01",
          "27.md",
        );
        expect(existsSync(expectedPath)).toBe(true);

        const content = readFileSync(expectedPath, "utf-8");
        expect(content).toContain("daily:2024:01:27");
      });

      it("should create deeply nested directories", async () => {
        const entityContent = "Deeply nested";
        const entity = createTestEntity("test", {
          id: "a:b:c:d:e:f",
          content: entityContent,
          metadata: {},
        });

        await fileOps.writeEntity(entity);

        const expectedPath = join(
          testDir,
          "test",
          "a",
          "b",
          "c",
          "d",
          "e",
          "f.md",
        );
        expect(existsSync(expectedPath)).toBe(true);
      });
    });

    describe("readEntity from subdirectories", () => {
      it("should read entities from nested paths", async () => {
        // First create the nested structure
        const subdir = join(testDir, "summary", "daily", "2024");
        mkdirSync(subdir, { recursive: true });

        const filePath = join(subdir, "01-27.md");
        writeFileSync(filePath, "# Test Summary\n\nContent here");

        // Read using relative path
        const entity = await fileOps.readEntity("summary/daily/2024/01-27.md");

        expect(entity.entityType).toBe("summary");
        expect(entity.id).toBe("daily:2024:01-27"); // Full ID reconstructed from path
        expect(entity.content).toContain("Test Summary");
      });

      it("should reconstruct entity ID from path with colons", async () => {
        // Create a file that was written with colon-based ID
        const subdir = join(testDir, "topic", "tech", "ai");
        mkdirSync(subdir, { recursive: true });

        const filePath = join(subdir, "llms.md");
        writeFileSync(filePath, "# AI Topic\n\nLLM content");

        const entity = await fileOps.readEntity("topic/tech/ai/llms.md");

        expect(entity.entityType).toBe("topic");
        // ID should be reconstructed from nested path
        expect(entity.id).toBe("tech:ai:llms");
      });
    });

    describe("getAllMarkdownFiles with subdirectories", () => {
      it("should find files in nested subdirectories", async () => {
        // Create nested structure with files
        const paths = [
          join(testDir, "summary", "daily", "2024", "01-27.md"),
          join(testDir, "summary", "daily", "2024", "01-28.md"),
          join(testDir, "topic", "tech", "ai", "llms.md"),
          join(testDir, "link", "simple.md"),
        ];

        paths.forEach((path) => {
          mkdirSync(join(path, ".."), { recursive: true });
          writeFileSync(path, "test content");
        });

        const files = await fileOps.getAllMarkdownFiles();

        expect(files).toContain("summary/daily/2024/01-27.md");
        expect(files).toContain("summary/daily/2024/01-28.md");
        expect(files).toContain("topic/tech/ai/llms.md");
        expect(files).toContain("link/simple.md");
        expect(files.length).toBe(4);
      });

      it("should handle mixed flat and nested files", async () => {
        // Create mix of flat and nested files
        mkdirSync(join(testDir, "topic"), { recursive: true });
        mkdirSync(join(testDir, "summary", "daily"), { recursive: true });

        writeFileSync(join(testDir, "topic", "flat.md"), "flat");
        writeFileSync(join(testDir, "summary", "daily", "nested.md"), "nested");
        writeFileSync(join(testDir, "root.md"), "root");

        const files = await fileOps.getAllMarkdownFiles();

        expect(files).toContain("root.md");
        expect(files).toContain("topic/flat.md");
        expect(files).toContain("summary/daily/nested.md");
      });

      it("should skip root directories that are not registered entity types", async () => {
        const selectiveService: FileOperationsEntityService = {
          serializeEntity: () => "",
          hasEntityType: (type: string) => ["post", "link"].includes(type),
          openAsset: assetStore.openAsset,
          getEntityTypes: () => ["post", "link"],
          fileExtension: (): ".md" | ".yaml" => ".md",
          deserializeEntity: (): Record<string, never> => ({}),
          unkeptFrontmatterKeys: (): string[] => [],
          unkeptText: (): string[] => [],
          getEntityTypeConfig: (): { containedIn?: string } => ({}),
        };
        const selectiveFileOps = new FileOperations(testDir, selectiveService);

        mkdirSync(join(testDir, "post"), { recursive: true });
        mkdirSync(join(testDir, "link"), { recursive: true });
        mkdirSync(join(testDir, "templates"), { recursive: true });

        writeFileSync(join(testDir, "post", "hello.md"), "post");
        writeFileSync(join(testDir, "link", "ref.md"), "link");
        writeFileSync(join(testDir, "templates", "post.md"), "template");
        writeFileSync(join(testDir, "root.md"), "root");

        const files = await selectiveFileOps.getAllMarkdownFiles();

        expect(files).toContain("post/hello.md");
        expect(files).toContain("link/ref.md");
        expect(files).toContain("root.md");
        expect(files).not.toContain("templates/post.md");
      });
    });
  });

  describe("contained entities", () => {
    // Book sections are contained in their book.
    const books: FileOperationsEntityService = {
      serializeEntity: (entity: BaseEntity): string => entity.content,
      hasEntityType: (type: string) => ["book", "book-section"].includes(type),
      getEntityTypes: () => ["book", "book-section"],
      fileExtension: (): ".md" | ".yaml" => ".md",
      deserializeEntity: (): Record<string, never> => ({}),
      unkeptFrontmatterKeys: (): string[] => [],
      unkeptText: (): string[] => [],
      getEntityTypeConfig: (type: string) =>
        type === "book-section" ? { containedIn: "book" } : {},
      openAsset: createMockAssetStore().openAsset,
    };

    it("writes a section into its book's folder and reads it back", async () => {
      const files = new FileOperations(testDir, books);
      const section = createTestEntity("book-section", {
        id: "zara:00036-zweiter-theil:00039-inseln",
        content: "Text.",
      });

      await files.writeEntity(section);
      const path = join(
        testDir,
        "book/zara/00036-zweiter-theil/00039-inseln.md",
      );

      expect(existsSync(path)).toBe(true);
      expect(files.parseEntityFromPath(path)).toEqual({
        entityType: "book-section",
        id: section.id,
      });
      expect(files.parseEntityFromPath(join(testDir, "book/zara.md"))).toEqual({
        entityType: "book",
        id: "zara",
      });
    });

    it("makes no folder of its own for a contained type", async () => {
      await new FileOperations(testDir, books).ensureDirectoryStructure([
        "book",
        "book-section",
      ]);

      expect(existsSync(join(testDir, "book"))).toBe(true);
      expect(existsSync(join(testDir, "book-section"))).toBe(false);
    });
  });

  describe("Image File Support", () => {
    it("writes an asset-backed image from its stored chunks", async () => {
      const asset = await assetStore.stageAsset(TINY_PNG_BYTES);
      const entity = createTestEntity("image", {
        id: "robot",
        content: asset.ref,
        metadata: { format: "png", mediaType: "image/png" },
      });

      await fileOps.writeEntity(entity);

      expect(
        readFileSync(join(testDir, "image", "robot.png")).equals(
          TINY_PNG_BYTES,
        ),
      ).toBe(true);
    });

    it("leaves the previous file whole when streaming an asset fails", async () => {
      const previous = Buffer.from("previous image bytes");
      mkdirSync(join(testDir, "image"), { recursive: true });
      writeFileSync(join(testDir, "image", "robot.png"), previous);
      const failing = new FileOperations(testDir, {
        ...mockEntityService,
        openAsset: async (): Promise<AsyncIterable<Uint8Array>> =>
          (async function* (): AsyncGenerator<Uint8Array> {
            yield TINY_PNG_BYTES.subarray(0, 8);
            throw new Error("chunk 2 failed its integrity check");
          })(),
      });
      const asset = await assetStore.stageAsset(TINY_PNG_BYTES);

      const error = await failing
        .writeEntity(
          createTestEntity("image", {
            id: "robot",
            content: asset.ref,
            metadata: { format: "png", mediaType: "image/png" },
          }),
        )
        .catch((failure: unknown) => failure);

      expect(error).toMatchObject({
        message: expect.stringContaining("integrity"),
      });

      expect(readFileSync(join(testDir, "image", "robot.png"))).toEqual(
        previous,
      );
      expect(readdirSync(join(testDir, "image"))).toEqual(["robot.png"]);
    });

    it("writes no file for an image whose bytes do not exist yet", async () => {
      await fileOps.writeEntity(
        createTestEntity("image", {
          id: "pending",
          content: "",
          metadata: { status: "pending" },
        }),
      );

      expect(existsSync(join(testDir, "image"))).toBe(false);
    });

    it("leaves an asset-backed image file untouched when its bytes match", async () => {
      const asset = await assetStore.stageAsset(TINY_PNG_BYTES);
      mkdirSync(join(testDir, "image"), { recursive: true });
      const filePath = join(testDir, "image", "robot.png");
      writeFileSync(filePath, TINY_PNG_BYTES);
      const backdated = new Date(Date.now() - 60_000);
      utimesSync(filePath, backdated, backdated);
      const mtimeBefore = statSync(filePath).mtime.getTime();

      await fileOps.writeEntity(
        createTestEntity("image", {
          id: "robot",
          content: asset.ref,
          metadata: { format: "png", mediaType: "image/png" },
        }),
      );

      expect(statSync(filePath).mtime.getTime()).toBe(mtimeBefore);
    });

    it("should read image files from image/ directory as base64 data URLs", async () => {
      // Create image file in image/ directory
      mkdirSync(join(testDir, "image"), { recursive: true });
      const imagePath = join(testDir, "image", "test-photo.png");
      writeFileSync(imagePath, TINY_PNG_BYTES);

      const entity = await fileOps.readEntity("image/test-photo.png");

      expect(entity.entityType).toBe("image");
      expect(entity.id).toBe("test-photo");
      expect(entity.content).toBe(TINY_PNG_DATA_URL);
    });

    it("should write image entities as binary files in image/ directory", async () => {
      const entity = createTestEntity("image", {
        id: "my-image",
        content: TINY_PNG_DATA_URL,
        metadata: { format: "png" },
      });

      await fileOps.writeEntity(entity);

      const expectedPath = join(testDir, "image", "my-image.png");
      expect(existsSync(expectedPath)).toBe(true);

      // Verify binary content
      const writtenBytes = readFileSync(expectedPath);
      expect(writtenBytes.equals(TINY_PNG_BYTES)).toBe(true);
    });

    it("should include image files from image/ directory in getAllSyncFiles", async () => {
      // Create mix of markdown and image files
      mkdirSync(join(testDir, "topic"), { recursive: true });
      mkdirSync(join(testDir, "image"), { recursive: true });

      writeFileSync(join(testDir, "topic", "test.md"), "# Topic");
      writeFileSync(join(testDir, "image", "photo.png"), TINY_PNG_BYTES);
      writeFileSync(join(testDir, "image", "banner.jpg"), TINY_PNG_BYTES);

      const files = await fileOps.getAllSyncFiles();

      expect(files).toContain("topic/test.md");
      expect(files).toContain("image/photo.png");
      expect(files).toContain("image/banner.jpg");
    });

    it("should NOT include image files from non-image directories", async () => {
      // Create image files in wrong directory
      mkdirSync(join(testDir, "topic"), { recursive: true });

      writeFileSync(join(testDir, "topic", "test.md"), "# Topic");
      writeFileSync(join(testDir, "topic", "photo.png"), TINY_PNG_BYTES); // Wrong!

      const files = await fileOps.getAllSyncFiles();

      expect(files).toContain("topic/test.md");
      expect(files).not.toContain("topic/photo.png"); // Should be ignored
    });

    it("should handle different image formats in image/ directory", async () => {
      mkdirSync(join(testDir, "image"), { recursive: true });

      // Test various image extensions
      const extensions = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"];

      for (const ext of extensions) {
        const fileName = `test${ext}`;
        writeFileSync(join(testDir, "image", fileName), TINY_PNG_BYTES);

        const entity = await fileOps.readEntity(`image/${fileName}`);
        expect(entity.entityType).toBe("image");
        expect(entity.id).toBe("test");
      }
    });

    it("should converge an image to one path when its content format changes", async () => {
      const pngEntity = createTestEntity("image", {
        id: "photo",
        content: TINY_PNG_DATA_URL,
        metadata: { format: "png" },
      });
      await fileOps.writeEntity(pngEntity);
      expect(existsSync(join(testDir, "image", "photo.png"))).toBe(true);

      const jpgEntity = createTestEntity("image", {
        id: "photo",
        content: "data:image/jpeg;base64," + TINY_PNG_BYTES.toString("base64"),
        metadata: { format: "jpg" },
      });

      await fileOps.writeEntity(jpgEntity);

      expect(existsSync(join(testDir, "image", "photo.jpg"))).toBe(true);
      expect(existsSync(join(testDir, "image", "photo.png"))).toBe(false);
    });

    it("writes the decoded bytes of a data URL that ends in a newline", async () => {
      const entity = createTestEntity("image", {
        id: "text-form",
        content: `${TINY_PNG_DATA_URL}\n`,
        metadata: { format: "png" },
      });

      await fileOps.writeEntity(entity);

      expect(
        readFileSync(join(testDir, "image", "text-form.png")).equals(
          TINY_PNG_BYTES,
        ),
      ).toBe(true);
    });

    it("refuses to write content that is not a base64 data URL", async () => {
      const entity = createTestEntity("image", {
        id: "not-a-data-url",
        content: "# not an image",
        metadata: { format: "png" },
      });

      await expect(fileOps.writeEntity(entity)).rejects.toThrow("data URL");
      expect(existsSync(join(testDir, "image", "not-a-data-url.png"))).toBe(
        false,
      );
    });

    it("should roundtrip image entities correctly", async () => {
      const entity = createTestEntity("image", {
        id: "roundtrip-test",
        content: TINY_PNG_DATA_URL,
        metadata: { format: "png" },
      });

      // Write
      await fileOps.writeEntity(entity);

      // Read back
      const readEntity = await fileOps.readEntity("image/roundtrip-test.png");

      expect(readEntity.id).toBe("roundtrip-test");
      expect(readEntity.entityType).toBe("image");
      expect(readEntity.content).toBe(TINY_PNG_DATA_URL);
    });
  });

  describe("Document File Support", () => {
    it("names both formats' files, and their sidecars, as a document's to delete", () => {
      const paths = fileOps
        .getEntityDeletePaths("document", "harbor")
        .map((path) => path.slice(testDir.length + 1));

      expect(paths).toEqual([
        "document/harbor.pdf",
        "document/harbor.pdf.meta.json",
        "document/harbor.epub",
        "document/harbor.epub.meta.json",
      ]);
    });

    it("reads an EPUB with no sidecar as an EPUB a person put there", async () => {
      mkdirSync(join(testDir, "document"), { recursive: true });
      writeFileSync(join(testDir, "document", "harbor.epub"), "PK");

      expect(
        await fileOps.readDocumentSidecar(
          join(testDir, "document", "harbor.epub"),
          "document/harbor.epub",
        ),
      ).toEqual({
        mimeType: "application/epub+zip",
        filename: "harbor.epub",
        origin: "uploaded",
      });
    });

    it("should read PDF files from document/ directory as base64 data URLs", async () => {
      mkdirSync(join(testDir, "document"), { recursive: true });
      const documentPath = join(testDir, "document", "carousel.pdf");
      writeFileSync(documentPath, TINY_PDF_BYTES);

      const entity = await fileOps.readEntity("document/carousel.pdf");

      expect(entity.entityType).toBe("document");
      expect(entity.id).toBe("carousel");
      expect(entity.content).toBe(TINY_PDF_DATA_URL);
    });

    it("should write document entities as binary PDF files in document/ directory", async () => {
      const entity = createTestEntity("document", {
        id: "carousel",
        content: TINY_PDF_DATA_URL,
        metadata: { mimeType: "application/pdf", filename: "carousel.pdf" },
      });

      await fileOps.writeEntity(entity);

      const expectedPath = join(testDir, "document", "carousel.pdf");
      expect(existsSync(expectedPath)).toBe(true);
      expect(existsSync(join(testDir, "document", "carousel.md"))).toBe(false);

      const writtenBytes = readFileSync(expectedPath);
      expect(writtenBytes.equals(TINY_PDF_BYTES)).toBe(true);
    });

    it("should include PDF files from document/ directory in getAllSyncFiles", async () => {
      mkdirSync(join(testDir, "topic"), { recursive: true });
      mkdirSync(join(testDir, "document"), { recursive: true });

      writeFileSync(join(testDir, "topic", "test.md"), "# Topic");
      writeFileSync(join(testDir, "document", "carousel.pdf"), TINY_PDF_BYTES);

      const files = await fileOps.getAllSyncFiles();

      expect(files).toContain("topic/test.md");
      expect(files).toContain("document/carousel.pdf");
    });

    it("should roundtrip document entities correctly", async () => {
      const entity = createTestEntity("document", {
        id: "roundtrip-carousel",
        content: TINY_PDF_DATA_URL,
        metadata: { mimeType: "application/pdf", filename: "carousel.pdf" },
      });

      await fileOps.writeEntity(entity);

      const readEntity = await fileOps.readEntity(
        "document/roundtrip-carousel.pdf",
      );

      expect(readEntity.id).toBe("roundtrip-carousel");
      expect(readEntity.entityType).toBe("document");
      expect(readEntity.content).toBe(TINY_PDF_DATA_URL);
    });

    it("should persist document metadata in a sidecar JSON file", async () => {
      const entity = createTestEntity("document", {
        id: "carousel-with-metadata",
        content: TINY_PDF_DATA_URL,
        metadata: {
          mimeType: "application/pdf",
          filename: "carousel.pdf",
          pageCount: 3,
          dedupKey: "carousel:post-1",
        },
      });

      await fileOps.writeEntity(entity);

      const sidecarPath = join(
        testDir,
        "document",
        "carousel-with-metadata.pdf.meta.json",
      );
      expect(existsSync(sidecarPath)).toBe(true);

      const sidecar = JSON.parse(readFileSync(sidecarPath, "utf-8"));
      expect(sidecar).toEqual({
        filename: "carousel.pdf",
        pageCount: 3,
        dedupKey: "carousel:post-1",
      });
    });

    it("writes an asset-backed document from its stored chunks, its size implicit in the file", async () => {
      const asset = await assetStore.stageAsset(TINY_PDF_BYTES);
      const entity = createTestEntity("document", {
        id: "stored-carousel",
        content: asset.ref,
        metadata: {
          mimeType: "application/pdf",
          sizeBytes: TINY_PDF_BYTES.byteLength,
          filename: "carousel.pdf",
          pageCount: 3,
        },
      });

      await fileOps.writeEntity(entity);

      expect(
        readFileSync(join(testDir, "document", "stored-carousel.pdf")).equals(
          TINY_PDF_BYTES,
        ),
      ).toBe(true);
      expect(
        JSON.parse(
          readFileSync(
            join(testDir, "document", "stored-carousel.pdf.meta.json"),
            "utf-8",
          ),
        ),
      ).toEqual({ filename: "carousel.pdf", pageCount: 3 });
    });

    it("rewrites an asset-backed document's sidecar when only its metadata changed", async () => {
      const asset = await assetStore.stageAsset(TINY_PDF_BYTES);
      const entity = createTestEntity("document", {
        id: "stored-carousel",
        content: asset.ref,
        metadata: { mimeType: "application/pdf", filename: "carousel.pdf" },
      });
      await fileOps.writeEntity(entity);

      await fileOps.writeEntity({
        ...entity,
        metadata: { ...entity.metadata, title: "Renamed" },
      });

      expect(
        JSON.parse(
          readFileSync(
            join(testDir, "document", "stored-carousel.pdf.meta.json"),
            "utf-8",
          ),
        ),
      ).toEqual({ filename: "carousel.pdf", title: "Renamed" });
    });

    it("should read document sidecar metadata with a path-derived filename fallback", async () => {
      mkdirSync(join(testDir, "document"), { recursive: true });
      writeFileSync(join(testDir, "document", "carousel.pdf"), TINY_PDF_BYTES);
      writeFileSync(
        join(testDir, "document", "carousel.pdf.meta.json"),
        JSON.stringify({ pageCount: 3, dedupKey: "carousel:post-1" }),
      );

      const entity = await fileOps.readEntity("document/carousel.pdf");

      expect(entity.metadata).toEqual({
        mimeType: "application/pdf",
        filename: "carousel.pdf",
        pageCount: 3,
        dedupKey: "carousel:post-1",
        origin: "uploaded",
      });
    });

    it("should round-trip the full document metadata via write+read", async () => {
      const entity = createTestEntity("document", {
        id: "full-roundtrip",
        content: TINY_PDF_DATA_URL,
        metadata: {
          mimeType: "application/pdf",
          filename: "original-name.pdf",
          pageCount: 7,
          sourceEntityType: "social-post",
          sourceEntityId: "post-1",
          attachmentType: "carousel",
          dedupKey: "carousel-template:social-post:post-1:abc",
        },
      });

      await fileOps.writeEntity(entity);
      const readEntity = await fileOps.readEntity(
        "document/full-roundtrip.pdf",
      );

      expect(readEntity.metadata).toEqual({
        mimeType: "application/pdf",
        filename: "original-name.pdf",
        pageCount: 7,
        sourceEntityType: "social-post",
        sourceEntityId: "post-1",
        attachmentType: "carousel",
        dedupKey: "carousel-template:social-post:post-1:abc",
        // Written before origins were declared: its source entry implies it.
        origin: "rendered",
      });
    });

    it("should default mimeType and filename when no sidecar exists", async () => {
      mkdirSync(join(testDir, "document"), { recursive: true });
      writeFileSync(
        join(testDir, "document", "hand-placed.pdf"),
        TINY_PDF_BYTES,
      );

      const entity = await fileOps.readEntity("document/hand-placed.pdf");

      expect(entity.metadata).toEqual({
        mimeType: "application/pdf",
        filename: "hand-placed.pdf",
        // A file a person put in the folder.
        origin: "uploaded",
      });
    });

    it("should exclude sidecar JSON files from sync file discovery", async () => {
      mkdirSync(join(testDir, "document"), { recursive: true });
      writeFileSync(join(testDir, "document", "carousel.pdf"), TINY_PDF_BYTES);
      writeFileSync(
        join(testDir, "document", "carousel.pdf.meta.json"),
        JSON.stringify({ filename: "carousel.pdf" }),
      );

      const files = await fileOps.getAllSyncFiles();

      expect(files).toContain("document/carousel.pdf");
      expect(files).not.toContain("document/carousel.pdf.meta.json");
    });
  });

  describe("Windows Compatibility", () => {
    it("should not create files with colons in the filename", async () => {
      const entityContent = "test";
      const entity = createTestEntity("summary", {
        id: "summary:daily:2024-01-27",
        content: entityContent,
        metadata: {},
      });

      await fileOps.writeEntity(entity);

      // Check that no file with colons exists
      const badPath = join(testDir, "summary", "summary:daily:2024-01-27.md");
      expect(existsSync(badPath)).toBe(false);

      // Check that the properly nested file exists
      const goodPath = join(
        testDir,
        "summary",
        "summary",
        "daily",
        "2024-01-27.md",
      );
      expect(existsSync(goodPath)).toBe(true);
    });

    it("should handle Windows-style paths correctly", () => {
      const entityContent = "test";
      const entity = createTestEntity("topic", {
        id: "path:to:file",
        content: entityContent,
        metadata: {},
      });

      const path = fileOps.getEntityFilePath(entity);

      // Should use proper path separator for the platform
      // and not have colons in filename
      expect(path).not.toContain("path:to:file.md");
      expect(path).toContain(join("topic", "path", "to", "file.md"));
    });
  });

  describe("Stale Content Protection", () => {
    it("should skip write when serialized content matches file content", async () => {
      // Setup: Create a file with specific content
      mkdirSync(join(testDir, "topic"), { recursive: true });
      const filePath = join(testDir, "topic", "test-topic.md");

      // The mock serializeEntity returns "# {id}\n\n{content}"
      // So for id="test-topic" and content="Same content", it produces:
      const expectedSerializedContent = "# test-topic\n\nSame content";
      writeFileSync(filePath, expectedSerializedContent);

      // Create entity that will serialize to the SAME content
      const entity = createTestEntity("topic", {
        id: "test-topic",
        content: "Same content",
        metadata: {},
      });

      // Backdate the file so a rewrite would move its mtime forward by a full
      // minute. Asserting on that is deterministic, where sleeping briefly and
      // hoping the clock ticked depends on filesystem timestamp granularity.
      const backdated = new Date(Date.now() - 60_000);
      utimesSync(filePath, backdated, backdated);
      const mtimeBefore = statSync(filePath).mtime.getTime();

      // Try to write
      await fileOps.writeEntity(entity);

      // Verify file was NOT modified (mtime unchanged)
      const mtimeAfter = statSync(filePath).mtime.getTime();
      expect(mtimeAfter).toBe(mtimeBefore);

      // Content should remain the same
      const actualContent = readFileSync(filePath, "utf-8");
      expect(actualContent).toBe(expectedSerializedContent);
    });

    it("should write when serialized content differs from file content", async () => {
      // Setup: Create a file with OLD content
      mkdirSync(join(testDir, "topic"), { recursive: true });
      const filePath = join(testDir, "topic", "test-topic.md");
      writeFileSync(filePath, "# test-topic\n\nOld content");

      // Create entity with DIFFERENT content
      const entity = createTestEntity("topic", {
        id: "test-topic",
        content: "New content",
        metadata: {},
      });

      await fileOps.writeEntity(entity);

      // Verify file WAS updated
      const actualContent = readFileSync(filePath, "utf-8");
      expect(actualContent).toBe("# test-topic\n\nNew content");
    });

    it("should write when file does not exist", async () => {
      const filePath = join(testDir, "topic", "new-topic.md");
      expect(existsSync(filePath)).toBe(false);

      const entity = createTestEntity("topic", {
        id: "new-topic",
        content: "Brand new content",
        metadata: {},
      });

      await fileOps.writeEntity(entity);

      // Verify file was created
      expect(existsSync(filePath)).toBe(true);
      const content = readFileSync(filePath, "utf-8");
      expect(content).toBe("# new-topic\n\nBrand new content");
    });

    it("should skip write for image when content matches", async () => {
      mkdirSync(join(testDir, "image"), { recursive: true });
      const filePath = join(testDir, "image", "test-image.png");
      writeFileSync(filePath, TINY_PNG_BYTES);

      // Backdated for the same reason as the topic case above.
      const backdated = new Date(Date.now() - 60_000);
      utimesSync(filePath, backdated, backdated);
      const mtimeBefore = statSync(filePath).mtime.getTime();

      const entity = createTestEntity("image", {
        id: "test-image",
        content: TINY_PNG_DATA_URL,
        metadata: { format: "png" },
      });

      await fileOps.writeEntity(entity);

      // Verify file was NOT modified
      const mtimeAfter = statSync(filePath).mtime.getTime();
      expect(mtimeAfter).toBe(mtimeBefore);
    });

    it("should write image when content differs", async () => {
      // Use a different 1x1 PNG (grayscale) as the "old" content
      const oldImageBytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        "base64",
      );

      mkdirSync(join(testDir, "image"), { recursive: true });
      const filePath = join(testDir, "image", "test-image.png");
      writeFileSync(filePath, oldImageBytes);

      const entity = createTestEntity("image", {
        id: "test-image",
        content: TINY_PNG_DATA_URL,
        metadata: { format: "png" },
      });

      await fileOps.writeEntity(entity);

      const actualBytes = readFileSync(filePath);
      expect(actualBytes.equals(TINY_PNG_BYTES)).toBe(true);
    });
  });

  describe("shouldUpdateEntity with asset-backed images", () => {
    beforeEach(() => {
      fileOps = new FileOperations(testDir, {
        ...mockEntityService,
        getEntityTypeConfig: (type: string): { binaryStorage?: "asset" } =>
          type === "image" ? { binaryStorage: "asset" } : {},
      });
    });

    const rawImage = (content: string): RawEntity => ({
      entityType: "image",
      id: "robot",
      content,
      created: new Date(0),
      updated: new Date(0),
    });

    it("skips a file whose bytes match the stored asset", () => {
      const existing = createTestEntity("image", {
        id: "robot",
        content: createAssetRef(computeAssetDigest(TINY_PNG_BYTES)),
      });

      expect(
        fileOps.shouldUpdateEntity(existing, rawImage(TINY_PNG_DATA_URL)),
      ).toBe(false);
    });

    it("updates when the file's bytes differ from the stored asset", () => {
      const existing = createTestEntity("image", {
        id: "robot",
        content: createAssetRef(computeAssetDigest(Buffer.from("other"))),
      });

      expect(
        fileOps.shouldUpdateEntity(existing, rawImage(TINY_PNG_DATA_URL)),
      ).toBe(true);
    });
  });
});

describe("an asset-backed type's file read back", () => {
  let testDir: string;
  let fileOps: FileOperations;

  beforeEach(() => {
    testDir = mkdtempSync(join(tmpdir(), "test-asset-read-"));
    const assetStore = createMockAssetStore();
    fileOps = new FileOperations(testDir, {
      serializeEntity: (entity: BaseEntity): string => entity.content,
      hasEntityType: (): boolean => true,
      openAsset: assetStore.openAsset,
      getEntityTypes: (): string[] => [],
      fileExtension: (): ".md" | ".yaml" => ".md",
      deserializeEntity: (): Record<string, never> => ({}),
      unkeptFrontmatterKeys: (): string[] => [],
      unkeptText: (): string[] => [],
      getEntityTypeConfig: (type: string): { binaryStorage?: "asset" } =>
        type === "piece" ? { binaryStorage: "asset" } : {},
    });
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it("holds the bytes export wrote, as a data URL", async () => {
    // Export streams an asset-backed entity's bytes into its file.
    mkdirSync(join(testDir, "piece"), { recursive: true });
    writeFileSync(join(testDir, "piece/drawn.md"), TINY_PNG_BYTES);

    const read = await fileOps.readEntity("piece/drawn.md");

    expect(read.content).toBe(TINY_PNG_DATA_URL);
  });

  it("reads an SVG export wrote back as an SVG", async () => {
    const svg =
      '<svg viewBox="0 0 4 4" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h4v4H0Z"/></svg>';
    mkdirSync(join(testDir, "piece"), { recursive: true });
    writeFileSync(join(testDir, "piece/drawn--flat.md"), svg);

    const read = await fileOps.readEntity("piece/drawn--flat.md");

    expect(read.content).toBe(
      `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    );
  });

  it("keeps a file that already holds a data URL as written", async () => {
    mkdirSync(join(testDir, "piece"), { recursive: true });
    writeFileSync(join(testDir, "piece/drawn.md"), `${TINY_PNG_DATA_URL}\n`);

    const read = await fileOps.readEntity("piece/drawn.md");

    expect(read.content).toBe(`${TINY_PNG_DATA_URL}\n`);
  });
});
