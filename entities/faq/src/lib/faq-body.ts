import {
  StructuredContentFormatter,
  formatSourceList,
  parseSourceList,
  type FieldMapping,
} from "@brains/content-formatters";
import { recordFields, type EntityContentForm } from "@brains/contracts";
import { generateMarkdownWithFrontmatter } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import {
  faqBodySchema,
  faqFrontmatterSchema,
  faqSourceSchema,
  type FaqAlternative,
  type FaqBody,
  type FaqFrontmatter,
  type FaqFrontmatterInput,
  type FaqMetadata,
  type FaqSource,
} from "../schemas/faq";
import {
  hasStoredExcerpts,
  isStoredFaqBody,
  parseStoredFaqBody,
  withoutStoredExcerpts,
} from "./stored-body";

// Legacy: also reads the sectioned body layout written before 0.2.0-alpha.760; removed with stored-form-sectioned-body-layout (docs/legacy-code-inventory.json).

/** The query-friendly metadata a FAQ's frontmatter implies. */
export function faqMetadata(frontmatter: FaqFrontmatter): FaqMetadata {
  return {
    question: frontmatter.question,
    status: frontmatter.status,
    asked: frontmatter.asked,
    ...(frontmatter.rank !== undefined && { rank: frontmatter.rank }),
  };
}

/** The Sources section's markdown back as sources, one per list item. */
function parseSources(markdown: string): FaqSource[] {
  return parseSourceList(withoutStoredExcerpts(markdown));
}

const faqBodyMappings: FieldMapping[] = [
  { key: "answer", label: "Answer", type: "string" },
  {
    key: "sources",
    label: "Sources",
    type: "custom",
    formatter: (value: unknown): string =>
      formatSourceList(z.array(faqSourceSchema).parse(value)),
    parser: parseSources,
  },
  {
    key: "alternatives",
    label: "Alternative answers",
    type: "array",
    itemType: "object",
    itemLabel: "Alternative",
    itemMappings: [{ key: "answer", label: "Answer", type: "string" }],
  },
];

/** Markdown body ↔ FAQ body, through the structured content formatter. */
export const faqBodyFormatter: StructuredContentFormatter<FaqBody> =
  new StructuredContentFormatter(faqBodySchema, {
    title: "FAQ",
    mappings: faqBodyMappings,
  });

/**
 * The body in the next stored form's layout (docs/external-plugin-authoring.md, The stored format):
 * no title line, each alternative's answer as its plain text. It reads the
 * sectioned layout too, so every reader reads a body through it.
 */
const faqCompactFormatter: StructuredContentFormatter<FaqBody> =
  new StructuredContentFormatter(faqBodySchema, {
    title: "FAQ",
    layout: "compact",
    mappings: faqBodyMappings,
  });

/**
 * Markdown body ↔ FAQ body, in the layout the release writes: the compact
 * one, which reads the sectioned layout too. A write is validated like a
 * read.
 */
export const faqBodyCodec: typeof faqBodyFormatter.codec =
  faqCompactFormatter.codec;

/** A heading that only counts an alternative, as older FAQs count them. */
const COUNTED = /^### (?:item \d+|first|second|third|fourth|fifth)$/iu;

