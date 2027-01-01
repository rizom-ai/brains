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
  chmodSync,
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
import { InlineImageConversionJobHandler } from "../../src/handlers/inline-image-conversion-handler";
import { refuseLinks } from "../../src/lib/content-links";
import { createSilentLogger } from "@brains/test-utils";
import type { ServicePluginContext } from "@brains/plugins";
import type { Logger } from "@brains/utils/logger";
import {
  CallbackProgressReporter,
  type ProgressReporter,
  type ProgressNotification,
} from "@brains/utils/progress";
import { TINY_PNG_DATA_URL as VALID_PNG_DATA_URL } from "../fixtures";

describe("InlineImageConversionJobHandler", () => {
  let handler: InlineImageConversionJobHandler;
  let context: ServicePluginContext;
  let logger: Logger;
  let progressReporter: ProgressReporter;
  let progressCalls: ProgressNotification[];
  let dir: string;
  let postPath: string;

  /** The post on disk the handler reads and rewrites. */
  const givenPost = (markdown: string): void => {
    writeFileSync(postPath, markdown);
  };
  const savedPost = (): string => readFileSync(postPath, "utf-8");
  let mockFetcher: ReturnType<typeof mock>;

  const createProgressReporter = (): ProgressReporter => {
    progressCalls = [];
    const reporter = CallbackProgressReporter.from(
      async (notification: ProgressNotification) => {
        progressCalls.push(notification);
      },
    );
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
            entityId: "test-image-id",
            jobId: "job-1",
            skipped: false,
          },
        },
      },
    });

    mockFetcher = mock(() => Promise.resolve(VALID_PNG_DATA_URL));
    handler = new InlineImageConversionJobHandler(
      context,
      logger,
      { refuseLinks: (path): Promise<void> => refuseLinks(dir, path) },
      mockFetcher,
    );
    progressReporter = createProgressReporter();

    dir = mkdtempSync(join(tmpdir(), "inline-image-conversion-"));
    postPath = join(dir, "post.md");
  });

  afterEach(() => {
    chmodSync(dir, 0o755);
    rmSync(dir, { recursive: true, force: true });
  });

  describe("process", () => {
    it("should skip if no inline images found", async () => {
      const content = `---
title: Test Post
slug: test-post
---

Just plain text without images.`;

      givenPost(content);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(result.convertedCount).toBe(0);
      expect(savedPost()).toBe(content);
    });

    it("should skip already converted entity:// references", async () => {
      const content = `---
title: Test Post
slug: test-post
---

Already converted: ![Alt](entity://image/existing-id)`;

      givenPost(content);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(savedPost()).toBe(content);
    });

    it("should convert inline HTTP image to entity reference", async () => {
      const content = `---
title: Test Post
slug: test-post
---

Here is an image: ![Alt text](https://example.com/image.png)`;

      givenPost(content);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.convertedCount).toBe(1);
      expect(mockFetcher).toHaveBeenCalled();

      // The post on disk now carries an entity:// reference
      const writtenContent = savedPost();
      expect(writtenContent).toContain("entity://image/");
      expect(writtenContent).not.toContain("https://example.com/image.png");
    });

    it("keeps what was saved to the file while its image was fetched", async () => {
      givenPost(`---
title: Test Post
---

Here is an image: ![Alt text](https://example.com/image.png)
`);
      const editedWhileFetching = `---
title: Test Post, retitled
---

Here is an image: ![Alt text](https://example.com/image.png)

A paragraph typed while the image was on its way.
`;
      mockFetcher.mockImplementation(async () => {
        givenPost(editedWhileFetching);
        return VALID_PNG_DATA_URL;
      });

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.convertedCount).toBe(1);
      expect(savedPost()).toBe(
        editedWhileFetching.replace(
          "https://example.com/image.png",
          "entity://image/test-image-id",
        ),
      );
    });

    it("writes to no file whose folder became a link while its image was fetched", async () => {
      const folder = join(dir, "content/post");
      const filePath = join(folder, "post.md");
      const text = "An image: ![Alt text](https://example.com/image.png)\n";
      mkdirSync(folder, { recursive: true });
      writeFileSync(filePath, text);
      mockFetcher.mockImplementation(async () => {
        renameSync(folder, join(dir, "server"));
        symlinkSync(join(dir, "server"), folder);
        return VALID_PNG_DATA_URL;
      });

      const result = await handler.process(
        {
          filePath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.error).toContain("content/post is a symbolic link");
      expect(readFileSync(join(dir, "server/post.md"), "utf-8")).toBe(text);
    });

    it("leaves a file alone once the image was taken out of it", async () => {
      givenPost(`---
title: Test Post
---

Here is an image: ![Alt text](https://example.com/image.png)
`);
      const editedWhileFetching = `---
title: Test Post
---

No image after all.
`;
      mockFetcher.mockImplementation(async () => {
        givenPost(editedWhileFetching);
        return VALID_PNG_DATA_URL;
      });

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(result.convertedCount).toBe(0);
      expect(savedPost()).toBe(editedWhileFetching);
    });

    it("converts an image added after the post's first image took its ID", async () => {
      // As the entity service does: a taken ID refuses the create unless the
      // caller asks for one of its own, which takes the next free suffix.
      const taken = new Set(["test-post-inline-0"]);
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
      givenPost(`---
title: Test Post
---

![First](entity://image/test-post-inline-0)

![Second](https://example.com/second.png)
`);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result).toEqual({ success: true, convertedCount: 1 });
      expect(savedPost()).toContain(
        "![Second](entity://image/test-post-inline-0-2)",
      );
    });

    it("fails when none of the post's images could be converted", async () => {
      mockFetcher.mockRejectedValue(new Error("Network error"));
      const content = `---
title: Test Post
---

![Unreachable](https://example.com/unreachable.png)
`;
      givenPost(content);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("Network error");
      expect(savedPost()).toBe(content);
    });

    it("should handle file read errors gracefully", async () => {
      const result = await handler.process(
        {
          filePath: join(dir, "missing.md"),
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("no such file or directory");
    });

    // A read-only directory refuses the write unless the tests run as root.
    it.skipIf(process.getuid?.() === 0)(
      "should handle file write errors gracefully",
      async () => {
        const content = `---
title: Test Post
slug: test-post
---

![Image](https://example.com/image.png)`;

        givenPost(content);
        chmodSync(dir, 0o555);

        const result = await handler.process(
          {
            filePath: postPath,
            postSlug: "test-post",
            entityType: "post",
            entityId: "test-post",
          },
          "job-123",
          progressReporter,
        );

        expect(result.success).toBe(false);
        expect(result.error).toContain("permission denied");
        expect(savedPost()).toBe(content);
      },
    );

    it("should report progress throughout the process", async () => {
      const content = `---
title: Test Post
slug: test-post
---

Just text.`;

      givenPost(content);

      await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      // Should have progress updates
      expect(progressCalls.length).toBeGreaterThan(0);
      expect(progressCalls[0]?.progress).toBe(10);
      expect(progressCalls[progressCalls.length - 1]?.progress).toBe(100);
    });

    it("should skip images in code blocks", async () => {
      const content = `---
title: Test Post
slug: test-post
---

\`\`\`markdown
![Code image](https://example.com/code.png)
\`\`\`

No real images here.`;

      givenPost(content);

      const result = await handler.process(
        {
          filePath: postPath,
          postSlug: "test-post",
          entityType: "post",
          entityId: "test-post",
        },
        "job-123",
        progressReporter,
      );

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(savedPost()).toBe(content);
    });
  });
});
