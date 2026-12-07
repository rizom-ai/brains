import { z } from "@brains/utils/zod";

/**
 * An owner's own file read into one of a form's tables
 * (docs/plans/form-from-files.md, phase 3): Studio sends the table as the
 * editor holds it, keyed, and the file's text; the brain says which of the
 * file's values go in which cell, and what it found but could not place.
 * It proposes only; the editor turns the placements into changes to review.
 */

/** The most text a file may hold: a long results map, not a book. */
export const FORM_FILE_MAX_TEXT = 200_000;

/** A table of the form as the editor holds it, keyed. */
export interface FormFileTable {
  /** What the table holds, as a person says it: "points", "result texts". */
  noun: string;
  /** What a cell holds: points, a number, or a text. */
  cell: "points" | "number" | "text";
  /** The language the table's texts are in; none for the form's own. */
  language?: string | undefined;
  columns: { key: string; label: string }[];
  rows: { key: string; labels: string[]; cells: Record<string, string> }[];
}

export interface FormFileRequest {
  file: { name: string; text: string };
  table: FormFileTable;
}

/** A value of the file placed in a cell, by the cell's row and column key. */
export interface FormFilePlacement {
  row: string;
  column: string;
  value: string;
}

/** Words of the file that seem meant for the table but have no cell. */
export interface FormFileUnplaced {
  text: string;
  why: string;
}

export interface FormFileResponse {
  placed: FormFilePlacement[];
  notPlaced: FormFileUnplaced[];
}

const keyed = z.string().trim().min(1).max(200);

export const formFileRequestSchema: z.ZodType<FormFileRequest> = z.object({
  file: z.object({
    name: z.string().min(1).max(300),
    text: z.string().trim().min(1).max(FORM_FILE_MAX_TEXT),
  }),
  table: z.object({
    noun: z.string().min(1).max(100),
    cell: z.enum(["points", "number", "text"]),
    language: z.string().max(20).optional(),
    columns: z
      .array(z.object({ key: keyed, label: z.string().max(500) }))
      .min(1)
      .max(200),
    rows: z
      .array(
        z.object({
          key: keyed,
          labels: z.array(z.string().max(1_000)).max(5),
          cells: z.record(z.string(), z.string().max(20_000)),
        }),
      )
      .min(1)
      .max(1_000),
  }),
});

export const formFileResponseSchema: z.ZodType<FormFileResponse> = z.object({
  placed: z.array(
    z.object({ row: z.string(), column: z.string(), value: z.string() }),
  ),
  notPlaced: z.array(z.object({ text: z.string(), why: z.string() })),
});
