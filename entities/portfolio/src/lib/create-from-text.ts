import type {
  EntityCreateContext,
  EntityCreateRoute,
} from "@brains/sdk/entities";
import {
  checkEntityText,
  entityRuntime,
  entityTextRefusal,
  readEntityText,
  statedDateSchema,
  type EntityTextResult,
} from "@brains/sdk/internal/entity-runtime";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import {
  caseStudyFrontmatterSchema,
  type caseStudyMetadataSchema,
} from "../schemas/case-study";
import {
  caseStudyFromTextSchema,
  type CaseStudyFromText,
} from "../templates/from-text-template";
import { definedFields } from "@brains/utils/strip-undefined";

/** Project fields a writer can state for their own text, in frontmatter or as `fields`. */
const caseStudyTextFieldsSchema = z.object({
  status: z.enum(["draft", "published"]).optional(),
  publishedAt: statedDateSchema.optional(),
  description: z.string().trim().min(1).optional(),
  year: z.coerce.number().int().min(1000).max(9999).optional(),
  url: z.string().url().optional(),
  coverImageId: z.string().min(1).optional(),
});

async function deriveFromText(
  context: EntityCreateContext,
  caseStudy: { title: string; body: string },
): Promise<CaseStudyFromText> {
  return entityRuntime(context).generate(
    {
      template: "from-text",
      prompt: `Title: ${caseStudy.title}\n\nText:\n${caseStudy.body}`,
      representedIdentity: "none",
      voice: true,
    },
    caseStudyFromTextSchema,
  );
}

/** A derived year counts only when the text itself names it. */
function statedInText(
  year: number | null,
  caseStudy: { title: string; body: string },
): number | undefined {
  if (year === null) return undefined;
  const pattern = new RegExp(`\\b${year}\\b`);
  return pattern.test(caseStudy.title) || pattern.test(caseStudy.body)
    ? year
    : undefined;
}

type CaseStudyTextFields = z.output<typeof caseStudyTextFieldsSchema>;

/**
 * The writer's project text with its card description and year: the ones
 * they state, else written from the text and the year it names. A year or
 * description that cannot be found is asked for.
 */
async function readCaseStudyText(
  context: EntityCreateContext,
): Promise<
  EntityTextResult<CaseStudyTextFields & { year: number; description: string }>
> {
  const read = readEntityText(context.input, {
    noun: "case study",
    fieldsSchema: caseStudyTextFieldsSchema,
    isComplete: (frontmatter) =>
      caseStudyFrontmatterSchema.safeParse(frontmatter).success,
  });
  if (read.kind !== "text") return read;
  const { title, body, fields } = read.text;

  let description = fields.description;
  let year = fields.year;
  if (description === undefined || year === undefined) {
    try {
      const derived = await deriveFromText(context, { title, body });
      description ??= derived.description.trim() || undefined;
      year ??= statedInText(derived.year, { title, body });
    } catch (error) {
      return {
        kind: "error",
        error: getErrorMessage(error, "Could not describe the project"),
      };
    }
  }
  if (year === undefined) {
    return {
      kind: "question",
      asks: "fields",
      question: "Which year did the project in this case study begin?",
      answerWith: "Pass the answer as fields { year }.",
    };
  }
  if (description === undefined) {
    return {
      kind: "question",
      asks: "fields",
      question: "How would you sum up this case study in a sentence?",
      answerWith: "Pass the answer as fields { description }.",
    };
  }
  return {
    kind: "text",
    text: { title, body, fields: { ...fields, year, description } },
  };
}

/**
 * system_create for a portfolio project from the writer's own text: the text
 * stays as written, titled from its first heading, saved as a draft with a
 * card description written from it and the year it names. Before the save
 * is confirmed it asks for the year the text does not name, and fills in
 * the title, year and card description the confirmation shows. Anything
 * that is not the writer's text goes on to the ordinary create.
 */
export const caseStudyFromText: EntityCreateRoute<
  typeof caseStudyMetadataSchema
> = {
  check: async (context) =>
    checkEntityText(await readCaseStudyText(context), ({ title, fields }) => ({
      title,
      fields: { year: fields.year, description: fields.description },
    })),
  resolve: async (context) => {
    const read = await readCaseStudyText(context);
    const runtime = entityRuntime(context);
    if (read.kind === "not-text") return runtime.ordinaryCreate();
    if (read.kind !== "text") {
      return { refuse: entityTextRefusal(read) };
    }
    const { title, body, fields } = read.text;
    const { year, description } = fields;
    const status = fields.status ?? "draft";
    const frontmatter = definedFields({
      title,
      status,
      description,
      year,
      url: fields.url,
      publishedAt:
        fields.publishedAt ??
        (status === "published" ? new Date().toISOString() : undefined),
      coverImageId: fields.coverImageId,
    });
    return runtime.ordinaryCreate({
      title,
      document: generateMarkdown(frontmatter, body),
    });
  },
};

/** The year a request names, in its title or its prompt. */
function extractCaseStudyYear(
  title: string | undefined,
  prompt: string | undefined,
): number | null {
  for (const value of [title, prompt]) {
    const match = value?.match(/\b(19\d{2}|20\d{2})\b/);
    if (match?.[1]) return Number(match[1]);
  }
  return null;
}

/**
 * system_create for a project from a prompt that names the year it began:
 * the type's own generation writes it, for the caller who asked. A prompt
 * that names no year goes on to the ordinary create.
 */
export const caseStudyFromPrompt: EntityCreateRoute<
  typeof caseStudyMetadataSchema
> = {
  resolve: async (context) => {
    const { input } = context;
    const year = extractCaseStudyYear(input.title, input.prompt);
    if (!input.prompt || year === null) {
      return entityRuntime(context).ordinaryCreate();
    }
    return {
      delegate: {
        job: "generation",
        input: {
          prompt: input.prompt,
          ...(input.title ? { title: input.title } : {}),
          year,
        },
      },
    };
  },
};
