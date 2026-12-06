import { z } from "@brains/utils/zod";
import { typeName } from "./form-editor-kit";
import { partsOf } from "./form-model";
import { listOf, questionsOf, withOption } from "./form-questions";

/**
 * A form's points per answer as a sheet, and a filled-in sheet as the
 * changes it makes (docs/plans/form-from-files.md). Each row and column
 * carries its key beside the names a person reads, so the sheet matches
 * the form whatever is renamed or reordered; a sheet that does not fit is
 * refused whole, saying where.
 */

/** One change to a form's table: a cell, keyed by its row and column, from
 * the value the form holds to the one proposed. */
export const formChangeSchema: z.ZodObject<{
  table: z.ZodLiteral<"points">;
  row: z.ZodString;
  column: z.ZodString;
  from: z.ZodNumber;
  to: z.ZodNumber;
}> = z.object({
  table: z.literal("points"),
  /** The answer: `<question id>/<answer value>`. */
  row: z.string(),
  /** The type: `<part id>/<type id>`. */
  column: z.string(),
  from: z.number(),
  to: z.number(),
});

export type FormChange = z.output<typeof formChangeSchema>;

type Stored = Record<string, unknown>;

interface Answer {
  key: string;
  question: string;
  answer: string;
  points: Map<string, number>;
}

interface TypeColumn {
  key: string;
  /** Its heading in the sheet, its key in brackets. */
  name: string;
  /** What a person calls it. */
  label: string;
}

function answersOf(draft: Stored): Answer[] {
  return questionsOf(draft).flatMap((step) =>
    step.fields.flatMap((question) =>
      (question.options ?? []).map((option) => ({
        key: `${question.id}/${option.value}`,
        question: question.label,
        answer: option.label,
        points: new Map(
          option.scores.map((score) => [
            `${score.dimension}/${score.outcome}`,
            score.weight,
          ]),
        ),
      })),
    ),
  );
}

function columnsOf(draft: Stored): TypeColumn[] {
  return partsOf(draft).flatMap((part) =>
    part.outcomes.map((outcome) => {
      const key = `${part.id}/${outcome.id}`;
      const partName = part.title === "" ? typeName(part.id) : part.title;
      const type = outcome.title === "" ? typeName(outcome.id) : outcome.title;
      return {
        key,
        name: `${partName}: ${type} [${key}]`,
        label: `${partName}: ${type}`,
      };
    }),
  );
}

/** The points sheet: a row per answer, a column per type, today's points;
 * none is an empty cell. */
export function pointsSheet(draft: Stored): string[][] {
  const columns = columnsOf(draft);
  return [
    ["key", "Question", "Answer", ...columns.map((column) => column.name)],
    ...answersOf(draft).map((answer) => [
      answer.key,
      answer.question,
      answer.answer,
      ...columns.map((column) => {
        const points = answer.points.get(column.key);
        return points === undefined ? "" : String(points);
      }),
    ]),
  ];
}

const KEY_IN_BRACKETS = /\[([^\]]+)\]\s*$/;

/** A cell's points: none for an empty cell, a decimal comma read as a
 * point; undefined when it is no number. */
