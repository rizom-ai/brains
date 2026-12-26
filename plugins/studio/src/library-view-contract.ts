import { z } from "@brains/utils/zod";

export const libraryViewMode: z.ZodEnum<{
  board: "board";
  calendar: "calendar";
}> = z.enum(["board", "calendar"]);
export type LibraryViewMode = z.output<typeof libraryViewMode>;
export interface LibraryViewRow {
  id: string;
  title: string;
  status: string;
  date?: string | undefined;
}
export const libraryPageSize = 100;
export interface LibraryPage {
  rows: LibraryViewRow[];
  total: number;
  offset: number;
  next: number | null;
}
export const libraryViewResult: z.ZodType<LibraryPage> = z
  .strictObject({
    total: z.number().int().nonnegative(),
    offset: z.number().int().nonnegative(),
    next: z.number().int().positive().nullable(),
    rows: z
      .array(
        z.strictObject({
          id: z.string().min(1),
          title: z.string(),
          status: z.string(),
          date: z.iso.date().optional(),
        }),
      )
      .max(libraryPageSize),
  })
  .refine(
    ({ rows, total, offset, next }) =>
      (offset === 0 || offset < total) &&
      rows.length === Math.min(libraryPageSize, total - offset) &&
      next === (offset + rows.length < total ? offset + rows.length : null) &&
      new Set(rows.map((row) => row.id)).size === rows.length,
  );
