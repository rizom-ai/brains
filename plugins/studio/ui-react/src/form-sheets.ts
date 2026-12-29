import { isRecord } from "@brains/utils/is-record";
import { textAt, type TranslationPath } from "@brains/utils/translation-path";
import { z } from "@brains/utils/zod";
import {
  isDistances,
  tableAxes,
  tableCellsOf,
  withCell,
} from "./form-comparisons";
import { formatLabel } from "@brains/utils/string-utils";
import {
  lineOf,
  partsOf,
  readingsOf,
  scoringOf,
  withOutcome,
  type FormType,
} from "./form-model";
import { listOf, questionsOf, withOption } from "./form-questions";

/**
 * A form's tables as sheets to fill in elsewhere, and filled-in sheets as
 * the changes they make (docs/plans/form-from-files.md): each answer's
 * points, a comparison's lines, the result texts and a table's values. Each
 * row and column carries its key beside the names a person reads, so a
 * sheet matches the form whatever is renamed or reordered; one that does
 * not fit is refused whole, saying where. Lines and texts are read and
 * written in the language the editor is showing.
 */

type Stored = Record<string, unknown>;

const cellOf = {
  row: z.string(),
  column: z.string(),
};

/** One change to a form's table: a cell, keyed by its row and column, from
 * what the form holds to what is proposed. */
export const formChangeSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      table: z.ZodLiteral<"points">;
      row: z.ZodString;
      column: z.ZodString;
      from: z.ZodNumber;
      to: z.ZodNumber;
    }>,
    z.ZodObject<{
      table: z.ZodLiteral<"lines">;
      reading: z.ZodString;
      row: z.ZodString;
      column: z.ZodString;
      from: z.ZodString;
      to: z.ZodString;
    }>,
    z.ZodObject<{
      table: z.ZodLiteral<"texts">;
      row: z.ZodString;
      column: z.ZodString;
      from: z.ZodString;
      to: z.ZodString;
    }>,
    z.ZodObject<{
      table: z.ZodLiteral<"values">;
      tableId: z.ZodString;
      row: z.ZodString;
      column: z.ZodString;
      from: z.ZodOptional<z.ZodNumber>;
      to: z.ZodOptional<z.ZodNumber>;
    }>,
  ]
> = z.discriminatedUnion("table", [
  /** An answer's points for a type: row `<question>/<answer>`, column
   * `<part>/<type>`; none is 0. */
  z.object({
    table: z.literal("points"),
    ...cellOf,
    from: z.number(),
    to: z.number(),
  }),
  /** A comparison's line for a pair of types: row and column are types. */
  z.object({
    table: z.literal("lines"),
    reading: z.string(),
    ...cellOf,
    from: z.string(),
    to: z.string(),
  }),
  /** A type's result text: row `<part>/<type>`, column `text`. */
  z.object({
    table: z.literal("texts"),
    ...cellOf,
    from: z.string(),
    to: z.string(),
  }),
  /** A table's value for a pair of types; none is an empty cell. */
  z.object({
    table: z.literal("values"),
    tableId: z.string(),
    ...cellOf,
    from: z.number().optional(),
    to: z.number().optional(),
  }),
]);

export type FormChange = z.output<typeof formChangeSchema>;

/** One row of a sheet: its key, the names a person reads, its cells. */
export interface SheetRow {
  key: string;
  labels: string[];
  cells: Record<string, string>;
}

/** One column of cells: its key, and what a person calls it. */
export interface SheetColumn {
  key: string;
  label: string;
}

/** A table of a form as a sheet. */
export interface Sheet {
  /** What it holds, as a person says it: "points", "lines". */
  noun: string;
  /** The headings of the columns a person reads, after the key. */
  labels: string[];
  rows: SheetRow[];
  columns: SheetColumn[];
  /** What a cell holds: points (none is 0), a number or nothing, a text. */
  cell: "points" | "number" | "text";
  /** A table of distances: each pair holds one value both ways. */
  distances?: boolean;
  /** The change a cell makes, from what the form holds to the sheet's. */
  change: (row: string, column: string, from: string, to: string) => FormChange;
}

