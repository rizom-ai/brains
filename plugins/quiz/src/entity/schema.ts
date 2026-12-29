import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";

type ResultSchema = z.ZodObject<
  {
    dimension: z.ZodString;
    title: z.ZodString;
    outcome: z.ZodString;
    outcomeTitle: z.ZodString;
    secondary: z.ZodOptional<z.ZodString>;
    secondaryTitle: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;
/** One dimension's result, as the taker was shown it, and the outcome
 * next to it when its dimension names one. */
const resultSchema: ResultSchema = z.strictObject({
  dimension: z.string(),
  title: z.string(),
  outcome: z.string(),
  outcomeTitle: z.string(),
  secondary: z.string().optional(),
  secondaryTitle: z.string().optional(),
});
type ScoreSchema = z.ZodObject<
  {
    title: z.ZodString;
    outcomes: z.ZodArray<
      z.ZodObject<{ title: z.ZodString; points: z.ZodNumber }, z.core.$strict>
    >;
  },
  z.core.$strict
>;
/** What every outcome of one dimension scored, behind the result shown:
 * the dimension and each outcome by the titles the taker would have seen. */
const scoreSchema: ScoreSchema = z.strictObject({
  title: z.string(),
  outcomes: z
    .array(z.strictObject({ title: z.string(), points: z.number().min(0) }))
    .max(50),
});
type ReadingSchema = z.ZodObject<
  {
    reading: z.ZodString;
    title: z.ZodString;
    of: z.ZodOptional<z.ZodString>;
    value: z.ZodOptional<z.ZodNumber>;
    band: z.ZodOptional<z.ZodString>;
    bandTitle: z.ZodOptional<z.ZodString>;
    line: z.ZodOptional<z.ZodString>;
    axes: z.ZodOptional<
      z.ZodArray<
        z.ZodObject<{ title: z.ZodString; value: z.ZodNumber }, z.core.$strict>
      >
    >;
  },
  z.core.$strict
>;
/** One reading taken from the results, in the words the taker would have
 * seen: its value and band, the line written for it, or, for a profile,
 * the dimension it profiles and its value on each axis. */
const readingSchema: ReadingSchema = z.strictObject({
  reading: z.string(),
  title: z.string(),
  of: z.string().optional(),
  value: z.number().optional(),
  band: z.string().optional(),
  bandTitle: z.string().optional(),
  line: z.string().optional(),
  axes: z
    .array(z.strictObject({ title: z.string(), value: z.number() }))
    .max(20)
    .optional(),
});
type AnswerSchema = z.ZodObject<
  {
    field: z.ZodString;
    label: z.ZodString;
    value: z.ZodUnion<[z.ZodString, z.ZodArray<z.ZodString>]>;
  },
  z.core.$strict
>;
/** One answer as the taker saw it: the question and what they gave or
 * chose, in words, never the option's value. */
const answerSchema: AnswerSchema = z.strictObject({
  field: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.array(z.string())]),
});

const statusSchema: z.ZodEnum<{ new: "new"; handled: "handled" }> = z.enum([
  "new",
  "handled",
]);
const notificationSchema: z.ZodEnum<{
  pending: "pending";
  sent: "sent";
  failed: "failed";
  none: "none";
}> = z.enum(["pending", "sent", "failed", "none"]);

type ReportStateSchema = z.ZodEnum<{
  pending: "pending";
  written: "written";
  sent: "sent";
  failed: "failed";
}>;
/** Where a result's report stands, for a quiz that asks for one: owed,
 * written with nobody to send it to, sent to its taker, or written and
 * refused by the mail. */
export const reportStateSchema: ReportStateSchema = z.enum([
  "pending",
  "written",
  "sent",
  "failed",
]);
export type QuizReportState = z.output<typeof reportStateSchema>;

/** A result whose quiz asks for no report states none. */
export const quizReportMachine: StateMachine<
  QuizReportState | "none",
  "owe" | "keep" | "send" | "refuse"
