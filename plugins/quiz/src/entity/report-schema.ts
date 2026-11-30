import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";

type QuizReportFrontmatterSchema = z.ZodObject<
  {
    quiz: z.ZodString;
    quizTitle: z.ZodOptional<z.ZodString>;
    result: z.ZodString;
    language: z.ZodOptional<z.ZodString>;
    writtenAt: z.ZodISODateTime;
  },
  z.core.$strip
>;
/** What a report says of itself: which quiz, which result it was written
 * from, and when. Its text is its body, the owner's to edit. */
export const quizReportFrontmatterSchema: QuizReportFrontmatterSchema =
  z.object({
    quiz: z.string().meta({ studioWidget: "provenance" }),
    /** The quiz's title as its taker saw it. */
    quizTitle: z.string().optional().meta({ studioWidget: "provenance" }),
    /** The quiz result it was written from, by its id. */
    result: z.string().meta({ studioWidget: "provenance" }),
    language: z.string().optional().meta({ studioWidget: "provenance" }),
    writtenAt: z.iso.datetime().meta({ studioWidget: "provenance" }),
  });
export type QuizReportFrontmatter = z.output<
  typeof quizReportFrontmatterSchema
>;

type QuizReportMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  quiz: z.ZodString;
  quizTitle: z.ZodOptional<z.ZodString>;
  result: z.ZodString;
  language: z.ZodOptional<z.ZodString>;
  writtenAt: z.ZodISODateTime;
}>;
export const quizReportMetadataSchema: QuizReportMetadataSchema = z.object({
  title: z.string(),
  quiz: z.string(),
  quizTitle: z.string().optional(),
  result: z.string(),
  language: z.string().optional(),
  writtenAt: z.iso.datetime(),
});
export type QuizReportMetadata = z.output<typeof quizReportMetadataSchema>;

/** A report is listed under its quiz's title as its result was. */
export function quizReportMetadata(
  frontmatter: QuizReportFrontmatter,
): QuizReportMetadata {
  return {
    title: `${frontmatter.quizTitle ?? frontmatter.quiz} report`,
    quiz: frontmatter.quiz,
    ...(frontmatter.quizTitle && { quizTitle: frontmatter.quizTitle }),
    result: frontmatter.result,
    ...(frontmatter.language && { language: frontmatter.language }),
    writtenAt: frontmatter.writtenAt,
  };
}

export const quizReportSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"quiz-report">;
    visibility: z.ZodLiteral<"restricted">;
    metadata: QuizReportMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("quiz-report"),
  visibility: z.literal("restricted"),
  metadata: quizReportMetadataSchema,
});
export type QuizReport = z.output<typeof quizReportSchema>;
