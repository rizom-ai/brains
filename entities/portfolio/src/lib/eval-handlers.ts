import type { EntityEvalDeclaration } from "@brains/sdk/entities";
import { z } from "@brains/utils/zod";
import {
  buildCaseStudyGenerationPrompt,
  generatedCaseStudyContentSchema,
} from "../handlers/generation-handler";

const generateCaseStudyEvalInputSchema = z.object({
  prompt: z.string(),
  year: z.number(),
});

/** The portfolio's eval: a project generated as the anchor, in the brain's voice. */
export const caseStudyEvals: EntityEvalDeclaration = {
  generateCaseStudy: async (input, { ai }) =>
    ai.generate(
      {
        template: "generation",
        prompt: buildCaseStudyGenerationPrompt(
          generateCaseStudyEvalInputSchema.parse(input),
        ),
        representedIdentity: "anchor",
        voice: true,
      },
      generatedCaseStudyContentSchema,
    ),
};
