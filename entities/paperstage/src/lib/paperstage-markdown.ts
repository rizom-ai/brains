import type { EntityMarkdownCodec, z } from "@brains/sdk/entities";
import {
  STAGE_NAME,
  firstHeading,
  paperstageStatusSchema,
  plainLabel,
  slugify,
  type paperstageMetadataSchema,
} from "@brains/paperstage-format";

type PaperstageMetadataInput = z.input<typeof paperstageMetadataSchema>;

const OPTIONAL_TEXT = [
  "description",
  "author",
  "publishedAt",
  "event",
  "coverImageId",
  "ogImageId",
  "expiresAt",
] as const;

/**
 * A stated text as the document keeps it. Only a draft has an end: a
 * published paperstage stays, also as the draft it may become again, however
 * it was published.
 */
function keptText(
  key: (typeof OPTIONAL_TEXT)[number],
  value: string | undefined,
  status: unknown,
): string | undefined {
  return key === "expiresAt" && status === "published" ? undefined : value;
}

function text(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

/**
 * A paperstage's document: its frontmatter is its metadata, and its body the
 * outline. A hand-written file may state nothing: the title falls back to the
 * first `#` heading, then the first `##`, and the slug to the title's.
 */
export const paperstageMarkdown: EntityMarkdownCodec<
  typeof paperstageMetadataSchema
> = {
  decode: ({ content, frontmatter }) => {
    const title =
      text(frontmatter["title"]) ??
      plainLabel(
        firstHeading(content) ?? /^##\s+(.+)$/m.exec(content)?.[1] ?? "",
      );
    const status = paperstageStatusSchema.safeParse(frontmatter["status"]);
    // Any well-formed stage or paper is kept; whether the site defines it is
    // the page's business. A malformed one is read past.
    const look = (key: string): string | undefined => {
      const named = frontmatter[key];
      return typeof named === "string" && STAGE_NAME.test(named)
        ? named
        : undefined;
    };
    const stage = look("stage");
    const paper = look("paper");
    const actionLabel = text(frontmatter["actionLabel"]);
    const actionHref = text(frontmatter["actionHref"]);
    const metadata: PaperstageMetadataInput = {
      title: title || "Untitled",
      slug: text(frontmatter["slug"]) ?? slugify(title || "untitled"),
      ...(status.success && { status: status.data }),
      ...(stage !== undefined && { stage }),
      ...(paper !== undefined && { paper }),
      ...(frontmatter["home"] === true && { home: true }),
      ...(frontmatter["tutorial"] === true && { tutorial: true }),
      ...(frontmatter["featured"] === true && { featured: true }),
      // An action is its label and where it leads: one without the other is none.
      ...(actionLabel !== undefined &&
        actionHref !== undefined && { actionLabel, actionHref }),
    };
    for (const key of OPTIONAL_TEXT) {
      const value = keptText(key, text(frontmatter[key]), metadata.status);
      if (value !== undefined) metadata[key] = value;
    }
    return { content, metadata };
  },
  encode: ({ content, metadata }) => {
    const frontmatter: Record<string, unknown> = {
      title: metadata.title,
      slug: metadata.slug,
      status: metadata.status,
      ...(metadata.stage !== undefined && { stage: metadata.stage }),
      ...(metadata.paper !== undefined && { paper: metadata.paper }),
      ...(metadata.home === true && { home: true }),
      ...(metadata.tutorial === true && { tutorial: true }),
      ...(metadata.featured === true && { featured: true }),
      ...(metadata.actionLabel !== undefined &&
        metadata.actionHref !== undefined && {
          actionLabel: metadata.actionLabel,
          actionHref: metadata.actionHref,
        }),
    };
    for (const key of OPTIONAL_TEXT) {
      const value = keptText(key, metadata[key], metadata.status);
      if (value !== undefined) frontmatter[key] = value;
    }
    return { content, frontmatter };
  },
};
