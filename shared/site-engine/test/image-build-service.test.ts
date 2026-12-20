import { createMockEntityService } from "@brains/entity-service/test";
import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { markdownToHtml } from "@rizom/brain-ui/internal";
import { promises as fs, mkdtempSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { ImageBuildService } from "../src/image-build-service";
import { createTestPng } from "./helpers/test-png";
import { createSilentLogger } from "@brains/test-utils";

/** Create a real PNG as a base64 data URL */
async function createTestDataUrl(
  width: number,
  height: number,
): Promise<string> {
  const buffer = await createTestPng(width, height);
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

describe("ImageBuildService", () => {
  const logger = createSilentLogger();
  let outputDir: string;
  let imagesDir: string;

  beforeEach(async () => {
    outputDir = mkdtempSync(join(tmpdir(), "image-build-service-test-"));
    imagesDir = join(outputDir, "images");
    await fs.mkdir(imagesDir, { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.rm(outputDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  test("should resolve image entity to optimized WebP", async () => {
    const dataUrl = await createTestDataUrl(2000, 1000);

    const mockEntityService = createMockEntityService({
      returns: {
        getEntity: {
          id: "cover-photo",
          entityType: "image",
          content: dataUrl,
          visibility: "public",
          metadata: { format: "png", width: 2000, height: 1000 },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "abc123",
        },
      },
    });

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(["cover-photo"], new AbortController().signal);

    const resolved = service.get("cover-photo");
    expect(resolved).toBeDefined();
    if (!resolved) return;

    expect(resolved.src).toContain(".webp");
    // The file as stored, for readers that take only JPEG or PNG.
    expect(resolved.original).toBe("/images/cover-photo.png");
    expect(resolved.srcset).toBeDefined();
    expect(resolved.srcset).toContain("480w");
    expect(resolved.srcset).toContain("960w");
    expect(resolved.width).toBe(960);
    expect(resolved.height).toBe(480);
  });

  test("resolves an asset-backed image from its stored bytes", async () => {
    const png = await createTestPng(2000, 1000);
    const reads: unknown[] = [];
    let ref = "";
    const mockEntityService = createMockEntityService({
      getEntityImpl: async (request) => {
        reads.push(request);
        return {
          id: "cover-photo",
          entityType: "image",
          content: ref,
          visibility: "public" as const,
          metadata: {
            format: "png",
            mediaType: "image/png",
            width: 2000,
            height: 1000,
          },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "abc123",
        };
      },
    });
    ref = (await mockEntityService.stageAsset(png)).ref;

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(["cover-photo"], new AbortController().signal);

    expect(service.get("cover-photo")?.src).toContain(".webp");
    // Read at the build's own scope: the default, public, never widened.
    expect(reads[0]).not.toHaveProperty("visibilityScope");
    expect(
      (await fs.readFile(join(imagesDir, "cover-photo.png"))).equals(png),
    ).toBe(true);
  });

  test("rejects an already cancelled image batch before entity reads", async () => {
    const mockEntityService = createMockEntityService();
    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    const controller = new AbortController();
    controller.abort(new Error("cancel image preparation"));

    await expect(
      service.resolveAll(["cover-photo"], controller.signal),
    ).rejects.toThrow("cancel image preparation");
  });

  test("should return original URL for small images that cannot be optimized", async () => {
    const dataUrl = await createTestDataUrl(100, 100);

    const mockEntityService = createMockEntityService({
      returns: {
        getEntity: {
          id: "tiny-icon",
          entityType: "image",
          content: dataUrl,
          visibility: "public",
          metadata: { format: "png", width: 100, height: 100 },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "tiny",
        },
      },
    });

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(["tiny-icon"], new AbortController().signal);

    const resolved = service.get("tiny-icon");
    expect(resolved).toBeDefined();
    if (!resolved) return;

    expect(resolved.src).toBe("/images/tiny-icon.png");
    expect(resolved.srcset).toBeUndefined();
  });

  test("resolves an image a page names as it is prepared, once however often asked, naming its largest", async () => {
    const dataUrl = await createTestDataUrl(1200, 600);
    let reads = 0;
    const mockEntityService = createMockEntityService({
      getEntityImpl: async () => {
        reads++;
        return {
          id: "sky",
          entityType: "image",
          content: dataUrl,
          visibility: "public",
          metadata: { format: "png" },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "sky",
        };
      },
    });
    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    const signal = new AbortController().signal;

    const [first, second] = await Promise.all([
      service.resolve("sky", signal),
      service.resolve("sky", signal),
    ]);

    expect(reads).toBe(1);
    expect(second).toEqual(first);
    expect(first?.largest).toMatch(/^\/images\/[0-9a-f]{16}-1200w\.webp$/);
    expect(service.get("sky")).toEqual(first);
    expect(await service.resolve("sky", signal)).toEqual(first);
    expect(reads).toBe(1);
  });

  test("keeps both scanned and on-demand originals inside the build's image directory", async () => {
    const content = await createTestDataUrl(10, 10);
    const reader = createMockEntityService({
      getEntityImpl: async ({ id }) => ({
        id,
        entityType: "image",
        content,
        visibility: "public",
        metadata: { format: "png" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "test",
      }),
    });
    const service = new ImageBuildService(reader, logger, imagesDir);
    const signal = new AbortController().signal;
    await service.resolveAll(["../outside"], signal);
    await service.resolve("../other", signal);
    expect(await fs.readdir(outputDir)).toEqual(["images"]);
    expect(service.getMap()).toEqual({});
  });

  test("should return undefined for missing image entities", async () => {
    const mockEntityService = createMockEntityService({
      returns: { getEntity: null },
    });

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(["missing-id"], new AbortController().signal);

    expect(service.get("missing-id")).toBeUndefined();
  });

  test("should deduplicate image IDs", async () => {
    const dataUrl = await createTestDataUrl(1000, 500);

    const mockEntityService = createMockEntityService({
      returns: {
        getEntity: {
          id: "shared",
          entityType: "image",
          content: dataUrl,
          visibility: "public",
          metadata: { format: "png" },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "hash",
        },
      },
    });

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(
      ["shared", "shared", "shared"],
      new AbortController().signal,
    );

    // Only one entry in the map — deduplication worked
    expect(Object.keys(service.getMap())).toHaveLength(1);
  });

  test("should provide full image map via getMap()", async () => {
    const dataUrl = await createTestDataUrl(1000, 500);

    const mockEntityService = createMockEntityService({
      returns: {
        getEntity: {
          id: "test",
          entityType: "image",
          content: dataUrl,
          visibility: "public",
          metadata: { format: "png", width: 1000, height: 500 },
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          contentHash: "hash",
        },
      },
    });

    const service = new ImageBuildService(mockEntityService, logger, imagesDir);
    await service.resolveAll(["test"], new AbortController().signal);

    const map = service.getMap();
    expect(Object.keys(map)).toHaveLength(1);
    expect(map["test"]).toBeDefined();
  });

  describe("createImageRenderer", () => {
    test("should resolve entity://image refs in markdownToHtml", async () => {
      const dataUrl = await createTestDataUrl(2000, 1000);

      const mockEntityService = createMockEntityService({
        returns: {
          getEntity: {
            id: "photo",
            entityType: "image",
            content: dataUrl,
            visibility: "public",
            metadata: { format: "png", width: 2000, height: 1000 },
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            contentHash: "abc",
          },
        },
      });

      const service = new ImageBuildService(
        mockEntityService,
        logger,
        imagesDir,
      );
      await service.resolveAll(["photo"], new AbortController().signal);

      const renderer = service.createImageRenderer();
      const html = markdownToHtml("![Alt](entity://image/photo)", {
        imageRenderer: renderer,
      });

      expect(html).toContain(".webp");
      expect(html).toContain("srcset=");
      expect(html).toContain('alt="Alt"');
      expect(html).toContain('loading="lazy"');
      expect(html).toContain('decoding="async"');
    });

    test("should fall back to default rendering for non-entity images", async () => {
      const mockEntityService = createMockEntityService();
      const service = new ImageBuildService(
        mockEntityService,
        logger,
        imagesDir,
      );

      const renderer = service.createImageRenderer();
      const html = markdownToHtml("![Photo](https://example.com/img.png)", {
        imageRenderer: renderer,
      });

      expect(html).toContain('src="https://example.com/img.png"');
      expect(html).not.toContain("srcset");
    });

    test("should fall back for unresolved entity://image refs", async () => {
      const mockEntityService = createMockEntityService();
      const service = new ImageBuildService(
        mockEntityService,
        logger,
        imagesDir,
      );

      const renderer = service.createImageRenderer();
      const html = markdownToHtml("![Missing](entity://image/unknown)", {
        imageRenderer: renderer,
      });

      // Returns undefined → marked uses its default rendering
      expect(html).toContain("entity://image/unknown");
    });
  });
});
