import { isRecord } from "@brains/utils/is-record";
import type { TranslationPath } from "@brains/utils/translation-path";

/**
 * A form as its editor reads it: the parts of its test and their types,
 * named by their titles. The form's
 * own rules stay the authority: what is read here is shown and edited, and
 * a save checks the whole form as ever.
 */

/** One type of a part: what the visitor is told they are. */
export interface FormType {
  id: string;
  title: string;
  body: string;
}

/** One part of the test (a dimension), with its types. */
export interface FormPart {
  id: string;
  title: string;
  outcomes: FormType[];
}

/** Parts that share the same types: their types are named once. */
export interface TypeGroup {
  types: string[];
  parts: FormPart[];
}

/** Where the editor shows something, in the order a visitor meets it. */
export type FormEditorPart =
  | "start"
  | "types"
  | "questions"
  | "results"
  | "comparisons"
  | "lines"
  | "end"
  | "report";

export const FORM_EDITOR_PARTS: readonly {
  id: FormEditorPart;
  label: string;
}[] = [
  { id: "start", label: "Start" },
  { id: "types", label: "Types" },
  { id: "questions", label: "Questions" },
  { id: "results", label: "Results" },
  { id: "comparisons", label: "Comparisons" },
  { id: "lines", label: "Lines" },
  { id: "end", label: "End" },
  { id: "report", label: "Report" },
];

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

/** The form's scoring, as stored; empty when it has none. */
export function scoringOf(
  draft: Record<string, unknown>,
): Record<string, unknown> {
  return isRecord(draft["scoring"]) ? draft["scoring"] : {};
}

/** The test's parts, each with its types, in the form's order. */
export function partsOf(draft: Record<string, unknown>): FormPart[] {
  return records(scoringOf(draft)["dimensions"]).map((dimension) => ({
    id: text(dimension["id"]),
    title: text(dimension["title"]),
    outcomes: records(dimension["outcomes"]).map((outcome) => ({
      id: text(outcome["id"]),
      title: text(outcome["title"]),
      body: text(outcome["body"]),
    })),
  }));
}

/** The comparisons the test makes, as stored. */
export function readingsOf(
  draft: Record<string, unknown>,
): Record<string, unknown>[] {
  return records(scoringOf(draft)["readings"]);
}

/** Parts grouped by the types they share, in the order they first come. */
export function typeGroups(parts: readonly FormPart[]): TypeGroup[] {
  return parts.reduce<TypeGroup[]>((groups, part) => {
    const types = part.outcomes.map((outcome) => outcome.id);
    const key = [...types].sort().join("\u0000");
    const group = groups.find(
      (candidate) => [...candidate.types].sort().join("\u0000") === key,
    );
    return group
      ? groups.map((candidate) =>
          candidate === group
            ? { ...candidate, parts: [...candidate.parts, part] }
            : candidate,
        )
      : [...groups, { types, parts: [part] }];
  }, []);
}

/** The editor's parts this form has something for. */
export function formPartsShown(
  draft: Record<string, unknown>,
): FormEditorPart[] {
  const scored = partsOf(draft).length > 0;
  const readings = readingsOf(draft);
  const has: Record<FormEditorPart, boolean> = {
    start: true,
    types: scored,
    questions: true,
    results: scored,
    comparisons: readings.length > 0,
    lines: readings.some((reading) => isRecord(reading["lines"])),
    end: true,
    report: true,
  };
  return FORM_EDITOR_PARTS.map((part) => part.id).filter((id) => has[id]);
}

function withDimension(
  scoring: Record<string, unknown>,
  partId: string,
  change: (dimension: Record<string, unknown>) => Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...scoring,
    dimensions: records(scoring["dimensions"]).map((dimension) =>
      dimension["id"] === partId ? change(dimension) : dimension,
    ),
  };
}

/** The scoring with one type's words in one part changed. */
export function withOutcome(
  scoring: Record<string, unknown>,
  partId: string,
  outcomeId: string,
  words: { title?: string; body?: string },
): Record<string, unknown> {
  return withDimension(scoring, partId, (dimension) => ({
    ...dimension,
    outcomes: records(dimension["outcomes"]).map((outcome) =>
      outcome["id"] === outcomeId ? { ...outcome, ...words } : outcome,
    ),
  }));
}

/**
 * The form's own fields for what follows the last question: the button
 * that sends it, the thanks page, the owner's alert and where submissions
 * go. Every other field of the form's own is its start.
 */
export const END_FIELDS: readonly string[] = [
  "submitLabel",
  "thanks",
  "notify",
  "target",
];

