import { z } from "@brains/utils/zod";
import { STAGE_NAME } from "paperstage";

/** A stage's name, as the paperstage library reads it: any lowercase name. */
export type PaperstageStage = string;

/** The one thing a paperstage's page asks of a reader: a label and where it leads. */
export const paperstageActionSchema: z.ZodObject<{
  label: z.ZodString;
  href: z.ZodString;
}> = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
});

export type PaperstageAction = z.output<typeof paperstageActionSchema>;

/**
 * Whether an address leads somewhere, as the links in a text may. The player
 * makes the action's link itself, so nothing else refuses a `javascript:`
 * address, which would run on the site's page.
 */
function leadsSomewhere(address: string): boolean {
  const site = "https://brains.invalid";
  return (
    URL.canParse(address, site) &&
    /^(?:https?|mailto|tel):$/.test(new URL(address, site).protocol)
  );
}

/** The action a paperstage's frontmatter names, when it names both its parts. */
export function paperstageAction(metadata: {
  readonly actionLabel?: string | null | undefined;
  readonly actionHref?: string | null | undefined;
}): PaperstageAction | null {
  return metadata.actionLabel &&
    metadata.actionHref &&
    leadsSomewhere(metadata.actionHref)
    ? { label: metadata.actionLabel, href: metadata.actionHref }
    : null;
}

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
  home: z.ZodOptional<z.ZodLiteral<true>>;
  tutorial: z.ZodOptional<z.ZodLiteral<true>>;
  featured: z.ZodOptional<z.ZodLiteral<true>>;
  actionLabel: z.ZodOptional<z.ZodString>;
  actionHref: z.ZodOptional<z.ZodString>;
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
  /** The paperstage the site's home page plays; the gallery's first when none says so. */
  home: z.literal(true).optional(),
  /** The paperstage that teaches Paperstage, which the editor links to as the tutorial. */
  tutorial: z.literal(true).optional(),
  /** Lead the gallery and the editor's examples with this paperstage. */
  featured: z.literal(true).optional(),
  /**
   * The action its page keeps in the player's bar on every screen, such as
   * making one: its label and where it leads, kept only together.
   */
  actionLabel: z.string().min(1).optional(),
  actionHref: z.string().min(1).optional(),
});

export type PaperstageMetadata = z.output<typeof paperstageMetadataSchema>;
