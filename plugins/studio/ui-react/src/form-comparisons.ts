import { isRecord } from "@brains/utils/is-record";
import { partsOf, scoringOf, type FormPart, type FormType } from "./form-model";
import { listOf } from "./form-questions";

/**
 * A form's comparisons and tables as its editor reads them, and the types
 * they are bound to (docs/plans/form-editor-as-the-test.md). A table's rows
 * and columns are the types of the parts it is read with: they come and go
 * with the types, never in the table.
 */

type Stored = Record<string, unknown>;
type Cells = Record<string, Record<string, number>>;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A key a form accepts for something new, made from its name. */
export function keyFrom(name: string, taken: ReadonlySet<string>): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^[^a-z]+|-+$/g, "")
      .slice(0, 56) || "item";
  if (!taken.has(base)) return base;
  const free = Array.from(
    { length: taken.size + 1 },
    (_, index) => `${base}-${index + 2}`,
  ).find((candidate) => !taken.has(candidate));
  return free ?? `${base}-${taken.size + 2}`;
}

/** The kinds of comparison a form can make, as the editor names them. */
export const COMPARISON_KINDS: readonly { kind: string; label: string }[] = [
  { kind: "similarity", label: "How alike two parts are" },
  { kind: "lookup", label: "A value looked up in a table" },
  { kind: "profile", label: "A profile on axes" },
];

/** The form's tables, as stored. */
export function tablesOf(draft: Stored): Stored[] {
  return listOf(scoringOf(draft)["tables"]);
}

function cellsOf(table: Stored | undefined): Cells {
  const cells = isRecord(table?.["cells"]) ? table["cells"] : {};
  return Object.fromEntries(
    Object.entries(cells).map(([row, columns]) => [
      row,
      Object.fromEntries(
        Object.entries(isRecord(columns) ? columns : {}).filter(
          (entry): entry is [string, number] => typeof entry[1] === "number",
        ),
      ),
    ]),
  );
}

/**
 * The types a table is read with: the row and column types of every
 * comparison that looks it up, else the keys it holds.
 */
export function tableAxes(
  draft: Stored,
  tableId: string,
): { rows: FormType[]; columns: FormType[] } {
  const parts = partsOf(draft);
  const lookups = listOf(scoringOf(draft)["readings"]).filter(
    (reading) => reading["kind"] === "lookup" && reading["table"] === tableId,
  );
  const typesOf = (ids: string[]): FormType[] => {
    const seen = new Map<string, FormType>();
    for (const part of parts.filter((candidate) => ids.includes(candidate.id)))
      for (const outcome of part.outcomes)
        if (!seen.has(outcome.id)) seen.set(outcome.id, outcome);
    return [...seen.values()];
  };
  if (lookups.length > 0)
    return {
      rows: typesOf(lookups.map((reading) => text(reading["rows"]))),
      columns: typesOf(lookups.map((reading) => text(reading["columns"]))),
    };
  const cells = cellsOf(
    tablesOf(draft).find((table) => table["id"] === tableId),
  );
  const named = (id: string): FormType => ({ id, title: "", body: "" });
  return {
    rows: Object.keys(cells).map(named),
    columns: [
      ...new Set(Object.values(cells).flatMap((row) => Object.keys(row))),
    ].map(named),
  };
}

/**
 * Whether a table holds distances: its rows and columns are the same types,
 * a type is none from itself, and each pair has one value both ways. Such a
 * table is edited once per pair.
 */
export function isDistances(
  cells: Cells,
  rows: readonly FormType[],
  columns: readonly FormType[],
): boolean {
  const ids = rows.map((row) => row.id);
  if (
    ids.length < 2 ||
    ids.length !== columns.length ||
    !columns.every((column) => ids.includes(column.id))
  )
    return false;
  return ids.every((a) =>
    ids.every((b) =>
      a === b ? (cells[a]?.[b] ?? 0) === 0 : cells[a]?.[b] === cells[b]?.[a],
    ),
  );
}

/** A table's cells, row by column. */
export function tableCellsOf(draft: Stored, tableId: string): Cells {
  return cellsOf(tablesOf(draft).find((table) => table["id"] === tableId));
}

