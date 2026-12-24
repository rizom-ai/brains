import {
  COMMENT_CONTEXT_LENGTH,
  COMMENT_PASSAGE_LENGTH,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";

type CommentFieldsSchema = z.ZodObject<{
  targetType: z.ZodString;
  targetId: z.ZodString;
  quote: z.ZodString;
  before: z.ZodString;
  after: z.ZodString;
  author: z.ZodString;
  resolved: z.ZodBoolean;
  resolvedBy: z.ZodOptional<z.ZodString>;
  resolvedName: z.ZodOptional<z.ZodString>;
  resolvedAt: z.ZodOptional<z.ZodISODateTime>;
}>;

/**
 * What a thread says about itself: the entry it is about, the passage, who
 * opened it and whether it is resolved. The same fields are its frontmatter
 * and its metadata, and metadata is read back onto the entity: none may
 * share a name with an entity's own fields (`entityType`, `id`, `created`).
 */
export const commentFieldsSchema: CommentFieldsSchema = z.object({
  /** The entry the thread is about. */
  targetType: z.string().min(1),
  targetId: z.string().min(1),
  /** The words of the passage, and what stood directly around them. */
  quote: z.string().min(1).max(COMMENT_PASSAGE_LENGTH),
  before: z.string().max(COMMENT_CONTEXT_LENGTH),
  after: z.string().max(COMMENT_CONTEXT_LENGTH),
  /** The user id of whoever opened the thread. */
  author: z.string().min(1),
  resolved: z.boolean(),
  /** Who resolved it and when, while it is resolved. */
  resolvedBy: z.string().min(1).optional(),
  resolvedName: z.string().min(1).optional(),
  resolvedAt: z.iso.datetime().optional(),
});

export type CommentFields = z.output<typeof commentFieldsSchema>;