function pointsIn(cell: string): number | undefined {
  const typed = cell.trim().replace(",", ".");
  if (typed === "") return 0;
  const value = Number(typed);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * The changes a filled-in points sheet makes: one per cell that differs
 * from the form. A sheet whose keys do not match the form, or with a cell
 * that holds no number, gives no changes, only what is wrong.
 */
export function pointsChanges(
  draft: Stored,
  rows: readonly (readonly string[])[],
): { changes: FormChange[]; refusals: string[] } {
  const [head = [], ...body] = rows;
  if (head[0]?.trim().toLowerCase() !== "key")
    return {
      changes: [],
      refusals: [
        'This is not a points sheet: its first column should be "key". Download the points sheet and fill that in.',
      ],
    };
  const columns = columnsOf(draft);
  const known = new Set(columns.map((column) => column.key));
  const answers = answersOf(draft);
  const keyed = head.map((name, index) => ({
    name,
    index,
    key: KEY_IN_BRACKETS.exec(name)?.[1]?.trim(),
  }));
  // The key, question and answer columns, and any other unkeyed text, are
  // for reading; a column that names a type must name one of the form's.
  const named = new Set(["key", "question", "answer"]);
  const columnRefusals = keyed.slice(1).flatMap((column) => {
    if (column.key === undefined)
      return named.has(column.name.trim().toLowerCase())
        ? []
        : [
            `Column "${column.name}" has no key in brackets, so it is not a type of this form.`,
          ];
    return known.has(column.key)
      ? []
      : [`Column "${column.name}" is not a type of this form.`];
  });
  const sheetKeys = new Set(keyed.flatMap((column) => column.key ?? []));
  const missingColumns = columns
    .filter((column) => !sheetKeys.has(column.key))
    .map((column) => `Column "${column.name}" is missing.`);
  const answerByKey = new Map(answers.map((answer) => [answer.key, answer]));
  const rowKeys = body.map((row) => row[0]?.trim() ?? "");
  const rowRefusals = rowKeys.flatMap((key, index) =>
    answerByKey.has(key)
      ? rowKeys.indexOf(key) === index
        ? []
        : [`Row "${key}" comes twice.`]
      : [`Row "${key}" is not an answer of this form.`],
  );
  const missingRows = answers
    .filter((answer) => !rowKeys.includes(answer.key))
    .map(
      (answer) =>
        `Row "${answer.key}" (${answer.question}: ${answer.answer}) is missing.`,
    );
  const typeColumns = keyed.filter(
    (column): column is typeof column & { key: string } =>
      column.key !== undefined && known.has(column.key),
  );
  const cells = body.flatMap((row) => {
    const answer = answerByKey.get(row[0]?.trim() ?? "");
    if (!answer) return [];
    return typeColumns.map((column) => {
      const cell = row[column.index] ?? "";
      return { answer, column, cell, to: pointsIn(cell) };
    });
  });
  const cellRefusals = cells
    .filter((cell) => cell.to === undefined)
    .map(
      (cell) =>
        `Row "${cell.answer.key}", column "${cell.column.name}": "${cell.cell.trim()}" is not a number.`,
    );
  const refusals = [
    ...columnRefusals,
    ...missingColumns,
    ...rowRefusals,
    ...missingRows,
    ...cellRefusals,
  ];
  if (refusals.length > 0) return { changes: [], refusals };
  const changes = cells.flatMap((cell): FormChange[] => {
    const from = cell.answer.points.get(cell.column.key) ?? 0;
    const to = cell.to ?? from;
    return from === to
      ? []
      : [
          {
            table: "points",
            row: cell.answer.key,
            column: cell.column.key,
            from,
            to,
          },
        ];
  });
  return { changes, refusals: [] };
}

/** The form's steps with the changes applied: points set, added where an
 * answer had none for the type, removed where they become none. */
export function applyChanges(
  steps: unknown,
  changes: readonly FormChange[],
): Stored[] {
  return changes.reduce<Stored[]>((current, change) => {
    const [question = "", value = ""] = change.row.split("/");
    const [dimension = "", outcome = ""] = change.column.split("/");
    const stepId = listOf(current).find((step) =>
      listOf(step["fields"]).some((field) => field["id"] === question),
    )?.["id"];
    if (typeof stepId !== "string") return current;
    return withOption(current, stepId, question, value, (option) => {
      const scores = listOf(option["scores"]);
      const at = scores.findIndex(
        (score) =>
          score["dimension"] === dimension && score["outcome"] === outcome,
      );
      const kept =
        at === -1
          ? scores
          : scores.filter((_, index) => index !== at || change.to !== 0);
      const set =
        at === -1
          ? change.to === 0
            ? kept
            : [...kept, { dimension, outcome, weight: change.to }]
          : kept.map((score, index) =>
              index === at ? { ...score, weight: change.to } : score,
            );
      return { ...option, scores: set };
    });
  }, listOf(steps));
}

/** A change in words: the answer it is on and the type it counts for. */
export function describeChange(
  draft: Stored,
  change: FormChange,
): { where: string; what: string } {
  const answer = answersOf(draft).find((entry) => entry.key === change.row);
  const column = columnsOf(draft).find((entry) => entry.key === change.column);
  return {
    where: answer ? `${answer.question} · ${answer.answer}` : change.row,
    what: column?.label ?? change.column,
  };
}
