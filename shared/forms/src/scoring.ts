import { z } from "@brains/utils/zod";
import {
  fieldIdSchema,
  labelSchema,
  shownCopySchema,
  shownLabelSchema,
  slugSchema,
} from "./parts";

type Grid<C extends z.ZodType> = z.ZodRecord<
  z.ZodString,
  z.ZodRecord<z.ZodString, C>
>;
/** Values by row and column, each an outcome id or an axis id. */
function grid<C extends z.ZodType>(cell: C): Grid<C> {
  return z.record(slugSchema, z.record(slugSchema, cell));
}

type FormOutcomeSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;
const outcomeSchema: FormOutcomeSchema = z.strictObject({
  id: slugSchema,
  title: shownLabelSchema,
  body: shownCopySchema.optional(),
});

type Ratio = z.ZodOptional<z.ZodNumber>;
type FormDimensionSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    tieBreaker: z.ZodOptional<z.ZodString>;
    secondaryRatio: Ratio;
    minShare: Ratio;
    default: z.ZodOptional<z.ZodString>;
    outcomes: z.ZodArray<FormOutcomeSchema>;
  },
  z.core.$strict
>;
/** One thing a scored form measures, and the outcomes its options count
 * towards. Its highest-scoring outcome is its result. */
const dimensionSchema: FormDimensionSchema = z.strictObject({
  id: slugSchema,
  title: shownLabelSchema,
  /** The question whose points decide a tie, before the order outcomes are
   * listed in. */
  tieBreaker: fieldIdSchema.optional(),
  /** A second outcome is named beside the result when it scores at least
   * this ratio of the top. */
  secondaryRatio: z.number().gt(0).max(1).optional(),
  /** The result needs at least this share of the dimension's points; below
   * it the dimension has no clear result. */
  minShare: z.number().gt(0).max(1).optional(),
  /** The result when no answer counted towards the dimension. */
  default: slugSchema.optional(),
  outcomes: z
    .array(outcomeSchema)
    .min(1)
    .max(50)
    .meta({ translationKey: "id" }),
});

type FormTableSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    cells: Grid<z.ZodNumber>;
  },
  z.core.$strict
>;
/** A number for each pair of outcomes, such as how far apart they are. */
const tableSchema: FormTableSchema = z.strictObject({
  id: slugSchema,
  title: labelSchema,
  cells: grid(z.number()),
});

type FormBandSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    min: z.ZodNumber;
  },
  z.core.$strict
>;
/** A named range of a reading's value: the first band, as listed, whose
 * minimum the value reaches. */
const bandSchema: FormBandSchema = z.strictObject({
  id: slugSchema,
  title: shownLabelSchema,
  min: z.number(),
});
type Bands = z.ZodOptional<z.ZodArray<FormBandSchema>>;
const bandsSchema: Bands = z
  .array(bandSchema)
  .max(20)
  .meta({ translationKey: "id" })
  .optional();

type FormSimilaritySchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    kind: z.ZodLiteral<"similarity">;
    compare: z.ZodString;
    with: z.ZodString;
    bands: Bands;
    unclear: z.ZodOptional<
      z.ZodObject<{ id: z.ZodString; title: z.ZodString }, z.core.$strict>
    >;
  },
  z.core.$strict
>;
/** How alike two dimensions with the same outcomes scored, from 0 to 100:
 * the cosine of their shares. */
const similaritySchema: FormSimilaritySchema = z.strictObject({
  kind: z.literal("similarity"),
  id: slugSchema,
  title: shownLabelSchema,
  compare: slugSchema,
  with: slugSchema,
  bands: bandsSchema,
  /** The band when either dimension has no clear result. */
  unclear: z
    .strictObject({ id: slugSchema, title: shownLabelSchema })
    .optional(),
});

type FormLookupSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    kind: z.ZodLiteral<"lookup">;
    rows: z.ZodString;
    columns: z.ZodString;
    table: z.ZodString;
    bands: Bands;
    lines: z.ZodOptional<Grid<z.ZodString>>;
  },
  z.core.$strict
>;
/** The table's value for two dimensions' results, and the line written for
 * that pair. */
const lookupSchema: FormLookupSchema = z.strictObject({
  kind: z.literal("lookup"),
  id: slugSchema,
  title: shownLabelSchema,
  rows: slugSchema,
  columns: slugSchema,
  table: slugSchema,
  bands: bandsSchema,
  lines: grid(shownCopySchema).optional(),
});

type FormProfileSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    kind: z.ZodLiteral<"profile">;
    of: z.ZodArray<z.ZodString>;
    axes: z.ZodArray<
      z.ZodObject<{ id: z.ZodString; title: z.ZodString }, z.core.$strict>
    >;
    values: Grid<z.ZodNumber>;
  },
  z.core.$strict
>;
/** Each dimension's standing on a set of axes: every outcome's values,
 * weighed by its share of the dimension's points. */
const profileSchema: FormProfileSchema = z.strictObject({
  kind: z.literal("profile"),
  id: slugSchema,
  title: shownLabelSchema,
  of: z.array(slugSchema).min(1).max(10),
  axes: z
    .array(z.strictObject({ id: slugSchema, title: shownLabelSchema }))
    .min(1)
    .max(20)
    .meta({ translationKey: "id" }),
  values: grid(z.number()),
});

type FormReadingSchema = z.ZodDiscriminatedUnion<
  [FormSimilaritySchema, FormLookupSchema, FormProfileSchema],
  "kind"
>;
const readingSchema: FormReadingSchema = z.discriminatedUnion("kind", [
  similaritySchema,
  lookupSchema,
  profileSchema,
]);

export type FormScoringSchema = z.ZodObject<
  {
    dimensions: z.ZodArray<FormDimensionSchema>;
    tables: z.ZodOptional<z.ZodArray<FormTableSchema>>;
    readings: z.ZodOptional<z.ZodArray<FormReadingSchema>>;
  },
  z.core.$strict
>;
/** What a scored form measures: dimensions, each with the outcomes its
 * options count towards, so one submission can have several results; and
 * the readings taken from them. */
export const scoringSchema: FormScoringSchema = z.strictObject({
  dimensions: z
    .array(dimensionSchema)
    .min(1)
    .max(20)
    .meta({ translationKey: "id" }),
  tables: z.array(tableSchema).max(10).optional(),
  readings: z
    .array(readingSchema)
    .max(20)
    .meta({ translationKey: "id" })
    .optional(),
});

export type FormScoring = z.output<FormScoringSchema>;
export type FormDimension = z.output<FormDimensionSchema>;
export type FormOutcome = z.output<FormOutcomeSchema>;
export type FormReadingDefinition = z.output<FormReadingSchema>;
export type FormBand = z.output<FormBandSchema>;

/** Why a form's scoring does not hold together, given the questions it
 * asks; nothing when it does. */
