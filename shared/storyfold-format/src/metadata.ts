import { z } from "@brains/utils/zod";

/**
 * The stages the format itself ships: lamp-lit paper, a dark room, or the
 * site's own colours. A site's theme may define more (see `STAGE_NAME`).
 */
export const STORYFOLD_STAGES = ["paper", "night", "site"] as const;

/**
 * A stage's name: any lowercase name. A stage is a stylesheet rule,
 * `.storyfold[data-stage="name"]`, that the format or a site's theme defines;
 * one the site does not define plays on paper.
 */
export const STAGE_NAME: RegExp = /^[a-z][a-z0-9-]*$/;
export type StoryfoldStage = string;

export const storyfoldStatusSchema: z.ZodEnum<{
  draft: "draft";
  published: "published";
}> = z.enum(["draft", "published"]);

/**
 * A storyfold's frontmatter, which is its metadata: the deck's fields, without
 * the deck's generation state. A file that states no title or slug gets them
 * from its first heading when it is read.
 */
export const storyfoldMetadataSchema: z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  status: z.ZodDefault<typeof storyfoldStatusSchema>;
  publishedAt: z.ZodOptional<z.ZodString>;
  event: z.ZodOptional<z.ZodString>;
  coverImageId: z.ZodOptional<z.ZodString>;
  ogImageId: z.ZodOptional<z.ZodString>;
  expiresAt: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  backdrop: z.ZodOptional<z.ZodString>;
}> = z.object({
  title: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().optional().meta({ studioColumn: "excerpt" }),
  author: z.string().optional(),
  status: storyfoldStatusSchema.default("draft"),
  publishedAt: z.string().optional().meta({ studioColumn: "date" }),
  event: z.string().optional(),
  coverImageId: z.string().optional(),
  ogImageId: z.string().optional(),
  /** When an unlisted storyfold goes, unless it is claimed first (ISO time). */
  expiresAt: z.string().optional(),
  /** What it is dressed in; the site's default (paper unless its theme names one) when it says nothing. */
  stage: z.string().regex(STAGE_NAME).optional(),
  /** Behind the curtain's title: `ridges` (the default), `none`, or an image entity's id or a path. A stage may hide it. */
  backdrop: z.string().optional(),
});

export type StoryfoldMetadata = z.output<typeof storyfoldMetadataSchema>;
