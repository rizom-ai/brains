import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import {
  quizReportFrontmatterSchema,
  quizReportMetadata,
  quizReportMetadataSchema,
} from "./report-schema";

/**
 * The report written from one quiz result, by the instructions its quiz
 * gives: emailed to a taker who left an address, and kept for the owner.
 * It says what its taker answered, so it is restricted to the owner and
 * kept out of search, embeddings and projections, as its result is.
 */
export const quizReportEntity: EntityDefinition<
  "quiz-report",
  typeof quizReportMetadataSchema
> = withFrontmatterSchema(
  defineEntity({
    type: "quiz-report",
    purpose:
      "A restricted report written from one quiz result by the quiz's own instructions, emailed to its taker and kept for the owner. Never public knowledge.",
    metadata: quizReportMetadataSchema,
    markdown: {
      decode: ({ content, frontmatter }) => ({
        content,
        metadata: quizReportMetadata(
          quizReportFrontmatterSchema.parse(frontmatter),
        ),
      }),
      // The title is derived on decode, so it is not written back.
      encode: ({ content, metadata }) => ({
        content,
        frontmatter: {
          quiz: metadata.quiz,
          ...(metadata.quizTitle && { quizTitle: metadata.quizTitle }),
          result: metadata.result,
          ...(metadata.language && { language: metadata.language }),
          writtenAt: metadata.writtenAt,
        },
      }),
    },
    config: {
      embeddable: false,
      fullTextSearchable: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    },
    validatePersist: ({ visibility }) => {
      if (visibility !== "restricted")
        throw new Error("Quiz reports must have restricted visibility");
    },
  }),
  quizReportFrontmatterSchema,
);