const PART_OF_FIELD: Record<string, FormEditorPart> = {
  steps: "questions",
  report: "report",
  ...Object.fromEntries(END_FIELDS.map((name) => [name, "end" as const])),
};

/** What an item in a list is called: its title or label, else its place. */
function itemName(list: unknown, index: number): string {
  const item = Array.isArray(list) ? list[index] : undefined;
  if (isRecord(item)) {
    const name = text(item["title"]) || text(item["label"]);
    if (name) return name;
  }
  return String(index + 1);
}

/**
 * Where a save's issue lies, in the editor's words: the part that shows
 * it, and the titles that lead to it rather than positions in lists.
 */
export function issuePlace(
  draft: Record<string, unknown>,
  path: readonly (string | number)[],
): { part: FormEditorPart; where: string } {
  const [first] = path;
  const names = path.reduce<{ node: unknown; names: string[] }>(
    (walk, segment, index) => {
      const node = Array.isArray(walk.node)
        ? walk.node[Number(segment)]
        : isRecord(walk.node)
          ? walk.node[String(segment)]
          : undefined;
      // A list's own name is left out where an item of it follows.
      const listed = typeof path[index + 1] === "number";
      const name =
        typeof segment === "number"
          ? itemName(walk.node, segment)
          : listed || (index === 0 && segment === "scoring")
            ? undefined
            : segment;
      return { node, names: name ? [...walk.names, name] : walk.names };
    },
    { node: draft, names: [] },
  ).names;
  const part: FormEditorPart =
    first === "scoring"
      ? path[1] === "dimensions"
        ? "types"
        : path.includes("lines")
          ? "lines"
          : "comparisons"
      : (PART_OF_FIELD[String(first)] ?? "start");
  return { part, where: names.join(" › ") };
}

/** The scoring with one part's own settings changed; an empty value is
 * removed. */
export function withPart(
  scoring: Record<string, unknown>,
  partId: string,
  settings: Record<string, unknown>,
): Record<string, unknown> {
  return withDimension(scoring, partId, (dimension) =>
    Object.fromEntries(
      Object.entries({ ...dimension, ...settings }).filter(
        ([, value]) => value !== undefined && value !== "",
      ),
    ),
  );
}

/** One band of a comparison: the word a value from its least earns. */
export interface FormBand {
  id: string;
  title: string;
  min: number;
}

export function bandsOf(reading: Record<string, unknown>): FormBand[] {
  return records(reading["bands"]).map((band) => ({
    id: text(band["id"]),
    title: text(band["title"]),
    min: typeof band["min"] === "number" ? band["min"] : 0,
  }));
}

/** The band a value falls in, as the site reads it: the first, as listed,
 * whose least the value reaches. */
export function bandFor(
  bands: readonly FormBand[],
  value: number,
): FormBand | undefined {
  return bands.find((band) => value >= band.min);
}

/** A table's cells, row by column; empty when the form has no such table. */
export function tableCells(
  draft: Record<string, unknown>,
  tableId: string,
): Record<string, Record<string, number>> {
  const table = records(scoringOf(draft)["tables"]).find(
    (candidate) => candidate["id"] === tableId,
  );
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

/** A comparison's line for one pair of types; empty when it has none. */
export function lineOf(
  reading: Record<string, unknown>,
  row: string,
  column: string,
): string {
  const lines = isRecord(reading["lines"]) ? reading["lines"] : {};
  const columns = isRecord(lines[row]) ? lines[row] : {};
  return text(columns[column]);
}

/** The scoring with one comparison's line for one pair of types written. */
export function withLine(
  scoring: Record<string, unknown>,
  readingId: string,
  row: string,
  column: string,
  line: string,
): Record<string, unknown> {
  return {
    ...scoring,
    readings: records(scoring["readings"]).map((reading) => {
      if (reading["id"] !== readingId) return reading;
      const lines = isRecord(reading["lines"]) ? reading["lines"] : {};
      const columns = isRecord(lines[row]) ? lines[row] : {};
      return {
        ...reading,
        lines: { ...lines, [row]: { ...columns, [column]: line } },
      };
    }),
  };
}

/** The form's type that Studio edits as a test. */
export const FORM_TYPE = "form";

/** The part of the editor that shows a text, by where its translation goes. */
export function partOfText(path: TranslationPath): FormEditorPart {
  const [first, second] = path;
  if (first === "steps") return "questions";
  if (first === "report") return "report";
  if (first !== "scoring")
    return END_FIELDS.includes(String(first)) ? "end" : "start";
  if (second === "dimensions")
    return path.at(-1) === "body" ? "results" : "types";
  return path.includes("lines") ? "lines" : "comparisons";
}
