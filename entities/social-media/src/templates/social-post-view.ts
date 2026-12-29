import {
  renderedLinkFields,
  viewLinkFields,
  entityViewFields,
  type EntityViewFields,
} from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import {
  platformSchema,
  socialPostStatusSchema,
  sourceEntityTypeSchema,
  type EnrichedSocialPost,
} from "../schemas/social-post";

const nullableString: z.ZodDefault<z.ZodNullable<z.ZodString>> = z
  .string()
  .nullable()
  .default(null);
const nullableNumber: z.ZodDefault<z.ZodNullable<z.ZodNumber>> = z
  .number()
  .nullable()
  .default(null);

const documentAttachmentSchema: z.ZodObject<{ id: z.ZodString }> = z.object({
  id: z.string().min(1),
});
const frontmatterSchema: z.ZodObject<{
  title: z.ZodString;
  platform: typeof platformSchema;
  status: typeof socialPostStatusSchema;
  coverImageId: typeof nullableString;
  videoId: typeof nullableString;
  documents: z.ZodDefault<
    z.ZodNullable<z.ZodArray<typeof documentAttachmentSchema>>
  >;
  publishedAt: typeof nullableString;
  platformPostId: typeof nullableString;
  sourceEntityId: typeof nullableString;
  sourceEntityType: z.ZodDefault<z.ZodNullable<typeof sourceEntityTypeSchema>>;
}> = z.object({
  title: z.string(),
  platform: platformSchema,
  status: socialPostStatusSchema,
  coverImageId: nullableString,
  videoId: nullableString,
  documents: z.array(documentAttachmentSchema).nullable().default(null),
  publishedAt: nullableString,
  platformPostId: nullableString,
  sourceEntityId: nullableString,
  sourceEntityType: sourceEntityTypeSchema.nullable().default(null),
});
const metadataSchema: z.ZodObject<{
  title: z.ZodString;
  platform: typeof platformSchema;
  status: typeof socialPostStatusSchema;
  coverImageId: typeof nullableString;
  videoId: typeof nullableString;
  documents: z.ZodDefault<
    z.ZodNullable<z.ZodArray<typeof documentAttachmentSchema>>
  >;
  publishedAt: typeof nullableString;
  platformPostId: typeof nullableString;
  sourceEntityId: typeof nullableString;
  sourceEntityType: z.ZodDefault<z.ZodNullable<typeof sourceEntityTypeSchema>>;
  slug: z.ZodString;
  error: typeof nullableString;
  statedSlug: typeof nullableString;
}> = z.object({
  title: z.string(),
  platform: platformSchema,
  status: socialPostStatusSchema,
  coverImageId: nullableString,
  videoId: nullableString,
  documents: z.array(documentAttachmentSchema).nullable().default(null),
  publishedAt: nullableString,
  platformPostId: nullableString,
  sourceEntityId: nullableString,
  sourceEntityType: sourceEntityTypeSchema.nullable().default(null),
  slug: z.string(),
  error: nullableString,
  statedSlug: nullableString,
});

type JsonReady<T> = T extends undefined
  ? null
  : T extends readonly (infer Item)[]
    ? JsonReady<Item>[]
    : T extends object
      ? { [K in keyof T]-?: JsonReady<T[K]> }
      : T;

/** Datasource payload after the view schema normalizes optionals. */
export type SocialPostSchemaData = JsonReady<EnrichedSocialPost>;

export const socialPostViewSchema: z.ZodObject<
  EntityViewFields<
    "social-post",
    typeof metadataSchema,
    typeof frontmatterSchema
  > & {
    body: z.ZodString;
    url: typeof viewLinkFields.url;
    listUrl: typeof viewLinkFields.listUrl;
    listLabel: typeof viewLinkFields.listLabel;
    typeLabel: typeof viewLinkFields.typeLabel;
    coverImageUrl: typeof nullableString;
    /** The cover image's own alt text, when it describes the image. */
    coverImageAlt: typeof nullableString;
    coverImageWidth: typeof nullableNumber;
    coverImageHeight: typeof nullableNumber;
  }
> = z.object({
  ...entityViewFields("social-post", metadataSchema, frontmatterSchema),
  body: z.string(),
  url: viewLinkFields.url,
  listUrl: viewLinkFields.listUrl,
  listLabel: viewLinkFields.listLabel,
  typeLabel: viewLinkFields.typeLabel,
  coverImageUrl: nullableString,
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: nullableString,
  coverImageWidth: nullableNumber,
  coverImageHeight: nullableNumber,
});

// The view parses to exactly the JSON-ready enriched post, in both directions:
// nothing the schema yields is outside the payload type, and nothing the
// payload type carries is missing from the schema.
function expectSocialPostSchemaData(
  value: z.output<typeof socialPostViewSchema>,
): SocialPostSchemaData {
  return value;
}
function expectSocialPostViewOutput(
  value: SocialPostSchemaData,
): z.output<typeof socialPostViewSchema> {
  return value;
}
void expectSocialPostSchemaData;
void expectSocialPostViewOutput;

/**
 * The render payload after site-builder adds deterministic entity URL fields:
 * the view's fields with the link slots site-builder fills required, so the
 * render path can prove the enrichment ran instead of assuming it.
 */
export const socialPostRenderSchema: ReturnType<
  typeof socialPostViewSchema.extend<typeof renderedLinkFields>
> = socialPostViewSchema.extend(renderedLinkFields);

/** Render payload after site-builder adds deterministic entity URL fields. */
export type SocialPostView = z.output<typeof socialPostRenderSchema>;