const name = (title: string, id: string): string =>
  title === "" ? formatLabel(id) : title;

// The points per answer.

export function pointsSheetOf(draft: Stored): Sheet {
  const columns = partsOf(draft).flatMap((part) =>
    part.outcomes.map((outcome) => ({
      key: `${part.id}/${outcome.id}`,
      label: `${name(part.title, part.id)}: ${name(outcome.title, outcome.id)}`,
    })),
  );
  const rows = questionsOf(draft).flatMap((step) =>
    step.fields.flatMap((question) =>
      (question.options ?? []).map((option) => ({
        key: `${question.id}/${option.value}`,
        labels: [question.label, option.label],
        cells: Object.fromEntries(
          option.scores.map((score) => [
            `${score.dimension}/${score.outcome}`,
            String(score.weight),
          ]),
        ),
      })),
    ),
  );
  return {
    noun: "points",
    labels: ["Question", "Answer"],
    rows,
    columns,
    cell: "points",
    change: (row, column, from, to) => ({
      table: "points",
      row,
      column,
      from: pointsIn(from) ?? 0,
      to: pointsIn(to) ?? 0,
    }),
  };
}

// A comparison's lines, in the language shown.

const linePath = (
  reading: string,
  row: string,
  column: string,
): TranslationPath => [
  "scoring",
  "readings",
  { key: "id", value: reading },
  "lines",
  row,
  column,
];

export function linesSheetOf(
  draft: Stored,
  readingId: string,
  version?: Stored,
): Sheet {
  const reading =
    readingsOf(draft).find((candidate) => candidate["id"] === readingId) ?? {};
  const parts = partsOf(draft);
  const typesOf = (partId: unknown): FormType[] =>
    parts.find((part) => part.id === partId)?.outcomes ?? [];
  const rowsPart = parts.find((part) => part.id === reading["rows"]);
  const columns = typesOf(reading["columns"]);
  return {
    noun: "lines",
    labels: [rowsPart ? name(rowsPart.title, rowsPart.id) : "Row"],
    rows: typesOf(reading["rows"]).map((row) => ({
      key: row.id,
      labels: [name(row.title, row.id)],
      cells: Object.fromEntries(
        columns.map((column) => [
          column.id,
          version
            ? (textAt(version, linePath(readingId, row.id, column.id)) ?? "")
            : lineOf(reading, row.id, column.id),
        ]),
      ),
    })),
    columns: columns.map((column) => ({
      key: column.id,
      label: name(column.title, column.id),
    })),
    cell: "text",
    change: (row, column, from, to) => ({
      table: "lines",
      reading: readingId,
      row,
      column,
      from,
      to,
    }),
  };
}

// Each type's result text, in the language shown.

const textPath = (part: string, type: string): TranslationPath => [
  "scoring",
  "dimensions",
  { key: "id", value: part },
  "outcomes",
  { key: "id", value: type },
  "body",
];

export function textsSheetOf(draft: Stored, version?: Stored): Sheet {
  return {
    noun: "result texts",
    labels: ["Part", "Type"],
    rows: partsOf(draft).flatMap((part) =>
      part.outcomes.map((outcome) => ({
        key: `${part.id}/${outcome.id}`,
        labels: [name(part.title, part.id), name(outcome.title, outcome.id)],
        cells: {
          text: version
            ? (textAt(version, textPath(part.id, outcome.id)) ?? "")
            : outcome.body,
        },
      })),
    ),
    columns: [{ key: "text", label: "Text" }],
    cell: "text",
    change: (row, column, from, to) => ({
      table: "texts",
      row,
      column,
      from,
      to,
    }),
  };
}

// A table's values.

