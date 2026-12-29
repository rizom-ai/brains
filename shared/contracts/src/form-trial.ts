import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * A form scored as the site scores it, for an editor's trial: a draft of a
 * form, as it would be saved, and the answers chosen for it. Nothing is
 * stored or sent.
 */
export const formTrialRequestSchema: z.ZodObject<
  {
    form: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    answers: z.ZodRecord<
      z.ZodString,
      z.ZodUnion<[z.ZodString, z.ZodArray<z.ZodString>]>
    >;
  },
  z.core.$strict
> = z.strictObject({
  form: z.record(z.string(), z.unknown()),
  answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
});

type ScoreSchema = z.ZodObject<
  { dimension: z.ZodString; outcome: z.ZodString; points: z.ZodNumber },
  z.core.$strict
>;
const scoreSchema: ScoreSchema = z.strictObject({
  dimension: z.string(),
  outcome: z.string(),
  points: z.number(),
});

type ResultSchema = z.ZodObject<
  {
    dimension: z.ZodString;
    outcome: z.ZodString;
    secondary: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;
const resultSchema: ResultSchema = z.strictObject({
  dimension: z.string(),
  outcome: z.string(),
  secondary: z.string().optional(),
});

type ReadingSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<
      {
        kind: z.ZodLiteral<"similarity">;
        reading: z.ZodString;
        value: z.ZodNumber;
        band: z.ZodOptional<z.ZodString>;
      },
      z.core.$strict
    >,
    z.ZodObject<
      {
        kind: z.ZodLiteral<"lookup">;
        reading: z.ZodString;
        row: z.ZodString;
        column: z.ZodString;
        value: z.ZodNumber;
        band: z.ZodOptional<z.ZodString>;
        line: z.ZodOptional<z.ZodString>;
      },
      z.core.$strict
    >,
    z.ZodObject<
      {
        kind: z.ZodLiteral<"profile">;
        reading: z.ZodString;
        dimension: z.ZodString;
        axes: z.ZodRecord<z.ZodString, z.ZodNumber>;
      },
      z.core.$strict
    >,
  ]
>;
const readingSchema: ReadingSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("similarity"),
    reading: z.string(),
    value: z.number(),
    band: z.string().optional(),
  }),
  z.strictObject({
    kind: z.literal("lookup"),
    reading: z.string(),
    row: z.string(),
    column: z.string(),
    value: z.number(),
    band: z.string().optional(),
    line: z.string().optional(),
  }),
  z.strictObject({
    kind: z.literal("profile"),
    reading: z.string(),
    dimension: z.string(),
    axes: z.record(z.string(), z.number()),
  }),
]);

/** What the answers scored: every type's points, each part's result and
 * the readings taken from them. */
export const formTrialScoredSchema: z.ZodObject<
  {
    status: z.ZodLiteral<"scored">;
    scores: z.ZodArray<typeof scoreSchema>;
    results: z.ZodArray<typeof resultSchema>;
    readings: z.ZodArray<typeof readingSchema>;
  },
  z.core.$strict
> = z.strictObject({
  status: z.literal("scored"),
  scores: z.array(scoreSchema),
  results: z.array(resultSchema),
  readings: z.array(readingSchema),
});

export const formTrialResponseSchema: z.ZodDiscriminatedUnion<
  [
    typeof formTrialScoredSchema,
    z.ZodObject<
      {
        status: z.ZodLiteral<"invalid">;
        issues: z.ZodArray<
          z.ZodObject<{
            path: z.ZodArray<z.ZodUnion<[z.ZodString, z.ZodNumber]>>;
            message: z.ZodString;
          }>
        >;
      },
      z.core.$strict
    >,
    z.ZodObject<{ status: z.ZodLiteral<"elsewhere"> }, z.core.$strict>,
  ]
> = z.discriminatedUnion("status", [
  formTrialScoredSchema,
  // The draft is not a form the site could run; the save names the same.
  z.strictObject({
    status: z.literal("invalid"),
    issues: z.array(
      z.object({
        path: z.array(z.union([z.string(), z.number()])),
        message: z.string(),
      }),
    ),
  }),
  // The form's submissions go to a type another package serves.
  z.strictObject({ status: z.literal("elsewhere") }),
]);

export type FormTrialRequest = z.output<typeof formTrialRequestSchema>;
export type FormTrialResponse = z.output<typeof formTrialResponseSchema>;
export type FormTrialScored = z.output<typeof formTrialScoredSchema>;

/**
 * Score a draft form's answers as the site would. Every forms package
 * hears it; the one that serves the form's target answers with the
 * scores, the others with `elsewhere`.
 */
export const formTrialContract: BusContract<
  typeof formTrialRequestSchema,
  typeof formTrialResponseSchema,
  "collect"
> = defineBusContract({
  channel: "forms:trial",
  request: formTrialRequestSchema,
  response: formTrialResponseSchema,
  delivery: "collect",
});
