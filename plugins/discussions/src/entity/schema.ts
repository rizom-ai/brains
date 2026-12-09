import { discussionSourceIdSchema } from "@brains/contracts";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";

export const DISCUSSION_ENTITY_TYPE = "discussion";

type DiscussionMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  source: z.ZodString;
  sourceName: z.ZodString;
  externalId: z.ZodString;
  url: z.ZodString;
  matchedUrl: z.ZodString;
  author: z.ZodOptional<z.ZodString>;
  createdAt: z.ZodISODateTime;
  points: z.ZodOptional<z.ZodNumber>;
  commentCount: z.ZodNumber;
  latestCommentAt: z.ZodOptional<z.ZodISODateTime>;
  seenCommentCount: z.ZodOptional<z.ZodNumber>;
  dismissed: z.ZodBoolean;
}>;

/**
 * A thread elsewhere that links to one of the brain's domains, as its
 * source last saw it, and what the Anchor has seen of it: the comment
 * count when they last marked it done (none until they do), and whether
 * they dismissed it. The comments themselves are not kept.
 */
export const discussionMetadataSchema: DiscussionMetadataSchema = z.object({
  title: z.string().trim().min(1).max(300),
  source: discussionSourceIdSchema,
  sourceName: z.string().trim().min(1).max(60),
  externalId: z.string().trim().min(1).max(200),
  url: z.string().min(1),
  matchedUrl: z.string().min(1),
  author: z.string().optional(),
  createdAt: z.iso.datetime(),
  points: z.number().int().optional(),
  commentCount: z.number().int().nonnegative(),
  latestCommentAt: z.iso.datetime().optional(),
  seenCommentCount: z.number().int().nonnegative().optional(),
  dismissed: z.boolean(),
});

export type DiscussionMetadata = z.output<typeof discussionMetadataSchema>;

export const discussionSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"discussion">;
    metadata: DiscussionMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal(DISCUSSION_ENTITY_TYPE),
  metadata: discussionMetadataSchema,
});

export type DiscussionEntity = z.output<typeof discussionSchema>;

/** A thread's entity id: its source and its id there, as one slug. */
export function discussionIdOf(source: string, externalId: string): string {
  const slug = externalId.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `${source}-${slug.replace(/^-+|-+$/g, "")}`;
}

/**
 * Open while the Anchor has not dismissed it and has not seen it, or more
 * comments arrived since they last marked it done.
 */
export function isOpen(metadata: DiscussionMetadata): boolean {
  if (metadata.dismissed) return false;
  return (
    metadata.seenCommentCount === undefined ||
    metadata.commentCount > metadata.seenCommentCount
  );
}
