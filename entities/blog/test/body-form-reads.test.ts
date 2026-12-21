import { describe, expect, it } from "bun:test";
import type { ContentGenerationConfig } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { postDocument, postWithData } from "../src/lib/post-markdown";
import { blogPlugin } from "./blog-plugin";
import {
  createMockBlogPost,
  defaultBlogFrontmatter,
  defaultBlogMetadata,
} from "./fixtures/blog-entities";

/**
 * A post read in the body form: its content is text, whatever it opens
 * with, and its fields are its metadata. Nothing a body opens with is read
 * as the post's header.
 */

function asPackage(input: unknown): unknown {
  return {
    authority: {
      actor: { kind: "service", serviceId: "blog" },
      permissionCeiling: "public",
    },
    input,
    byPackage: true,
  };
}

describe.each(BODY_OPENING_BLOCK_CASES)(
  "a post body that opens with %s",
  (_name, body) => {
    it("is the text a site shows, under the post's own header", () => {
      const post = createMockBlogPost({ content: body });
      const shown = postWithData(post);
      expect(shown.body).toBe(body);
      expect(shown.content).toBe(postDocument(post));
      expect(shown.frontmatter).toEqual(defaultBlogFrontmatter);
    });

    it("is the source text a post generated from it is written from", async () => {
      const harness = createPluginHarness({
        logger: createSilentLogger("blog-body-form"),
      });
      await harness.installPlugin(blogPlugin());
      const configs: ContentGenerationConfig[] = [];
      harness.getMockShell().generateContent = async (
        config: ContentGenerationConfig,
      ): Promise<unknown> => {
        configs.push(config);
        return config.templateName === "blog:excerpt"
          ? { excerpt: "Generated excerpt" }
          : {
              title: "Generated Title",
              content: "Generated content",
              excerpt: "Generated excerpt",
            };
      };
      // Stored as the store keeps it: the post's header above its body.
      const metadata = { ...defaultBlogMetadata, title: "On slowness" };
      const source = createMockBlogPost({
        id: "on-slowness",
        content: generateMarkdown(metadata, body),
        metadata,
      });
      harness.getMockShell().addEntities([{ ...source, visibility: "public" }]);
      const handler = harness
        .getMockShell()
        .getJobQueueService()
        .getHandler("post:generation");
      if (!handler) throw new Error("No post generation");

      const result = await handler.process(
        handler.validateAndParse(
          asPackage({
            prompt: "Turn this post into a new one",
            sourceEntityType: "post",
            sourceEntityIds: ["on-slowness"],
          }),
        ),
        "job-123",
        createMockProgressReporter(),
        new AbortController().signal,
      );

      expect(result).toMatchObject({ success: true });
      expect(configs[0]?.prompt).toBe(
        `Turn this post into a new one\n\nWrite the post from this source material:\n\n## On slowness\n\n${body}`,
      );
    });
  },
);