function withList(
  scoring: Stored,
  name: string,
  id: string,
  change: (item: Stored) => Stored,
): Stored {
  return {
    ...scoring,
    [name]: listOf(scoring[name]).map((item) =>
      item["id"] === id ? change(item) : item,
    ),
  };
}

/** The scoring with one comparison changed. */
export function withReading(
  scoring: Stored,
  id: string,
  change: (reading: Stored) => Stored,
): Stored {
  return withList(scoring, "readings", id, change);
}

/** The scoring with one table changed. */
export function withTable(
  scoring: Stored,
  id: string,
  change: (table: Stored) => Stored,
): Stored {
  return withList(scoring, "tables", id, change);
}

/** The scoring with one cell of a table set; for distances, both ways. */
export function withCell(
  scoring: Stored,
  tableId: string,
  row: string,
  column: string,
  value: number | undefined,
  both: boolean,
): Stored {
  return withTable(scoring, tableId, (table) => {
    const set = (cells: Cells, a: string, b: string): Cells => {
      const { [b]: _old, ...others } = cells[a] ?? {};
      return {
        ...cells,
        [a]: value === undefined ? others : { ...others, [b]: value },
      };
    };
    const once = set(cellsOf(table), row, column);
    return { ...table, cells: both ? set(once, column, row) : once };
  });
}

/** A new comparison of a kind, reading the form's first parts and table. */
export function newReading(kind: string, draft: Stored): Stored {
  const scoring = scoringOf(draft);
  const taken = new Set(
    listOf(scoring["readings"]).map((reading) => text(reading["id"])),
  );
  const id = keyFrom("comparison", taken);
  const parts = partsOf(draft);
  const [first, second] = parts;
  const firstId = first?.id ?? "";
  const secondId = second?.id ?? firstId;
  const table = text(tablesOf(draft)[0]?.["id"]);
  if (kind === "similarity")
    return {
      kind,
      id,
      title: "",
      compare: firstId,
      with: secondId,
      bands: [],
    };
  if (kind === "lookup")
    return {
      kind,
      id,
      title: "",
      rows: firstId,
      columns: secondId,
      table,
      bands: [],
    };
  return { kind, id, title: "", of: [firstId], axes: [], values: {} };
}

/** A new, empty table. */
export function newTable(draft: Stored): Stored {
  const taken = new Set(tablesOf(draft).map((table) => text(table["id"])));
  return { id: keyFrom("table", taken), title: "", cells: {} };
}

/** A new band of a comparison, from a least no band starts at yet. */
export function newBand(bands: unknown): Stored {
  const list = listOf(bands);
  const taken = new Set(list.map((band) => text(band["id"])));
  const least = Math.max(
    0,
    ...list.map((band) =>
      typeof band["min"] === "number" ? band["min"] + 1 : 0,
    ),
  );
  return { id: keyFrom("band", taken), title: "", min: least };
}

/** The scoring with a new type in each of the parts that share types. */
export function withTypeAdded(
  scoring: Stored,
  partIds: readonly string[],
  title: string,
): { scoring: Stored; id: string } {
  const dimensions = listOf(scoring["dimensions"]);
  const taken = new Set(
    dimensions
      .filter((dimension) => partIds.includes(text(dimension["id"])))
      .flatMap((dimension) =>
        listOf(dimension["outcomes"]).map((outcome) => text(outcome["id"])),
      ),
  );
  const id = keyFrom(title, taken);
  return {
    id,
    scoring: {
      ...scoring,
      dimensions: dimensions.map((dimension) =>
        partIds.includes(text(dimension["id"]))
          ? {
              ...dimension,
              outcomes: [...listOf(dimension["outcomes"]), { id, title }],
            }
          : dimension,
      ),
    },
  };
}

function withoutKey(record: unknown, key: string): Stored {
  if (!isRecord(record)) return {};
  const { [key]: _gone, ...rest } = record;
  return rest;
}

/** A grid without a type's row, its column, or both. */
function pruned(
  grid: unknown,
  key: string,
  side: { rows: boolean; columns: boolean },
): Stored {
  const rows = side.rows ? withoutKey(grid, key) : isRecord(grid) ? grid : {};
  return side.columns
    ? Object.fromEntries(
        Object.entries(rows).map(([row, columns]) => [
          row,
          withoutKey(columns, key),
        ]),
      )
    : rows;
}

