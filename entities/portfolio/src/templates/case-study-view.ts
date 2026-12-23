import {
  renderedLinkFields,
  viewLinkFields,
  entityViewFields,
  type EntityViewFields,
} from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import { caseStudyStatusSchema } from "../schemas/case-study";

const nullableString: z.ZodDefault<z.ZodNullable<z.ZodString>> = z
  .string()
  .nullable()
  .default(null);
const nullableNumber: z.ZodDefault<z.ZodNullable<z.ZodNumber>> = z
  .number()
  .nullable()
  .default(null);
const frontmatterSchema: z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  status: typeof caseStudyStatusSchema;
  publishedAt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  description: z.ZodString;
  year: z.ZodNumber;
  coverImageId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  ogImageId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  url: z.ZodDefault<z.ZodNullable<z.ZodURL>>;
}> = z.object({
  title: z.string(),
  slug: nullableString,
  status: caseStudyStatusSchema,
  publishedAt: nullableString,
  description: z.string(),
  year: z.number(),
  coverImageId: nullableString,
  ogImageId: nullableString,
  url: z.url().nullable().default(null),
});
const metadataSchema: z.ZodObject<{
  title: z.ZodString;
  status: typeof caseStudyStatusSchema;
  publishedAt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  year: z.ZodNumber;
  slug: z.ZodString;
  error: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}> = z.object({
  title: z.string(),
  status: caseStudyStatusSchema,
  publishedAt: nullableString,
  year: z.number(),
  slug: z.string(),
  error: nullableString,
});
const contentSchema: z.ZodObject<{
  context: z.ZodString;
  problem: z.ZodString;
  solution: z.ZodString;
  outcome: z.ZodString;
}> = z.object({
  context: z.string(),
  problem: z.string(),
  solution: z.string(),
  outcome: z.string(),
});

export const caseStudyViewSchema: z.ZodObject<
  EntityViewFields<
    "case-study",
    typeof metadataSchema,
    typeof frontmatterSchema
  > & {
    body: z.ZodString;
    structuredContent: z.ZodDefault<z.ZodNullable<typeof contentSchema>>;
    url: typeof viewLinkFields.url;
    typeLabel: typeof viewLinkFields.typeLabel;
    coverImageUrl: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    coverImageAlt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    ogImageUrl: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    coverImageWidth: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
    coverImageHeight: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
  }
> = z.object({
  ...entityViewFields("case-study", metadataSchema, frontmatterSchema),
  body: z.string(),
  structuredContent: contentSchema.nullable().default(null),
  url: viewLinkFields.url,
  typeLabel: viewLinkFields.typeLabel,
  coverImageUrl: nullableString,
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: nullableString,
  ogImageUrl: nullableString,
  coverImageWidth: nullableNumber,
  coverImageHeight: nullableNumber,
});

export type CaseStudySchemaData = z.output<typeof caseStudyViewSchema>;

/** A project once site-builder has filled the link fields it renders. */
export const caseStudyRenderSchema: ReturnType<
  typeof caseStudyViewSchema.extend<{
    url: typeof renderedLinkFields.url;
    typeLabel: typeof renderedLinkFields.typeLabel;
  }>
> = caseStudyViewSchema.extend({
  url: renderedLinkFields.url,
  typeLabel: renderedLinkFields.typeLabel,
});

export type CaseStudyView = z.output<typeof caseStudyRenderSchema>;