export function valuesSheetOf(draft: Stored, tableId: string): Sheet {
  const { rows, columns } = tableAxes(draft, tableId);
  const cells = tableCellsOf(draft, tableId);
  return {
    noun: "values",
    labels: ["Type"],
    rows: rows.map((row) => ({
      key: row.id,
      labels: [name(row.title, row.id)],
      cells: Object.fromEntries(
        Object.entries(cells[row.id] ?? {}).map(([column, value]) => [
          column,
          String(value),
        ]),
      ),
    })),
    columns: columns.map((column) => ({
      key: column.id,
      label: name(column.title, column.id),
    })),
    cell: "number",
    distances: isDistances(cells, rows, columns),
    change: (row, column, from, to): FormChange => {
      const before = numberIn(from);
      const after = numberIn(to);
      return {
        table: "values",
        tableId,
        row,
        column,
        ...(before !== undefined && { from: before }),
        ...(after !== undefined && { to: after }),
      };
    },
  };
}

/** A cell's number; none for an empty cell or one that is no number. */
function numberIn(cell: string): number | undefined {
  const typed = cell.trim().replace(",", ".");
  if (typed === "") return undefined;
  const value = Number(typed);
  return Number.isFinite(value) ? value : undefined;
}

/** A cell's points: none for an empty cell, a decimal comma read as a
 * point; undefined when it is no number. */
function pointsIn(cell: string): number | undefined {
  const typed = cell.trim().replace(",", ".");
  if (typed === "") return 0;
  const value = Number(typed);
  return Number.isFinite(value) ? value : undefined;
}

/** A cell as the form compares it: points with none as 0, a number with
 * none as empty, a text with its line ends made one kind. */
function compared(sheet: Sheet, cell: string): string {
  if (sheet.cell === "points") return String(pointsIn(cell) ?? cell);
  if (sheet.cell === "number") {
    const value = numberIn(cell);
    return value === undefined ? cell.trim() : String(value);
  }
  return cell.replace(/\r\n?/g, "\n").trim();
}

function isValid(sheet: Sheet, cell: string): boolean {
  if (sheet.cell === "text") return true;
  const typed = cell.trim();
  return typed === "" || numberIn(typed) !== undefined;
}

const KEY_IN_BRACKETS = /\[([^\]]+)\]\s*$/;

const heading = (column: SheetColumn): string =>
  `${column.label} [${column.key}]`;

/** A sheet as rows of cells: the headings, then a row per row of the form. */
export function sheetRows(sheet: Sheet): string[][] {
  return [
    ["key", ...sheet.labels, ...sheet.columns.map(heading)],
    ...sheet.rows.map((row) => [
      row.key,
      ...row.labels,
      ...sheet.columns.map((column) => row.cells[column.key] ?? ""),
    ]),
  ];
}

/**
 * The changes a filled-in sheet makes: one per cell that differs from the
 * form. A sheet whose keys do not match the form, with a cell of the wrong
 * kind, or with a distance that differs both ways, gives no changes, only
 * what is wrong.
 */
