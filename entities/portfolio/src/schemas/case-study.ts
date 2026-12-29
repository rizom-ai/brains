import { z } from "@brains/utils/zod";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";

/**
 * Project status
 */
export const caseStudyStatusSchema: z.ZodEnum<{
  generating: "generating";
  draft: "draft";
  published: "published";
  failed: "failed";
}> = z.enum(["generating", "draft", "published", "failed"]);

export type CaseStudyStatus = z.output<typeof caseStudyStatusSchema>;

type CaseStudyFrontmatterSchema = z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodOptional<z.ZodString>;
  status: typeof caseStudyStatusSchema;
  publishedAt: z.ZodOptional<z.ZodString>;
  description: z.ZodString;
  year: z.ZodNumber;
  coverImageId: z.ZodOptional<z.ZodString>;
  ogImageId: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
}>;

/**
 * Project frontmatter schema (stored in content as YAML frontmatter)
 * Contains all project data for human editing
 */
export const caseStudyFrontmatterSchema: CaseStudyFrontmatterSchema = z.object({
  title: z.string(),
  slug: z.string().optional(), // Auto-generated from title if not provided
  status: caseStudyStatusSchema,
  publishedAt: z.string().datetime().optional().meta({ studioColumn: "date" }),
  description: z.string().meta({ studioColumn: "excerpt" }), // 1-2 sentence summary for cards
  year: z.number(), // Year project began, used for ordering
  coverImageId: z.string().optional(), // References an image entity by ID
  ogImageId: z.string().optional(), // References an image entity for social previews
  url: z.string().url().optional(), // Link to live project
});

export type CaseStudyFrontmatter = z.output<typeof caseStudyFrontmatterSchema>;

type CaseStudyMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodString;
  status: typeof caseStudyStatusSchema;
  publishedAt: z.ZodOptional<z.ZodString>;
  description: z.ZodString;
  year: z.ZodNumber;
  coverImageId: z.ZodOptional<z.ZodString>;
  ogImageId: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  error: z.ZodOptional<z.ZodString>;
  authoredSlug: z.ZodOptional<z.ZodBoolean>;
}>;

/**
 * A project's metadata: its frontmatter, decoded, with the slug resolved
 * from the title when the file states none, and the error a failed
 * generation recorded. Bookkeeping Studio and the vault leave out: the
 * error, and whether the file states its slug, so a stated slug stays where
 * the file states it and a resolved one is written after the other fields,
 * as the project adapter wrote them.
 */
export const caseStudyMetadataSchema: CaseStudyMetadataSchema =
  caseStudyFrontmatterSchema.extend({
    slug: z.string(),
    error: z.string().optional().meta({ studioWidget: "hidden" }),
    authoredSlug: z.boolean().optional().meta({ studioWidget: "hidden" }),
  });

export type CaseStudyMetadata = z.output<typeof caseStudyMetadataSchema>;

/**
 * Project entity schema (extends BaseEntity)
 * Content field contains markdown with frontmatter + structured body
 * Metadata field duplicates key fields from frontmatter for fast queries
 */
export const caseStudySchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"case-study">;
    metadata: CaseStudyMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("case-study"),
  metadata: caseStudyMetadataSchema,
});

export type CaseStudy = z.output<typeof caseStudySchema>;

type CaseStudyContentSchema = z.ZodObject<{
  context: z.ZodString;
  problem: z.ZodString;
  solution: z.ZodString;
  outcome: z.ZodString;
}>;

/**
 * Structured content schema for project body
 * Parsed from markdown sections using StructuredContentFormatter
 */
export const caseStudyContentSchema: CaseStudyContentSchema = z.object({
  context: z.string(),
  problem: z.string(),
  solution: z.string(),
  outcome: z.string(),
});

export type CaseStudyContent = z.output<typeof caseStudyContentSchema>;

/**
 * Project with parsed data (returned by datasource)
 * Extends Project with parsed frontmatter, body, and structured content
 * coverImageUrl is resolved from coverImageId and contains the actual image data URL
 */
export const caseStudyWithDataSchema: ReturnType<
  typeof caseStudySchema.extend<{
    frontmatter: CaseStudyFrontmatterSchema;
    body: z.ZodString;
    structuredContent: z.ZodOptional<CaseStudyContentSchema>;
    coverImageUrl: z.ZodOptional<z.ZodString>;
    coverImageAlt: z.ZodOptional<z.ZodString>;
    ogImageUrl: z.ZodOptional<z.ZodString>;
  }>
> = caseStudySchema.extend({
  frontmatter: caseStudyFrontmatterSchema,
  body: z.string(),
  structuredContent: caseStudyContentSchema.optional(),
  coverImageUrl: z.string().optional(), // Resolved data URL from coverImageId
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: z.string().optional(),
  ogImageUrl: z.string().optional(), // Absolute URL for social preview metadata
});

export type CaseStudyWithData = z.output<typeof caseStudyWithDataSchema>;

/**
 * Enriched project schema (used for validation)
 * url and typeLabel are optional to allow validation before enrichment
 */
export const enrichedCaseStudySchema: ReturnType<
  typeof caseStudyWithDataSchema.extend<{
    url: z.ZodOptional<z.ZodString>;
    typeLabel: z.ZodOptional<z.ZodString>;
    coverImageUrl: z.ZodOptional<z.ZodString>;
    coverImageAlt: z.ZodOptional<z.ZodString>;
    ogImageUrl: z.ZodOptional<z.ZodString>;
    coverImageWidth: z.ZodOptional<z.ZodNumber>;
    coverImageHeight: z.ZodOptional<z.ZodNumber>;
  }>
> = caseStudyWithDataSchema.extend({
  url: z.string().optional(),
  typeLabel: z.string().optional(),
  coverImageUrl: z.string().optional(),
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: z.string().optional(),
  ogImageUrl: z.string().optional(),
  coverImageWidth: z.number().optional(),
  coverImageHeight: z.number().optional(),
});

/**
 * Template project schema (used for template validation)
 * url and typeLabel are required - always present after enrichment
 */
export const templateCaseStudySchema: ReturnType<
  typeof caseStudyWithDataSchema.extend<{
    url: z.ZodString;
    typeLabel: z.ZodString;
    coverImageUrl: z.ZodOptional<z.ZodString>;
    coverImageAlt: z.ZodOptional<z.ZodString>;
    ogImageUrl: z.ZodOptional<z.ZodString>;
    coverImageWidth: z.ZodOptional<z.ZodNumber>;
    coverImageHeight: z.ZodOptional<z.ZodNumber>;
  }>
> = caseStudyWithDataSchema.extend({
  url: z.string(),
  typeLabel: z.string(),
  coverImageUrl: z.string().optional(),
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: z.string().optional(),
  ogImageUrl: z.string().optional(),
  coverImageWidth: z.number().optional(),
  coverImageHeight: z.number().optional(),
});

/**
 * Enriched project type (used by components)
 * url and typeLabel are required - always present after enrichment
 */
export type EnrichedCaseStudy = z.output<typeof templateCaseStudySchema>;
