import { StructuredContentFormatter } from "@brains/content-formatters";
import { z } from "@brains/sdk/entities";
import { computeContentHash } from "@brains/utils/hash";

type NullableStringSchema = z.ZodDefault<z.ZodNullable<z.ZodString>>;
type NullableNumberSchema = z.ZodDefault<z.ZodNullable<z.ZodNumber>>;

/**
 * The hash of the description the brain wrote for a series. While the text
 * still has it, nobody has written there; a text without one counts as a
 * person's.
 */
const generatedDescriptionHashSchema: z.ZodOptional<z.ZodString> = z
  .string()
  .optional()
  .meta({ studioWidget: "hidden" });

export const seriesFrontmatterSchema: z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodString;
  coverImageId: NullableStringSchema;
  generatedDescriptionHash: typeof generatedDescriptionHashSchema;
}> = z.object({
  title: z.string(),
  slug: z.string(),
  coverImageId: z.string().nullable().default(null),
  generatedDescriptionHash: generatedDescriptionHashSchema,
});

export type SeriesFrontmatter = z.output<typeof seriesFrontmatterSchema>;

/**
 * A series' metadata: its frontmatter, decoded. The cover is carried here
 * too, since a declared type writes its frontmatter from its metadata.
 */
export const seriesMetadataSchema: z.ZodObject<{
  title: z.ZodString;
  slug: z.ZodString;
  coverImageId: NullableStringSchema;
  generatedDescriptionHash: typeof generatedDescriptionHashSchema;
}> = z.object({
  title: z.string(),
  slug: z.string(),
  coverImageId: z.string().nullable().default(null),
  generatedDescriptionHash: generatedDescriptionHashSchema,
});

export type SeriesMetadata = z.output<typeof seriesMetadataSchema>;

/** A series as the series templates read it: its record and frontmatter. */
export const seriesListItemSchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodLiteral<"series">;
  content: z.ZodString;
  created: z.ZodString;
  updated: z.ZodString;
  visibility: z.ZodEnum<{
    public: "public";
    shared: "shared";
    restricted: "restricted";
  }>;
  metadata: z.ZodObject<{ title: z.ZodString; slug: z.ZodString }>;
  contentHash: z.ZodString;
  frontmatter: typeof seriesFrontmatterSchema;
  description: NullableStringSchema;
  postCount: z.ZodNumber;
  coverImageUrl: NullableStringSchema;
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: NullableStringSchema;
  coverImageWidth: NullableNumberSchema;
  coverImageHeight: NullableNumberSchema;
}> = z.object({
  id: z.string(),
  entityType: z.literal("series"),
  content: z.string(),
  created: z.string(),
  updated: z.string(),
  visibility: z.enum(["public", "shared", "restricted"]),
  metadata: z.object({ title: z.string(), slug: z.string() }),
  contentHash: z.string(),
  frontmatter: seriesFrontmatterSchema,
  description: z.string().nullable().default(null),
  postCount: z.number(),
  coverImageUrl: z.string().nullable().default(null),
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt: z.string().nullable().default(null),
  coverImageWidth: z.number().nullable().default(null),
  coverImageHeight: z.number().nullable().default(null),
});

export type SeriesListItem = z.output<typeof seriesListItemSchema>;

/**
 * Series body schema (structured content in markdown body)
 */
export const seriesBodySchema: z.ZodObject<{
  description: z.ZodOptional<z.ZodString>;
}> = z.object({
  description: z.string().optional(),
});

export type SeriesBody = z.output<typeof seriesBodySchema>;

/**
 * Create formatter for series content body. The next stored form
 * (docs/external-plugin-authoring.md, The stored format) writes it in the compact layout, without
 * the title line; that layout reads the sectioned one too.
 */
export function createSeriesBodyFormatter(
  title: string,
  layout: "sections" | "compact" = "sections",
): StructuredContentFormatter<SeriesBody> {
  return new StructuredContentFormatter(seriesBodySchema, {
    title,
    layout,
    mappings: [{ key: "description", label: "Description", type: "string" }],
  });
}

/**
 * The writing in a series' body: its lines that are neither blank nor a
 * heading. A body without any holds nothing its owner wrote.
 */
export function seriesBodyText(body: string): string[] {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

/** The hash of a series' writing, the same in either layout of its body. */
export function seriesTextHash(body: string): string {
  return computeContentHash(seriesBodyText(body).join("\n"));
}

/**
 * A series' body as the series writes it: in the compact layout when it
 * reads as a series body without losing any of its writing, and as written
 * otherwise, so what its owner wrote is never replaced by less.
 */
export function writeSeriesBody(title: string, body: string): string {
  const formatter = createSeriesBodyFormatter(title, "compact");
  const written = ((): string | null => {
    try {
      return formatter.format(formatter.parse(body));
    } catch {
      return null;
    }
  })();
  return written !== null &&
    seriesBodyText(written).join("\n") === seriesBodyText(body).join("\n")
    ? written
    : body;
}

/**
 * A series' body, read under its title. A body that does not read as one
 * answers empty, as the series adapter's did.
 */
export function parseSeriesBody(title: string, body: string): SeriesBody {
  try {
    return createSeriesBodyFormatter(title, "compact").parse(body);
  } catch {
    // A malformed body has no description to read, which is the same answer
    // as a body without one.
    return {};
  }
}
