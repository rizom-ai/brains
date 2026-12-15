import { z } from "@brains/utils/zod";
import { createTemplate } from "@brains/sdk/internal/presentation";
import { BLUESKY_MAX_LENGTH } from "../lib/bluesky-client";

/**
 * Schema for an AI-written Bluesky post
 */
export const blueskyPostSchema: z.ZodObject<{
  title: z.ZodString;
  content: z.ZodString;
}> = z.object({
  title: z
    .string()
    .max(80)
    .describe(
      "A short descriptive title (3-6 words) summarizing the post topic. Used for file naming, not shown on Bluesky.",
    ),
  content: z
    .string()
    .max(BLUESKY_MAX_LENGTH)
    .describe(
      `The Bluesky post, as it will be posted: at most ${BLUESKY_MAX_LENGTH} characters, links included.`,
    ),
});

export type BlueskyPost = z.output<typeof blueskyPostSchema>;

/** The template the AI writes Bluesky posts with, from a prompt or a source. */
export const blueskyTemplate: ReturnType<typeof createTemplate<BlueskyPost>> =
  createTemplate<BlueskyPost>({
    name: "social-media:bluesky",
    description: "Template for AI to generate Bluesky posts",
    schema: blueskyPostSchema,
    dataSourceId: "shell:ai-content",
    requiredPermission: "public",
    useKnowledgeContext: true,
    basePrompt: `Your task is to generate a Bluesky post based on the provided context.

When source content (blog post, deck, etc.) is explicitly provided as the generation source:
- Share its central idea in a sentence or two, so readers have a reason to open it
- Include the source URL when one is available and directly relevant

URL inclusion:
- Include at most one URL, and only when the user asks to share existing content or a specific source with a URL is provided.
- For general prompt-only posts, use the prompt as the source of truth and add no URL.

Bluesky constraints:
1. LENGTH: at most ${BLUESKY_MAX_LENGTH} characters in total, the URL included. Shorter is better.
2. NO HASHTAGS unless the prompt asks for them.
3. Plain sentences: no headings, no lists, no bold.
4. RELEVANCE: every sentence addresses the prompt topic.

Follow the supplied style guide for voice, tone, wording and form, including openings, closings, positioning and avoided terms.`,
  });
