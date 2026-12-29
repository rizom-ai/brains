import type { EntityMarkdownCodec } from "@brains/sdk/entities";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { CaseStudyBodyFormatter } from "../formatters/case-study-formatter";
import {
  caseStudyFrontmatterSchema,
  type CaseStudyContent,
  type CaseStudyMetadata,
  type caseStudyMetadataSchema,
} from "../schemas/case-study";
import {
  slugStatingFrontmatter,
  slugStatingMetadata,
} from "@brains/sdk/internal/entity-runtime";

const bodyFormatter = new CaseStudyBodyFormatter();

/** A project's structured sections, written as its body. */
export function caseStudyBody(content: CaseStudyContent): string {
  return bodyFormatter.format(content);
}

/** The scaffold a new project's body starts from: its four sections. */
export const caseStudyBodyTemplate: string =
  bodyFormatter.generateBodyTemplate();

/** A project's structured sections, read from its body. */
export function caseStudySections(body: string): CaseStudyContent {
  return bodyFormatter.parse(body);
}

/**
 * A project's frontmatter, in the order the project adapter wrote it: its
 * fields in schema order, the slug among them when the file states it and
 * after them when it was resolved from the title, then the error a failed
 * generation recorded.
 */
export function caseStudyFrontmatter(
  metadata: CaseStudyMetadata,
): Record<string, unknown> {
  return slugStatingFrontmatter(metadata, {
    status: metadata.status,
    publishedAt: metadata.publishedAt,
    description: metadata.description,
    year: metadata.year,
    coverImageId: metadata.coverImageId,
    ogImageId: metadata.ogImageId,
    url: metadata.url,
  });
}

/** A project as its stored document: its frontmatter and its body. */
export function caseStudyDocument(caseStudy: {
  readonly content: string;
  readonly metadata: CaseStudyMetadata;
}): string {
  return generateMarkdown(
    caseStudyFrontmatter(caseStudy.metadata),
    caseStudy.content,
  );
}

/**
 * A project's frontmatter is its metadata, the slug resolved from the title
 * when the file states none; its body is its case study, as written.
 */
export const caseStudyMarkdown: EntityMarkdownCodec<
  typeof caseStudyMetadataSchema
> = {
  decode: ({ content, frontmatter }) => {
    const parsed = caseStudyFrontmatterSchema.parse(frontmatter);
    return { content, metadata: slugStatingMetadata(parsed, frontmatter) };
  },
  // The body is handed in without its document's header, which was decoded
  // into the metadata already: it is written as it is, whatever it opens
  // with, trimmed as the adapter wrote it.
  encode: ({ content, metadata }) => ({
    content: content.trim(),
    frontmatter: caseStudyFrontmatter(metadata),
  }),
};
