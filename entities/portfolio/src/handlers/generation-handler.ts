import { generationResultSchema } from "@brains/contracts";
import type {
  EntityGenerationDeclaration,
  EntityGenerationResult,
} from "@brains/sdk/entities";
import { slugify } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { caseStudyBody } from "../lib/case-study-markdown";
import type { caseStudyMetadataSchema } from "../schemas/case-study";

/**
 * Input schema for project generation job
 */
export const caseStudyGenerationJobSchema: z.ZodObject<{
  prompt: z.ZodString;
  year: z.ZodNumber;
  title: z.ZodOptional<z.ZodString>;
}> = z.object({
  prompt: z.string(),
  year: z.number(),
  title: z.string().optional(),
});

export type CaseStudyGenerationJobData = z.output<
  typeof caseStudyGenerationJobSchema
>;

export const caseStudyGenerationResultSchema: ReturnType<
  typeof generationResultSchema.extend<{
    title: z.ZodOptional<z.ZodString>;
  }>
> = generationResultSchema.extend({
  title: z.string().optional(),
});

export type CaseStudyGenerationResult = z.output<
  typeof caseStudyGenerationResultSchema
>;

export function buildCaseStudyGenerationPrompt(
  data: CaseStudyGenerationJobData,
): string {
  return `Project request (authoritative):
${data.prompt}

Project year: ${data.year}

Use the project request as the primary source of truth. If retrieved knowledge context describes a different project or conflicts with this request, ignore that unrelated context.`;
}

/**
 * AI generation output schema
 */
export const generatedCaseStudyContentSchema: z.ZodObject<{
  title: z.ZodString;
  description: z.ZodString;
  context: z.ZodString;
  problem: z.ZodString;
  solution: z.ZodString;
  outcome: z.ZodString;
}> = z.object({
  title: z.string(),
  description: z.string(),
  context: z.string(),
  problem: z.string(),
  solution: z.string(),
  outcome: z.string(),
});

/**
 * The project's `case-study:generation`: a case study written from a request
 * and the year it began, as the anchor and in the brain's voice, saved as
 * a draft under its title's slug.
 */
export const caseStudyGeneration: EntityGenerationDeclaration<
  typeof caseStudyGenerationJobSchema,
  typeof caseStudyMetadataSchema
> = {
  input: caseStudyGenerationJobSchema,
  generate: async ({
    input,
    ai,
    progress,
  }): Promise<EntityGenerationResult<typeof caseStudyMetadataSchema>> => {
    await progress.report({
      progress: 10,
      message: "Generating case study content with AI",
    });
    const generated = await ai.generate(
      {
        template: "generation",
        prompt: buildCaseStudyGenerationPrompt(input),
        representedIdentity: "anchor",
        voice: true,
      },
      generatedCaseStudyContentSchema,
    );
    const title = input.title ?? generated.title;
    const slug = slugify(title);
    await progress.report({
      progress: 50,
      message: `Generated case study: "${title}"`,
    });
    return {
      success: true,
      id: slug,
      body: caseStudyBody({
        context: generated.context,
        problem: generated.problem,
        solution: generated.solution,
        outcome: generated.outcome,
      }),
      metadata: {
        title,
        slug,
        authoredSlug: true,
        status: "draft" as const,
        description: generated.description,
        year: input.year,
      },
      resultExtras: { title },
    };
  },
};