> = defineStateMachine({
  name: "quiz report",
  initial: ["none", "pending"],
  states: ["none", "pending", "written", "sent", "failed"],
  steps: {
    /** The owner asks for a report the result has none of, or the mail refused. */
    owe: { from: ["none", "failed"], to: "pending" },
    /** Written, for a taker who left no address. */
    keep: { from: ["pending"], to: "written" },
    send: { from: ["pending"], to: "sent" },
    refuse: { from: ["pending"], to: "failed" },
  },
});

/** Where a result's report stands. */
export function quizReportState({
  report,
}: {
  report?: QuizReportState | undefined;
}): QuizReportState | "none" {
  return report ?? "none";
}

type QuizResultFrontmatterSchema = z.ZodObject<
  {
    quiz: z.ZodString;
    quizTitle: z.ZodOptional<z.ZodString>;
    language: z.ZodOptional<z.ZodString>;
    receivedAt: z.ZodISODateTime;
    status: typeof statusSchema;
    notification: typeof notificationSchema;
    report: z.ZodOptional<ReportStateSchema>;
    name: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodEmail>;
    results: z.ZodArray<ResultSchema>;
    scores: z.ZodOptional<z.ZodArray<ScoreSchema>>;
    readings: z.ZodOptional<z.ZodArray<ReadingSchema>>;
    answers: z.ZodArray<AnswerSchema>;
    reportText: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;
/** A quiz result says itself what was asked and answered: a later edit to
 * the quiz never changes what an older result says. */
export const quizResultFrontmatterSchema: QuizResultFrontmatterSchema =
  z.strictObject({
    quiz: z.string().meta({ studioWidget: "provenance" }),
    /** The quiz's title as the taker saw it. A result written before it was
     * kept has none, and reads under the quiz's current title or its id. */
    quizTitle: z.string().optional().meta({ studioWidget: "provenance" }),
    language: z.string().optional().meta({ studioWidget: "provenance" }),
    receivedAt: z.iso.datetime().meta({ studioWidget: "provenance" }),
    status: statusSchema,
    notification: notificationSchema.meta({ studioWidget: "provenance" }),
    /** A result of a quiz that asks for no report has none. */
    report: reportStateSchema.optional().meta({ studioWidget: "provenance" }),
    name: z.string().max(200).optional().meta({ studioWidget: "provenance" }),
    email: z.email().max(254).optional().meta({ studioWidget: "provenance" }),
    results: z.array(resultSchema).max(20).meta({ studioWidget: "provenance" }),
    /** A result written before scores were kept has none. */
    scores: z
      .array(scoreSchema)
      .max(20)
      .optional()
      .meta({ studioWidget: "provenance" }),
    /** A result written before readings were kept, or of a quiz that takes
     * none, has none. */
    readings: z
      .array(readingSchema)
      .max(50)
      .optional()
      .meta({ studioWidget: "provenance" }),
    answers: z
      .array(answerSchema)
      .max(200)
      .meta({ studioWidget: "provenance" }),
    /** The report written from this result, as it was sent. */
    reportText: z.string().optional().meta({ studioWidget: "provenance" }),
  });
export type QuizResultFrontmatter = z.output<
  typeof quizResultFrontmatterSchema
>;

type QuizResultMetadataSchema = z.ZodObject<{
  title: z.ZodString;
  quiz: z.ZodString;
  receivedAt: z.ZodISODateTime;
  status: typeof statusSchema;
  notification: typeof notificationSchema;
  report: z.ZodOptional<ReportStateSchema>;
  contact: z.ZodBoolean;
}>;
export const quizResultMetadataSchema: QuizResultMetadataSchema = z.object({
  title: z.string(),
  quiz: z.string(),
  receivedAt: z.iso.datetime(),
  status: statusSchema,
  notification: notificationSchema,
  report: reportStateSchema.optional(),
  /** Whether the taker left an email to be answered at. */
  contact: z.boolean(),
});
export type QuizResultMetadata = z.output<typeof quizResultMetadataSchema>;

export const quizResultSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"quiz-result">;
    visibility: z.ZodLiteral<"restricted">;
    metadata: QuizResultMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("quiz-result"),
  visibility: z.literal("restricted"),
  metadata: quizResultMetadataSchema,
});
export type QuizResult = z.output<typeof quizResultSchema>;
