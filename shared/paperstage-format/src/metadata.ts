import { z } from "@brains/utils/zod";
import { STAGE_NAME } from "paperstage";

/** A stage's name, as the paperstage library reads it: any lowercase name. */
export type PaperstageStage = string;

export const paperstageStatusSchema: z.ZodEnum<{
  draft: "draft";
  published: "published";
}> = z.enum(["draft", "published"]);

/**
 * A paperstage's frontmatter, which is its metadata: the deck's fields, without
 * the deck's generation state. A file that states no title or slug gets them
 * from its first heading when it is read.
 */
export const paperstageMetadataSchema: z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  status: z.ZodDefault<typeof paperstageStatusSchema>;
  publishedAt: z.ZodOptional<z.ZodString>;
  event: z.ZodOptional<z.ZodString>;
  coverImageId: z.ZodOptional<z.ZodString>;
  ogImageId: z.ZodOptional<z.ZodString>;
  expiresAt: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  paper: z.ZodOptional<z.ZodString>;
}> = z.object({
  title: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().optional().meta({ studioColumn: "excerpt" }),
  author: z.string().optional(),
  status: paperstageStatusSchema.default("draft"),
  publishedAt: z.string().optional().meta({ studioColumn: "date" }),
  event: z.string().optional(),
  coverImageId: z.string().optional(),
  ogImageId: z.string().optional(),
  /** When an unlisted paperstage goes, unless it is claimed first (ISO time). */
  expiresAt: z.string().optional(),
  /** What it is dressed in; the site's default (paper unless its theme names one) when it says nothing. */
  stage: z.string().regex(STAGE_NAME).optional(),
  /** What it is played on, when not its stage's own paper: `cream`, `white`, `kraft`, `black`, `indigo`, or one the site's theme defines. */
  paper: z.string().regex(STAGE_NAME).optional(),
});

export type PaperstageMetadata = z.output<typeof paperstageMetadataSchema>;
