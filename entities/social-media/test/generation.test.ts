import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { socialMediaPlugin } from "./social-media-plugin";

/** A job the package queued for itself, as the runtime queues it. */
function asPackage(input: unknown): unknown {
  return {
    authority: {
      actor: { kind: "service", serviceId: "social-media" },
      permissionCeiling: "public",
    },
    input,
    byPackage: true,
  };
}

// The post is asked for a title and its text, never for frontmatter:
// whatever the text opens with is the post's text.
describe("a written social post that opens with ---", () => {
  it.each(BODY_OPENING_BLOCK_CASES)(
    "keeps text that opens with %s as the post's text",
    async (_name, body) => {
      const harness = createPluginHarness({
        logger: createSilentLogger("social-media-generation"),
      });
      await harness.installPlugin(socialMediaPlugin());
      harness.getMockShell().generateContent = async (): Promise<unknown> => ({
        title: "Launch Day",
        content: body,
      });
      const handler = harness
        .getMockShell()
        .getJobQueueService()
        .getHandler("social-post:generation");
      if (!handler) throw new Error("No social post generation");

      const result = await handler.process(
        handler.validateAndParse(asPackage({ prompt: "Share the launch" })),
        "job-social",
        createMockProgressReporter(),
        new AbortController().signal,
      );

      expect(result).toMatchObject({
        success: true,
        entityId: "linkedin-launch-day",
      });
      const post = await harness.getEntityService().getEntity({
        entityType: "social-post",
        id: "linkedin-launch-day",
        visibilityScope: "restricted",
      });
      expect(post?.content.trim()).toBe(body.trim());
      expect(post?.metadata).toMatchObject({
        title: "Launch Day",
        platform: "linkedin",
        status: "draft",
      });
      expect(post?.metadata).not.toHaveProperty("key");
    },
  );
});