export function sheetChanges(
  sheet: Sheet,
  rows: readonly (readonly string[])[],
): { changes: FormChange[]; refusals: string[] } {
  const [head = [], ...body] = rows;
  if (head[0]?.trim().toLowerCase() !== "key")
    return {
      changes: [],
      refusals: [
        `This is not a sheet of ${sheet.noun}: its first column should be "key". Download the sheet and fill that in.`,
      ],
    };
  const known = new Set(sheet.columns.map((column) => column.key));
  const keyed = head.map((title, index) => ({
    title,
    index,
    key: KEY_IN_BRACKETS.exec(title)?.[1]?.trim(),
  }));
  // The key and the names are for reading; a column that holds cells must
  // be one of the sheet's.
  const read = new Set(
    ["key", ...sheet.labels].map((label) => label.toLowerCase()),
  );
  const columnRefusals = keyed.slice(1).flatMap((column) => {
    if (column.key === undefined)
      return read.has(column.title.trim().toLowerCase())
        ? []
        : [
            `Column "${column.title}" has no key in brackets, so it is not a column of this sheet.`,
          ];
    return known.has(column.key)
      ? []
      : [
          `Column "${column.title}" is not a column of this form's ${sheet.noun}.`,
        ];
  });
  const sheetKeys = new Set(keyed.flatMap((column) => column.key ?? []));
  const missingColumns = sheet.columns
    .filter((column) => !sheetKeys.has(column.key))
    .map((column) => `Column "${heading(column)}" is missing.`);
  const rowByKey = new Map(sheet.rows.map((row) => [row.key, row]));
  const rowKeys = body.map((row) => row[0]?.trim() ?? "");
  const rowRefusals = rowKeys.flatMap((key, index) =>
    rowByKey.has(key)
      ? rowKeys.indexOf(key) === index
        ? []
        : [`Row "${key}" comes twice.`]
      : [`Row "${key}" is not a row of this form's ${sheet.noun}.`],
  );
  const missingRows = sheet.rows
    .filter((row) => !rowKeys.includes(row.key))
    .map((row) => `Row "${row.key}" (${row.labels.join(": ")}) is missing.`);
  const cellColumns = keyed.filter(
    (column): column is typeof column & { key: string } =>
      column.key !== undefined && known.has(column.key),
  );
  const cells = body.flatMap((line) => {
    const row = rowByKey.get(line[0]?.trim() ?? "");
    if (!row) return [];
    return cellColumns.map((column) => ({
      row,
      column,
      cell: line[column.index] ?? "",
    }));
  });
  const cellRefusals = cells
    .filter(({ cell }) => !isValid(sheet, cell))
    .map(
      ({ row, column, cell }) =>
        `Row "${row.key}", column "${column.title}": "${cell.trim()}" is not a number.`,
    );
  const value = (row: string, column: string): string | undefined =>
    cells.find((cell) => cell.row.key === row && cell.column.key === column)
      ?.cell;
  const pairRefusals = sheet.distances
    ? sheet.rows.flatMap((row, index) =>
        sheet.rows.slice(index).flatMap((other) => {
          const there = compared(sheet, value(row.key, other.key) ?? "");
          const back = compared(sheet, value(other.key, row.key) ?? "");
          if (row.key === other.key)
            return there === "" || there === "0"
              ? []
              : [
                  `Row "${row.key}" is ${there} from itself; a type is 0 from itself.`,
                ];
          return there === back
            ? []
            : [
                `"${row.key}" to "${other.key}" is ${there || "empty"}, but "${other.key}" to "${row.key}" is ${back || "empty"}; a distance is the same both ways.`,
              ];
        }),
      )
    : [];
  const refusals = [
    ...columnRefusals,
    ...missingColumns,
    ...rowRefusals,
    ...missingRows,
    ...cellRefusals,
    ...pairRefusals,
  ];
  if (refusals.length > 0) return { changes: [], refusals };
  const changes = cells.flatMap(({ row, column, cell }) => {
    const from = row.cells[column.key] ?? "";
    return compared(sheet, from) === compared(sheet, cell)
      ? []
      : [
          sheet.change(
            row.key,
            column.key,
            from,
            sheet.cell === "text" ? compared(sheet, cell) : cell,
          ),
        ];
  });
  return { changes, refusals: [] };
}

/** A change in words: the row it is on and the column it is in. */
export function describeChange(
  sheet: Sheet,
  change: FormChange,
): { where: string; what: string } {
  const row = sheet.rows.find((entry) => entry.key === change.row);
  const column = sheet.columns.find((entry) => entry.key === change.column);
  return {
    where: row ? row.labels.join(" · ") : change.row,
    what: sheet.columns.length > 1 ? (column?.label ?? change.column) : "",
  };
}

