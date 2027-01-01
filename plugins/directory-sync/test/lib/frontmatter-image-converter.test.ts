import {
  createMockEntityService,
  createTestEntity,
} from "@brains/entity-service/test";
import { describe, test, expect, mock, beforeEach } from "bun:test";
import { FrontmatterImageConverter } from "../../src/lib/frontmatter-image-converter";
import { createSilentLogger } from "@brains/test-utils";
import { TINY_PNG_DATA_URL as VALID_PNG_DATA_URL } from "../fixtures";

/** The entry whose text is converted. */
const POST = { entityType: "post", entityId: "test-post" };

describe("FrontmatterImageConverter", () => {
  let converter: FrontmatterImageConverter;
  let mockEntityService: ReturnType<typeof createMockEntityService>;
  let mockFetcher: ReturnType<typeof mock>;
  const logger = createSilentLogger();

  beforeEach(() => {
    mockFetcher = mock(() => Promise.resolve(VALID_PNG_DATA_URL));

    mockEntityService = createMockEntityService({
      returns: {
        getEntity: createTestEntity("post", { id: "test-post" }),
        createEntity: {
          entityId: "generated-image-id",
          jobId: "job-1",
          skipped: false,
        },
      },
    });

    converter = new FrontmatterImageConverter(
      mockEntityService,
      logger,
      mockFetcher,
    );
  });

  describe("convert", () => {
    test("should convert coverImage URL to coverImageId", async () => {
      const content = `---
title: Test Post
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(true);
      expect(result.content).toContain("coverImageId:");
      expect(result.content).not.toContain("coverImageUrl:");
      expect(mockFetcher).toHaveBeenCalledWith("https://example.com/image.png");
    });

    test.each([
      ["text between two rules", "---\nSome intro\n---\n\n# Title\n\nRest."],
      ["fields between two rules", "---\nstatus: draft\n---\nRest."],
      ["a lone opening rule", "---\nSome intro\n\n# Title: one\n\nRest."],
      ["only a rule", "---"],
    ])("keeps a body that opens with a rule whole: %s", async (_, body) => {
      const result = await converter.convert(
        `---\ntitle: Test Post\ncoverImageUrl: https://example.com/image.png\n---\n${body}\n`,
        POST,
      );

      expect(result.converted).toBe(true);
      expect(result.content).toBe(
        `---\ntitle: Test Post\ncoverImageId: generated-image-id\n---\n${body}\n`,
      );
    });

    test("should skip if coverImageId already exists", async () => {
      const content = `---
title: Test Post
coverImageId: existing-image-id
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(false);
      expect(result.content).toBe(content);
      expect(mockFetcher).not.toHaveBeenCalled();
    });

    test("should skip if coverImage is not an HTTP URL", async () => {
      const content = `---
title: Test Post
coverImageUrl: local-image.png
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(false);
      expect(result.content).toBe(content);
      expect(mockFetcher).not.toHaveBeenCalled();
    });

    test("should skip if no coverImage field", async () => {
      const content = `---
title: Test Post
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(false);
      expect(result.content).toBe(content);
    });

    test("should reuse existing image entity with same sourceUrl", async () => {
      // Create everything fresh for this test
      const localFetcher = mock(() => Promise.resolve(VALID_PNG_DATA_URL));
      const localLogger = createSilentLogger();

      const existingImage = createTestEntity("image", {
        id: "existing-image-id",
        metadata: { sourceUrl: "https://example.com/image.png" },
      });
      const entityServiceWithExisting = createMockEntityService({
        returns: {
          getEntity: createTestEntity("post", { id: "test-post" }),
          createEntity: { entityId: "new-id", jobId: "job-1", skipped: false },
          listEntities: [existingImage],
        },
      });

      const converterWithExisting = new FrontmatterImageConverter(
        entityServiceWithExisting,
        localLogger,
        localFetcher,
      );

      const content = `---
title: Test Post
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = await converterWithExisting.convert(content, POST);

      expect(result.converted).toBe(true);
      expect(result.imageId).toBe("existing-image-id");
      expect(localFetcher).not.toHaveBeenCalled();
      expect(entityServiceWithExisting.createEntity).not.toHaveBeenCalled();
    });

    test("should handle fetch failure gracefully", async () => {
      mockFetcher.mockRejectedValueOnce(new Error("Network error"));

      const content = `---
title: Test Post
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(false);
      expect(result.content).toBe(content);
    });

    test("should preserve other frontmatter fields", async () => {
      const content = `---
title: Test Post
author: John Doe
coverImageUrl: https://example.com/image.png
tags:
  - test
  - demo
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(true);
      expect(result.content).toContain("title: Test Post");
      expect(result.content).toContain("author: John Doe");
      expect(result.content).toContain("tags:");
    });

    test("should generate image ID from post slug", async () => {
      const content = `---
title: My Awesome Post
slug: my-awesome-post
coverImageUrl: https://example.com/path/to/image.png
---

Post content here.`;

      await converter.convert(content, POST);

      expect(mockEntityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.anything(),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          id: "my-awesome-post-cover",
          entityType: "image",
        }),
      });
    });

    test("should use post title for image title and alt", async () => {
      const content = `---
title: My Awesome Post
slug: my-awesome-post
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      await converter.convert(content, POST);

      expect(mockEntityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.anything(),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            title: "Cover image for My Awesome Post",
            alt: "Cover image for My Awesome Post",
            sourceUrl: "https://example.com/image.png",
          }),
        }),
      });
    });

    test("should use coverImageAlt when provided", async () => {
      const content = `---
title: My Awesome Post
slug: my-awesome-post
coverImageUrl: https://example.com/image.png
coverImageAlt: A beautiful sunset over the mountains
---

Post content here.`;

      await converter.convert(content, POST);

      expect(mockEntityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.anything(),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            title: "Cover image for My Awesome Post",
            alt: "A beautiful sunset over the mountains",
          }),
        }),
      });
    });

    test("should remove coverImageAlt from frontmatter after conversion", async () => {
      const content = `---
title: My Awesome Post
slug: my-awesome-post
coverImageUrl: https://example.com/image.png
coverImageAlt: Custom alt text
---

Post content here.`;

      const result = await converter.convert(content, POST);

      expect(result.converted).toBe(true);
      expect(result.content).not.toContain("coverImageAlt:");
      expect(result.content).not.toContain("coverImageUrl:");
      expect(result.content).toContain("coverImageId:");
    });
  });

  describe("detectCoverImageUrl", () => {
    test("should detect coverImageUrl in frontmatter", () => {
      const content = `---
title: Test Post
slug: test-post
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).not.toBeNull();
      expect(result?.sourceUrl).toBe("https://example.com/image.png");
      expect(result?.postTitle).toBe("Test Post");
      expect(result?.postSlug).toBe("test-post");
    });

    test("should return null if no coverImageUrl", () => {
      const content = `---
title: Test Post
slug: test-post
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).toBeNull();
    });

    test("should return null if already has coverImageId", () => {
      const content = `---
title: Test Post
slug: test-post
coverImageId: existing-id
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).toBeNull();
    });

    test("should return null if coverImageUrl is not HTTP", () => {
      const content = `---
title: Test Post
slug: test-post
coverImageUrl: local-image.png
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).toBeNull();
    });

    test("should generate slug from title if not provided", () => {
      const content = `---
title: My Awesome Post Title
coverImageUrl: https://example.com/image.png
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).not.toBeNull();
      expect(result?.postSlug).toBe("my-awesome-post-title");
    });

    test("should include customAlt when coverImageAlt is provided", () => {
      const content = `---
title: Test Post
slug: test-post
coverImageUrl: https://example.com/image.png
coverImageAlt: Custom description
---

Post content here.`;

      const result = converter.detectCoverImageUrl(content);

      expect(result).not.toBeNull();
      expect(result?.customAlt).toBe("Custom description");
    });

    test("should return null for invalid frontmatter", () => {
      const content = "Not valid markdown with frontmatter";

      const result = converter.detectCoverImageUrl(content);

      expect(result).toBeNull();
    });
  });
});