export function scoringIssues(
  scoring: FormScoring,
  questions: ReadonlySet<string>,
): string[] {
  const dimensions = new Map(
    scoring.dimensions.map((dimension) => [
      dimension.id,
      dimension.outcomes.map((outcome) => outcome.id),
    ]),
  );
  const tables = new Map(
    (scoring.tables ?? []).map((table) => [table.id, table.cells]),
  );
  const readings = scoring.readings ?? [];
  const outcomesOf = (id: string): string[] => dimensions.get(id) ?? [];
  const unknown = (reading: string, id: string): string[] =>
    dimensions.has(id)
      ? []
      : [`"${reading}" reads a dimension "${id}" the form does not score`];
  const sameOutcomes = (a: string, b: string): boolean =>
    outcomesOf(a).join() === outcomesOf(b).join();
  const unique = (ids: string[], message: string): string[] =>
    new Set(ids).size === ids.length ? [] : [message];
  return [
    ...unique(
      scoring.dimensions.map((d) => d.id),
      "Each dimension needs its own id",
    ),
    ...scoring.dimensions.flatMap((dimension) => [
      ...unique(
        outcomesOf(dimension.id),
        `Each outcome of "${dimension.id}" needs its own id`,
      ),
      ...(dimension.tieBreaker && !questions.has(dimension.tieBreaker)
        ? [
            `"${dimension.id}" breaks ties by "${dimension.tieBreaker}", which the form does not ask`,
          ]
        : []),
      ...(dimension.default &&
      !outcomesOf(dimension.id).includes(dimension.default)
        ? [
            `"${dimension.id}" defaults to "${dimension.default}", which it does not have`,
          ]
        : []),
    ]),
    ...unique(
      (scoring.tables ?? []).map((t) => t.id),
      "Each table needs its own id",
    ),
    ...unique(
      readings.map((r) => r.id),
      "Each reading needs its own id",
    ),
    ...readings.flatMap((reading): string[] => {
      const bands = reading.kind === "profile" ? [] : (reading.bands ?? []);
      const banded = unique(
        bands.map((band) => band.id),
        `Each band of "${reading.id}" needs its own id`,
      );
      switch (reading.kind) {
        case "similarity": {
          const missing = [
            ...unknown(reading.id, reading.compare),
            ...unknown(reading.id, reading.with),
          ];
          if (missing.length > 0) return [...missing, ...banded];
          return [
            ...banded,
            ...(sameOutcomes(reading.compare, reading.with)
              ? []
              : [
                  `"${reading.id}" compares "${reading.compare}" and "${reading.with}", which do not have the same outcomes`,
                ]),
          ];
        }
        case "lookup": {
          const missing = [
            ...unknown(reading.id, reading.rows),
            ...unknown(reading.id, reading.columns),
          ];
          const cells = tables.get(reading.table);
          if (!cells)
            missing.push(
              `"${reading.id}" looks up a table "${reading.table}" the form does not have`,
            );
          if (missing.length > 0) return [...missing, ...banded];
          const rows = outcomesOf(reading.rows);
          const columns = outcomesOf(reading.columns);
          const pairs = rows.flatMap((row) =>
            columns.map((column) => [row, column] as const),
          );
          return [
            ...banded,
            ...pairs.flatMap(([row, column]) =>
              cells?.[row]?.[column] === undefined
                ? [
                    `"${reading.id}" needs "${reading.table}" to have a value for "${row}/${column}"`,
                  ]
                : [],
            ),
            ...Object.entries(reading.lines ?? {}).flatMap(([row, line]) =>
              Object.keys(line).flatMap((column) =>
                rows.includes(row) && columns.includes(column)
                  ? []
                  : [
                      `"${reading.id}" has a line for "${row}/${column}", which "${reading.rows}" and "${reading.columns}" do not have`,
                    ],
              ),
            ),
          ];
        }
        case "profile": {
          const missing = reading.of.flatMap((id) => unknown(reading.id, id));
          if (missing.length > 0) return missing;
          const axes = reading.axes.map((axis) => axis.id);
          const outcomes = [...new Set(reading.of.flatMap(outcomesOf))];
          return [
            ...unique(axes, `Each axis of "${reading.id}" needs its own id`),
            ...outcomes.flatMap((outcome) => {
              const values = reading.values[outcome];
              return values && axes.every((axis) => values[axis] !== undefined)
                ? []
                : [`"${reading.id}" needs values for "${outcome}"`];
            }),
          ];
        }
      }
    }),
  ];
}

/** The words one translation gives a form's readings. */
export interface FormReadingWords {
  title?: string | undefined;
  unclear?: string | undefined;
  bands?: Record<string, string> | undefined;
  axes?: Record<string, string> | undefined;
  lines?: Record<string, Record<string, string>> | undefined;
}

/** What a translation's readings name that the form's readings do not have. */
export function readingWordsIssues(
  scoring: FormScoring | undefined,
  words: Record<string, FormReadingWords>,
): string[] {
  const outcomesOf = (id: string): string[] =>
    scoring?.dimensions
      .find((dimension) => dimension.id === id)
      ?.outcomes.map((outcome) => outcome.id) ?? [];
  return Object.entries(words).flatMap(([id, given]) => {
    const reading = scoring?.readings?.find((candidate) => candidate.id === id);
    if (!reading)
      return [`It translates a reading "${id}" the form does not take`];
    const bands =
      reading.kind === "profile"
        ? []
        : (reading.bands ?? []).map((band) => band.id);
    const axes =
      reading.kind === "profile" ? reading.axes.map((axis) => axis.id) : [];
    const pairs = Object.entries(given.lines ?? {}).flatMap(([row, line]) =>
      Object.keys(line).map((column) => [row, column] as const),
    );
    return [
      ...Object.keys(given.bands ?? {})
        .filter((band) => !bands.includes(band))
        .map(
          (band) =>
            `It translates a band "${id}/${band}" the form does not have`,
        ),
      ...(given.unclear !== undefined &&
      !(reading.kind === "similarity" && reading.unclear)
        ? [`It translates an unclear band the reading "${id}" does not have`]
        : []),
      ...Object.keys(given.axes ?? {})
        .filter((axis) => !axes.includes(axis))
        .map(
          (axis) =>
            `It translates an axis "${id}/${axis}" the form does not have`,
        ),
      ...pairs
        .filter(
          ([row, column]) =>
            reading.kind !== "lookup" ||
            !outcomesOf(reading.rows).includes(row) ||
            !outcomesOf(reading.columns).includes(column),
        )
        .map(
          ([row, column]) =>
            `It translates a line "${id}/${row}/${column}" the form does not have`,
        ),
    ];
  });
}