/** Where a type of some parts is used, in the editor's words. */
export function typeUses(
  draft: Stored,
  parts: readonly FormPart[],
  typeId: string,
): string[] {
  const partIds = parts.map((part) => part.id);
  const scoring = scoringOf(draft);
  const answers = listOf(draft["steps"]).flatMap((step) =>
    listOf(step["fields"]).flatMap((field) =>
      listOf(field["options"]).filter((option) =>
        listOf(option["scores"]).some(
          (score) =>
            partIds.includes(text(score["dimension"])) &&
            score["outcome"] === typeId,
        ),
      ),
    ),
  );
  const readings = listOf(scoring["readings"]);
  const lookups = readings.filter(
    (reading) =>
      reading["kind"] === "lookup" &&
      (partIds.includes(text(reading["rows"])) ||
        partIds.includes(text(reading["columns"]))),
  );
  const tables = [...new Set(lookups.map((reading) => text(reading["table"])))];
  const lined = lookups.filter((reading) => isRecord(reading["lines"]));
  return [
    ...(answers.length > 0
      ? [
          `the points of ${answers.length} answer${answers.length === 1 ? "" : "s"}`,
        ]
      : []),
    ...tables.map((table) => `its row and column in the table "${table}"`),
    ...lined.map(
      (reading) =>
        `its lines in "${text(reading["title"]) || text(reading["id"])}"`,
    ),
  ];
}

/**
 * The form without a type of some parts: gone from those parts, from the
 * tables and lines they are read with, from the answers that counted for
 * it, and from the profiles drawn from them.
 */
export function withoutType(
  draft: Stored,
  partIds: readonly string[],
  typeId: string,
): { scoring: Stored; steps: Stored[] } {
  const scoring = scoringOf(draft);
  const readings = listOf(scoring["readings"]);
  const reads = (reading: Stored, ...names: string[]): boolean =>
    names.some((name) => partIds.includes(text(reading[name])));
  const lookups = readings.filter((reading) => reading["kind"] === "lookup");
  const tableSide = (table: string): { rows: boolean; columns: boolean } => {
    const using = lookups.filter((reading) => reading["table"] === table);
    return {
      rows: using.some((reading) => reads(reading, "rows")),
      columns: using.some((reading) => reads(reading, "columns")),
    };
  };
  return {
    scoring: {
      ...scoring,
      dimensions: listOf(scoring["dimensions"]).map((dimension) =>
        partIds.includes(text(dimension["id"]))
          ? {
              ...(dimension["default"] === typeId
                ? withoutKey(dimension, "default")
                : dimension),
              outcomes: listOf(dimension["outcomes"]).filter(
                (outcome) => outcome["id"] !== typeId,
              ),
            }
          : dimension,
      ),
      ...(Array.isArray(scoring["tables"]) && {
        tables: listOf(scoring["tables"]).map((table) => ({
          ...table,
          cells: pruned(table["cells"], typeId, tableSide(text(table["id"]))),
        })),
      }),
      ...(Array.isArray(scoring["readings"]) && {
        readings: readings.map((reading) => {
          if (reading["kind"] === "lookup" && isRecord(reading["lines"]))
            return {
              ...reading,
              lines: pruned(reading["lines"], typeId, {
                rows: reads(reading, "rows"),
                columns: reads(reading, "columns"),
              }),
            };
          if (
            reading["kind"] === "profile" &&
            Array.isArray(reading["of"]) &&
            reading["of"].some((id) => partIds.includes(text(id)))
          )
            return {
              ...reading,
              values: withoutKey(reading["values"], typeId),
            };
          return reading;
        }),
      }),
    },
    steps: listOf(draft["steps"]).map((step) => ({
      ...step,
      fields: listOf(step["fields"]).map((field) =>
        Array.isArray(field["options"])
          ? {
              ...field,
              options: listOf(field["options"]).map((option) => ({
                ...option,
                scores: listOf(option["scores"]).filter(
                  (score) =>
                    !(
                      partIds.includes(text(score["dimension"])) &&
                      score["outcome"] === typeId
                    ),
                ),
              })),
            }
          : field,
      ),
    })),
  };
}