/** A source over what it was quoted for, which older FAQs kept with it. */
const QUOTED_SOURCE = /^- \[.*(?:\n {2,}>.*)+$/u;

/** What a FAQ's body takes at each of its headings. */
export const faqBodyShape: BodyShape = {
  accepts: faqCompactFormatter.shape.accepts,
  isLayout: (passage) =>
    faqCompactFormatter.shape.isLayout(passage) ||
    (passage.under.at(-1) === "Alternative answers" &&
      COUNTED.test(passage.text)) ||
    (passage.under.at(-1) === "Sources" && QUOTED_SOURCE.test(passage.text)),
};

/** A FAQ as its readers take it: its fields, its answer, sources and alternatives. */
export interface FaqParts {
  frontmatter: FaqFrontmatter;
  answer: string;
  sources: FaqSource[];
  alternatives: FaqAlternative[];
}

/**
 * The body in the formatter's layout; empty lists are left out, and each
 * answer is its text without the whitespace around it, which no read keeps.
 */
function laidOutFaqBody(
  answer: string,
  sources: FaqSource[] = [],
  alternatives: FaqAlternative[] = [],
): { body: FaqBody; markdown: string } {
  const body: FaqBody = {
    answer: answer.trim(),
    ...(sources.length > 0 ? { sources } : {}),
    ...(alternatives.length > 0
      ? {
          alternatives: alternatives.map((alternative) => ({
            ...alternative,
            answer: alternative.answer.trim(),
          })),
        }
      : {}),
  };
  return { body, markdown: z.encode(faqBodyCodec, body) };
}

/** Why a laid-out body would not read back as `body`, if it would not. */
function readBackProblem(markdown: string, body: FaqBody): string | undefined {
  let read: FaqBody;
  try {
    read = z.decode(faqBodyCodec, markdown);
  } catch (error) {
    return getErrorMessage(error);
  }
  if (read.answer !== body.answer) return "its answer reads back otherwise";
  const readAlternatives = read.alternatives ?? [];
  const written = body.alternatives ?? [];
  if (
    readAlternatives.length !== written.length ||
    readAlternatives.some(
      (alternative, index) => alternative.answer !== written[index]?.answer,
    )
  )
    return "its alternative answers read back otherwise";
  if (z.encode(faqBodyCodec, read) !== markdown)
    return "its sources read back otherwise";
  return undefined;
}

/**
 * The body a FAQ is written with, in the formatter's layout. A body that
 * would not read back as written, such as an answer that opens a code
 * fence it never closes, is refused rather than stored.
 */
export function faqBody(
  answer: string,
  sources: FaqSource[] = [],
  alternatives: FaqAlternative[] = [],
): string {
  const { body, markdown } = laidOutFaqBody(answer, sources, alternatives);
  const problem = readBackProblem(markdown, body);
  if (problem !== undefined) {
    throw new Error(
      `This FAQ body would not read back as written (${problem}), so it is not stored. Check its answers for a code fence left open.`,
    );
  }
  return markdown;
}

/** A body's answer, sources and alternatives, whichever layout it is in. */
function bodyParts(
  body: string,
  frontmatterSources: FaqSource[],
): Omit<FaqParts, "frontmatter"> {
  const parsed = isStoredFaqBody(body)
    ? parseStoredFaqBody(body)
    : z.decode(faqCompactFormatter.codec, body);
  const sources = "sources" in parsed ? (parsed.sources ?? []) : [];
  return {
    answer: parsed.answer,
    sources: sources.length > 0 ? sources : frontmatterSources,
    alternatives: parsed.alternatives ?? [],
  };
}

/**
 * The body as stored, unless the FAQ is still in the layout from before
 * the formatter, keeps its sources in frontmatter or keeps what they
 * quoted: then it is written in the formatter's layout, sources in the
 * body without quotes, as the class wrote it on its next write.
 */
export function currentFaqBody(
  body: string,
  frontmatterSources: FaqSource[],
): string {
  if (
    !isStoredFaqBody(body) &&
    !hasStoredExcerpts(body) &&
    frontmatterSources.length === 0
  )
    return body;
  const { answer, sources, alternatives } = bodyParts(body, frontmatterSources);
  // A read: laid out as the next write would, never refused here.
  return laidOutFaqBody(answer, sources, alternatives).markdown;
}

/** The body a write states: the compact layout, from a body in any layout. */
export function writtenFaqBody(body: string): string {
  const { answer, sources, alternatives } = bodyParts(body, []);
  return faqBody(answer, sources, alternatives);
}

/** Sources an FAQ kept in its frontmatter before they moved to the body. */
const storedSourcesSchema = z.looseObject({
  sources: z.array(faqSourceSchema).optional(),
});

/** The sources a FAQ's frontmatter still holds, from before they moved. */
export function frontmatterSources(frontmatter: unknown): FaqSource[] {
  const parsed = storedSourcesSchema.safeParse(frontmatter);
  return parsed.success ? (parsed.data.sources ?? []) : [];
}

/**
 * A FAQ as read, in the form its caller holds it: an ordinary read is its
 * body, its fields its metadata; one read as stored (`source: true`) is its
 * document. Its fields, and its body's answer, sources and alternatives.
 */
export function readFaq(
  record: {
    readonly content: string;
    readonly metadata?: Readonly<Record<string, unknown>> | undefined;
  },
  form: EntityContentForm,
): FaqParts {
  const { fields, body } = recordFields(record, form);
  return {
    frontmatter: faqFrontmatterSchema.parse(fields),
    ...bodyParts(body, frontmatterSources(fields)),
  };
}

/**
 * The document a FAQ is stored and embedded as: its fields over its body.
 * A same-question search and check measure a FAQ in this form.
 */
export function faqDocument(
  frontmatter: FaqFrontmatterInput,
  answer: string,
  alternatives: FaqAlternative[] = [],
  sources: FaqSource[] = [],
): string {
  return generateMarkdownWithFrontmatter(
    faqBody(answer, sources, alternatives),
    faqFrontmatterSchema.parse(frontmatter),
  );
}

/** What a FAQ write stores: its body, and its fields as metadata. */
export function faqRecord(
  frontmatter: FaqFrontmatterInput,
  answer: string,
  alternatives: FaqAlternative[] = [],
  sources: FaqSource[] = [],
): { content: string; metadata: FaqMetadata } {
  return {
    content: faqBody(answer, sources, alternatives),
    metadata: faqMetadata(faqFrontmatterSchema.parse(frontmatter)),
  };
}