/** A cell of the sheet in words: its row's names, then its column's. */
function cellWords(sheet: Sheet, row: string, column: string): string {
  const words = describeChange(sheet, sheet.change(row, column, "", ""));
  return [words.where, words.what].filter((part) => part !== "").join(", ");
}

/** A value an owner's own file gives for a cell, as the brain placed it. */
export interface Placement {
  row: string;
  column: string;
  value: string;
}

/** Words of a file that make no change, and why. */
export interface NotPlaced {
  text: string;
  why: string;
}

/**
 * The changes the values the brain placed from an owner's own file make:
 * one per cell that differs from the form. A value for a cell the sheet
 * lacks, of the wrong kind, or given twice is listed as not placed rather
 * than refusing the file; a distance given one way is put both ways, and
 * one that differs both ways is not placed.
 */
export function placedChanges(
  sheet: Sheet,
  placed: readonly Placement[],
): { changes: FormChange[]; notPlaced: NotPlaced[] } {
  const rows = new Set(sheet.rows.map((row) => row.key));
  const columns = new Set(sheet.columns.map((column) => column.key));
  const cellKey = (placement: Placement): string =>
    `${placement.row}\u0000${placement.column}`;
  const sorted = placed.reduce<{ kept: Placement[]; notPlaced: NotPlaced[] }>(
    (result, placement) => {
      const refuse = (why: string): typeof result => ({
        ...result,
        notPlaced: [...result.notPlaced, { text: placement.value, why }],
      });
      if (!rows.has(placement.row) || !columns.has(placement.column))
        return refuse(
          `There is no row "${placement.row}" or column "${placement.column}".`,
        );
      const words = cellWords(sheet, placement.row, placement.column);
      if (!isValid(sheet, placement.value))
        return refuse(`${words}: this is not a number.`);
      if (result.kept.some((kept) => cellKey(kept) === cellKey(placement)))
        return refuse(`${words}: the file gives this cell twice.`);
      return { ...result, kept: [...result.kept, placement] };
    },
    { kept: [], notPlaced: [] },
  );
  const { kept, notPlaced } = sheet.distances
    ? bothWays(sheet, sorted.kept, sorted.notPlaced)
    : sorted;
  const changes = kept.flatMap((placement) => {
    const from =
      sheet.rows.find((row) => row.key === placement.row)?.cells[
        placement.column
      ] ?? "";
    return compared(sheet, from) === compared(sheet, placement.value)
      ? []
      : [
          sheet.change(
            placement.row,
            placement.column,
            from,
            sheet.cell === "text"
              ? compared(sheet, placement.value)
              : placement.value,
          ),
        ];
  });
  return { changes, notPlaced };
}

/** Distances placed both ways: one given one way is mirrored, a pair that
 * differs both ways and a type not 0 from itself are not placed. */
function bothWays(
  sheet: Sheet,
  kept: readonly Placement[],
  notPlaced: readonly NotPlaced[],
): { kept: Placement[]; notPlaced: NotPlaced[] } {
  const at = (row: string, column: string): Placement | undefined =>
    kept.find((entry) => entry.row === row && entry.column === column);
  return kept.reduce<{ kept: Placement[]; notPlaced: NotPlaced[] }>(
    (result, placement) => {
      const value = compared(sheet, placement.value);
      const words = cellWords(sheet, placement.row, placement.column);
      if (placement.row === placement.column)
        return value === "" || value === "0"
          ? { ...result, kept: [...result.kept, placement] }
          : {
              ...result,
              notPlaced: [
                ...result.notPlaced,
                {
                  text: placement.value,
                  why: `${words}: a type is 0 from itself.`,
                },
              ],
            };
      const back = at(placement.column, placement.row);
      if (back === undefined)
        return {
          ...result,
          kept: [
            ...result.kept,
            placement,
            { ...placement, row: placement.column, column: placement.row },
          ],
        };
      if (compared(sheet, back.value) === value)
        return { ...result, kept: [...result.kept, placement] };
      return {
        ...result,
        notPlaced: [
          ...result.notPlaced,
          {
            text: placement.value,
            why: `${words}: the file gives ${back.value} the other way; a distance is the same both ways.`,
          },
        ],
      };
    },
    { kept: [], notPlaced: [...notPlaced] },
  );
}

