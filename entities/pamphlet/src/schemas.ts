import { z } from "@brains/sdk/entities";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";

/** The title page a pamphlet is printed with, as its file states it. */
export interface PamphletFrontmatter {
  [key: string]: unknown;
  title: string;
  subtitle?: string | undefined;
  author?: string | undefined;
  date?: string | undefined;
  status?: PamphletStatus | undefined;
  error?: string | undefined;
}

/** Generating while its text is fitted to its pages; failed when it could not be. */
export type PamphletStatus = "generating" | "ready" | "failed";

type PamphletStatusSchema = z.ZodEnum<{
  generating: "generating";
  ready: "ready";
  failed: "failed";
}>;

const pamphletStatusSchema: PamphletStatusSchema = z.enum([
  "generating",
  "ready",
  "failed",
]);

type PamphletFrontmatterSchema = z.ZodObject<{
  title: z.ZodString;
  subtitle: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  date: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<PamphletStatusSchema>;
  error: z.ZodOptional<z.ZodString>;
}>;

/**
 * The subtitle is the long title-page line in the pamphlet tradition, such
 * as whom it addresses; the date is printed as stated.
 */
export const pamphletFrontmatterSchema: PamphletFrontmatterSchema = z.object({
  title: z.string().trim().min(1),
  subtitle: z.string().trim().min(1).optional(),
  author: z.string().trim().min(1).optional(),
  date: z.string().trim().min(1).optional(),
  status: pamphletStatusSchema.optional(),
  error: z.string().optional().meta({ studioWidget: "hidden" }),
});

export interface PamphletMetadata extends PamphletFrontmatter {
  slug: string;
}

type PamphletMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  subtitle: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  date: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<PamphletStatusSchema>;
  error: z.ZodOptional<z.ZodString>;
  slug: z.ZodString;
}>;

export const pamphletMetadataSchema: PamphletMetadataSchema =
  pamphletFrontmatterSchema.extend({ slug: z.string().min(1) });

/** What a writer may state alongside their text: the rest of the title page. */
export const pamphletTextFieldsSchema: z.ZodObject<{
  subtitle: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  date: z.ZodOptional<z.ZodString>;
}> = pamphletFrontmatterSchema.pick({
  subtitle: true,
  author: true,
  date: true,
});

/** A pamphlet entity: its text the body, its title page the frontmatter. */
export const pamphletSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"pamphlet">;
    metadata: typeof pamphletMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("pamphlet"),
  metadata: pamphletMetadataSchema,
});

export type PamphletEntity = z.output<typeof pamphletSchema>;
