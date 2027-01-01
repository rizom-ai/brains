import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { canonicalContentVisibilitySchema } from "./content-visibility";

type AssessmentGapsRequestSchema = z.ZodObject<
  { visibilityScope: typeof canonicalContentVisibilitySchema },
  z.core.$strict
>;

type AssessmentGapsResponseSchema = z.ZodObject<
  {
    assessment: z.ZodNullable<
      z.ZodObject<
        {
          entityType: z.ZodString;
          id: z.ZodString;
          gaps: z.ZodArray<
            z.ZodObject<
              { title: z.ZodString; detail: z.ZodOptional<z.ZodString> },
              z.core.$strict
            >
          >;
        },
        z.core.$strict
      >
    >;
  },
  z.core.$strict
>;

const assessmentGapsRequestSchema: AssessmentGapsRequestSchema = z.strictObject(
  {
    /** The widest visibility the asker may read. */
    visibilityScope: canonicalContentVisibilitySchema,
  },
);

const assessmentGapsResponseSchema: AssessmentGapsResponseSchema =
  z.strictObject({
    /** The assessment and what it says is missing; none while there is none to read. */
    assessment: z
      .strictObject({
        entityType: z.string().min(1),
        id: z.string().min(1),
        gaps: z
          .array(
            z.strictObject({
              title: z.string().min(1),
              detail: z.string().min(1).optional(),
            }),
          )
          .max(20),
      })
      .nullable(),
  });

/**
 * Another plugin asks what the brain's latest assessment says it lacks. A
 * brain that assesses nothing does not answer.
 */
export const assessmentGapsContract: BusContract<
  AssessmentGapsRequestSchema,
  AssessmentGapsResponseSchema,
  "request"
> = defineBusContract({
  channel: "assessment:gaps",
  request: assessmentGapsRequestSchema,
  response: assessmentGapsResponseSchema,
  delivery: "request",
});