/** What applying changes writes: the form's steps or scoring where they
 * changed, and the texts of the language version being written. */
export interface AppliedChanges {
  steps?: Stored[];
  scoring?: Stored;
  texts: { path: TranslationPath; text: string }[];
}

/**
 * The form with the changes applied. Points set, add or remove an answer's
 * points for a type; lines and texts are written into the form, or into the
 * language version while a translation is written; values set a table's
 * cell, or clear it.
 */
export function applyChanges(
  draft: Stored,
  changes: readonly FormChange[],
  translating: boolean,
): AppliedChanges {
  return changes.reduce<AppliedChanges>(
    (applied, change) => {
      switch (change.table) {
        case "points":
          return {
            ...applied,
            steps: applyPoints(applied.steps ?? draft["steps"], change),
          };
        case "lines":
          if (translating)
            return {
              ...applied,
              texts: [
                ...applied.texts,
                {
                  path: linePath(change.reading, change.row, change.column),
                  text: change.to,
                },
              ],
            };
          return {
            ...applied,
            scoring: withLineText(
              applied.scoring ?? scoringOf(draft),
              change.reading,
              change.row,
              change.column,
              change.to,
            ),
          };
        case "texts": {
          const [part = "", type = ""] = change.row.split("/");
          if (translating)
            return {
              ...applied,
              texts: [
                ...applied.texts,
                { path: textPath(part, type), text: change.to },
              ],
            };
          return {
            ...applied,
            scoring: withOutcome(
              applied.scoring ?? scoringOf(draft),
              part,
              type,
              {
                body: change.to,
              },
            ),
          };
        }
        case "values":
          return {
            ...applied,
            scoring: withCell(
              applied.scoring ?? scoringOf(draft),
              change.tableId,
              change.row,
              change.column,
              change.to,
              false,
            ),
          };
      }
    },
    { texts: [] },
  );
}

/** The scoring with a comparison's line for a pair written; an empty line
 * is none. */
function withLineText(
  scoring: Stored,
  readingId: string,
  row: string,
  column: string,
  line: string,
): Stored {
  return {
    ...scoring,
    readings: listOf(scoring["readings"]).map((reading) => {
      if (reading["id"] !== readingId) return reading;
      const lines = isRecord(reading["lines"]) ? reading["lines"] : {};
      const { [column]: _old, ...others } = isRecord(lines[row])
        ? lines[row]
        : {};
      const columns = line === "" ? others : { ...others, [column]: line };
      return { ...reading, lines: { ...lines, [row]: columns } };
    }),
  };
}

function applyPoints(
  steps: unknown,
  change: Extract<FormChange, { table: "points" }>,
): Stored[] {
  const [question = "", value = ""] = change.row.split("/");
  const [dimension = "", outcome = ""] = change.column.split("/");
  const stepId = listOf(steps).find((step) =>
    listOf(step["fields"]).some((field) => field["id"] === question),
  )?.["id"];
  if (typeof stepId !== "string") return listOf(steps);
  return withOption(steps, stepId, question, value, (option) => {
    const scores = listOf(option["scores"]);
    const at = scores.findIndex(
      (score) =>
        score["dimension"] === dimension && score["outcome"] === outcome,
    );
    if (at === -1)
      return change.to === 0
        ? option
        : {
            ...option,
            scores: [...scores, { dimension, outcome, weight: change.to }],
          };
    return {
      ...option,
      scores:
        change.to === 0
          ? scores.filter((_, index) => index !== at)
          : scores.map((score, index) =>
              index === at ? { ...score, weight: change.to } : score,
            ),
    };
  });
}
