import { createTestEntity } from "@brains/entity-service/test";
import { createMockServicePluginContext } from "@brains/plugins/test";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  mock,
  spyOn,
} from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { CoverImageConversionJobHandler } from "../../src/handlers/image-conversion-handler";
import { refuseLinks } from "../../src/lib/content-links";
import type { CoverImageConversionJobData } from "../../src/types";
import { createSilentLogger } from "@brains/test-utils";
import type { ServicePluginContext } from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import {
  CallbackProgressReporter,
  type ProgressReporter,
} from "@brains/utils/progress";
import {
  TINY_PNG_BYTES,
  TINY_PNG_DATA_URL as VALID_PNG_DATA_URL,
} from "../fixtures";
import { queuedJob } from "../queued-job";
import { computeAssetDigest, createAssetRef } from "@brains/plugins";

const PNG_ASSET_REF = createAssetRef(computeAssetDigest(TINY_PNG_BYTES));

describe("CoverImageConversionJobHandler", () => {
  let handler: CoverImageConversionJobHandler;
  let context: ServicePluginContext;
  let logger: Logger;
  let progressReporter: ProgressReporter;
  let progressCalls: Array<{ progress: number; message?: string }>;
  let mockFetcher: ReturnType<typeof mock>;
  let dir: string;
  let postPath: string;

  /** The post on disk the handler reads and rewrites. */
  const givenPost = (markdown: string): void => {
    writeFileSync(postPath, markdown);
  };
  const savedPost = (): string => readFileSync(postPath, "utf-8");

  const createProgressReporter = (): ProgressReporter => {
    progressCalls = [];
    const reporter = CallbackProgressReporter.from(async (notification) => {
      const entry: { progress: number; message?: string } = {
        progress: notification.progress,
      };
      if (notification.message !== undefined) {
        entry.message = notification.message;
      }
      progressCalls.push(entry);
    });
    if (!reporter) {
      throw new Error("Failed to create progress reporter");
    }
    return reporter;
  };

  beforeEach(() => {
    logger = createSilentLogger();
    context = createMockServicePluginContext({
      returns: {
        entityService: {
          getEntity: createTestEntity("post", { id: "test-post" }),
          listEntities: [],
          createEntity: {
            entityId: "test-post-cover",
            jobId: "mock-job-id",
            skipped: false,
          },
        },
      },
    });

    mockFetcher = mock(() => Promise.resolve(VALID_PNG_DATA_URL));

    handler = new CoverImageConversionJobHandler(
      context,
      logger,
      { refuseLinks: (path): Promise<void> => refuseLinks(dir, path) },
      mockFetcher,
    );
    progressReporter = createProgressReporter();

    dir = mkdtempSync(join(tmpdir(), "cover-image-conversion-"));
    postPath = join(dir, "post.md");
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  describe("validateAndParse", () => {
    it("should validate correct job data", () => {
      const validData = {
        filePath: "/path/to/post.md",
        sourceUrl: "https://example.com/image.jpg",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        validData,
      );

      expect(result).not.toBeNull();
      expect(result?.filePath).toBe("/path/to/post.md");
      expect(result?.sourceUrl).toBe("https://example.com/image.jpg");
      expect(result?.postTitle).toBe("Test Post");
      expect(result?.postSlug).toBe("test-post");
    });

    it("should validate job data with optional customAlt", () => {
      const validData = {
        filePath: "/path/to/post.md",
        sourceUrl: "https://example.com/image.jpg",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
        customAlt: "Custom alt text for the image",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        validData,
      );

      expect(result).not.toBeNull();
      expect(result?.customAlt).toBe("Custom alt text for the image");
    });

    it("should reject missing filePath", () => {
      const invalidData = {
        sourceUrl: "https://example.com/image.jpg",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        invalidData,
      );

      expect(result).toBeNull();
    });

    it("should reject missing sourceUrl", () => {
      const invalidData = {
        filePath: "/path/to/post.md",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        invalidData,
      );

      expect(result).toBeNull();
    });

    it("should reject invalid sourceUrl (not a URL)", () => {
      const invalidData = {
        filePath: "/path/to/post.md",
        sourceUrl: "not-a-url",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        invalidData,
      );

      expect(result).toBeNull();
    });

    it("should reject missing postTitle", () => {
      const invalidData = {
        filePath: "/path/to/post.md",
        sourceUrl: "https://example.com/image.jpg",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        invalidData,
      );

      expect(result).toBeNull();
    });

    it.each(["entityType", "entityId"])("should reject missing %s", (field) => {
      const { [field]: _missing, ...invalidData }: Record<string, string> = {
        filePath: "/path/to/post.md",
        sourceUrl: "https://example.com/image.jpg",
        postTitle: "Test Post",
        postSlug: "test-post",
        entityType: "post",
        entityId: "test-post",
      };

      expect(
        queuedJob("cover-image-convert", handler).validateAndParse(invalidData),
      ).toBeNull();
    });

    it("should reject missing postSlug", () => {
      const invalidData = {
        filePath: "/path/to/post.md",
        sourceUrl: "https://example.com/image.jpg",
        postTitle: "Test Post",
        entityType: "post",
        entityId: "test-post",
      };

      const result = queuedJob("cover-image-convert", handler).validateAndParse(
        invalidData,
      );

      expect(result).toBeNull();
    });
  });

  describe("process", () => {
    const createValidJobData = (
      overrides: Partial<CoverImageConversionJobData> = {},
    ): CoverImageConversionJobData => ({
      filePath: postPath,
      sourceUrl: "https://example.com/image.jpg",
      postTitle: "Test Post",
      postSlug: "test-post",
      entityType: "post",
      entityId: "test-post",
      ...overrides,
    });

    const markdownWithCoverImageUrl = `---
title: Test Post
slug: test-post
coverImageUrl: https://example.com/image.jpg
---
Some content here.
`;

    const markdownAlreadyConverted = `---
title: Test Post
slug: test-post
coverImageId: test-post-cover
---
Some content here.
`;

    it("should convert coverImageUrl to coverImageId", async () => {
      givenPost(markdownWithCoverImageUrl);

      const jobData = createValidJobData();
      const result = await handler.process(
        jobData,
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.imageId).toBe("test-post-cover");

      // The post on disk now carries the image reference
      const writtenContent = savedPost();
      expect(writtenContent).toContain("coverImageId: test-post-cover");
      expect(writtenContent).not.toContain("coverImageUrl:");
    });

    it("keeps what was saved to the file while its cover was fetched", async () => {
      givenPost(markdownWithCoverImageUrl);
      mockFetcher.mockImplementation(async () => {
        givenPost(
          markdownWithCoverImageUrl
            .replace("title: Test Post", "title: Retitled Post")
            .replace(
              "Some content here.",
              "Some content here.\n\nA paragraph typed while the cover was on its way.",
            ),
        );
        return VALID_PNG_DATA_URL;
      });

      const result = await handler.process(
        createValidJobData(),
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.imageId).toBe("test-post-cover");
      const writtenContent = savedPost();
      expect(writtenContent).toContain("title: Retitled Post");
      expect(writtenContent).toContain(
        "A paragraph typed while the cover was on its way.",
      );
      expect(writtenContent).toContain("coverImageId: test-post-cover");
      expect(writtenContent).not.toContain("coverImageUrl:");
    });

    it.each([
      ["taken out of it", "title: Test Post\nslug: test-post\n"],
      [
        "changed to another",
        "title: Test Post\nslug: test-post\ncoverImageUrl: https://example.com/another.jpg\n",
      ],
    ])(
      "leaves a file alone once the cover URL was %s",
      async (_change, frontmatter) => {
        givenPost(markdownWithCoverImageUrl);
        const editedWhileFetching = `---\n${frontmatter}---\nSome content here.\n`;
        mockFetcher.mockImplementation(async () => {
          givenPost(editedWhileFetching);
          return VALID_PNG_DATA_URL;
        });

        const result = await handler.process(
          createValidJobData(),
          "job-123",
          progressReporter,
        );

        expect(result.success).toBe(true);
        expect(result.skipped).toBe(true);
        expect(savedPost()).toBe(editedWhileFetching);
      },
    );

    it("writes to no file whose folder became a link while its cover was fetched", async () => {
      const folder = join(dir, "content/post");
      const filePath = join(folder, "post.md");
      mkdirSync(folder, { recursive: true });
      writeFileSync(filePath, markdownWithCoverImageUrl);
      mockFetcher.mockImplementation(async () => {
        renameSync(folder, join(dir, "server"));
        symlinkSync(join(dir, "server"), folder);
        return VALID_PNG_DATA_URL;
      });

      const result = await handler.process(
        createValidJobData({ filePath }),
        "job-123",
        progressReporter,
      );

      expect(result.error).toContain("content/post is a symbolic link");
      expect(readFileSync(join(dir, "server/post.md"), "utf-8")).toBe(
        markdownWithCoverImageUrl,
      );
    });

    it("should use customAlt when provided", async () => {
      givenPost(markdownWithCoverImageUrl);

      const jobData = createValidJobData({ customAlt: "My custom alt text" });
      await handler.process(jobData, "job-123", progressReporter);

      // Verify createEntity was called with custom alt
      expect(context.entityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.objectContaining({ ref: PNG_ASSET_REF }),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            alt: "My custom alt text",
          }),
        }),
      });
    });

    it("should use title-based alt when customAlt not provided", async () => {
      givenPost(markdownWithCoverImageUrl);

      const jobData = createValidJobData();
      await handler.process(jobData, "job-123", progressReporter);

      // Verify createEntity was called with title-based alt
      expect(context.entityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.objectContaining({ ref: PNG_ASSET_REF }),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            alt: "Cover image for Test Post",
          }),
        }),
      });
    });

    it("converts a new cover URL once the post's earlier cover took its ID", async () => {
      // As the entity service does: a taken ID refuses the create unless the
      // caller asks for one of its own, which takes the next free suffix.
      const taken = new Set(["test-post-cover"]);
      const freeId = (base: string, suffix = 1): string => {
        const id = suffix === 1 ? base : `${base}-${suffix}`;
        return taken.has(id) ? freeId(base, suffix + 1) : id;
      };
      spyOn(context.entityService, "createEntity").mockImplementation(
        async (request) => {
          const base = request.entity.id ?? "";
          if (!request.options?.deduplicateId && taken.has(base)) {
            throw new Error("UNIQUE constraint failed: entities.id");
          }
          const entityId = request.options?.deduplicateId ? freeId(base) : base;
          taken.add(entityId);
          return { entityId, jobId: "job-1", skipped: false };
        },
      );
      // The post's cover was converted before; its URL has changed since.
      givenPost(`---
title: Test Post
slug: test-post
coverImageUrl: https://example.com/new-cover.jpg
---
Some content here.
`);

      const result = await handler.process(
        createValidJobData({ sourceUrl: "https://example.com/new-cover.jpg" }),
        "job-123",
        progressReporter,
      );

      expect(result).toEqual({ success: true, imageId: "test-post-cover-2" });
      expect(savedPost()).toContain("coverImageId: test-post-cover-2");
    });

    it("should skip if file already has coverImageId", async () => {
      givenPost(markdownAlreadyConverted);

      const jobData = createValidJobData();
      const result = await handler.process(
        jobData,
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(mockFetcher).not.toHaveBeenCalled();
      expect(savedPost()).toBe(markdownAlreadyConverted);
    });

    it("should reuse existing image entity with same sourceUrl", async () => {
      givenPost(markdownWithCoverImageUrl);

      // Mock listEntities to return existing image
      spyOn(context.entityService, "listEntities").mockResolvedValue([
        createTestEntity("image", { id: "existing-image-id" }),
      ]);

      const jobData = createValidJobData();
      const result = await handler.process(
        jobData,
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.imageId).toBe("existing-image-id");
      expect(mockFetcher).not.toHaveBeenCalled();
      expect(context.entityService.createEntity).not.toHaveBeenCalled();
    });

    it("should handle fetch failure gracefully", async () => {
      givenPost(markdownWithCoverImageUrl);
      mockFetcher.mockRejectedValue(new Error("Network error"));

      const jobData = createValidJobData();
      const result = await handler.process(
        jobData,
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("Network error");
      expect(savedPost()).toBe(markdownWithCoverImageUrl);
    });

    it("should handle file read failure gracefully", async () => {
      const jobData = createValidJobData({
        filePath: join(dir, "missing.md"),
      });
      const result = await handler.process(
        jobData,
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("no such file or directory");
    });

    it("should report progress during conversion", async () => {
      givenPost(markdownWithCoverImageUrl);

      const jobData = createValidJobData();
      await handler.process(jobData, "job-123", progressReporter);

      expect(progressCalls.length).toBeGreaterThan(0);
    });

    it("should create image entity with correct metadata", async () => {
      givenPost(markdownWithCoverImageUrl);

      const jobData = createValidJobData();
      await handler.process(jobData, "job-123", progressReporter);

      expect(context.entityService.createEntity).toHaveBeenCalledWith({
        stagedAsset: expect.objectContaining({ ref: PNG_ASSET_REF }),
        options: { deduplicateId: true },
        entity: expect.objectContaining({
          id: "test-post-cover",
          entityType: "image",
          content: PNG_ASSET_REF,
          metadata: expect.objectContaining({
            mediaType: "image/png",
            title: "Cover image for Test Post",
            alt: "Cover image for Test Post",
            format: "png",
            width: 1,
            height: 1,
            sourceUrl: "https://example.com/image.jpg",
          }),
        }),
      });
    });

    it("should remove coverImageAlt from frontmatter after conversion", async () => {
      const markdownWithAlt = `---
title: Test Post
slug: test-post
coverImageUrl: https://example.com/image.jpg
coverImageAlt: Custom alt
---
Some content here.
`;
      givenPost(markdownWithAlt);

      const jobData = createValidJobData({ customAlt: "Custom alt" });
      await handler.process(jobData, "job-123", progressReporter);

      expect(savedPost()).not.toContain("coverImageAlt:");
    });
  });
});
