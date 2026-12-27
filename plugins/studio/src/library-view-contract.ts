import { z } from "@brains/utils/zod";

export const libraryViewMode: z.ZodEnum<{
  board: "board";
  calendar: "calendar";
  timeline: "timeline";
  map: "map";
}> = z.enum(["board", "calendar", "timeline", "map"]);
export type LibraryViewMode = z.output<typeof libraryViewMode>;
export interface LibraryViewRow {
  id: string;
  title: string;
  status: string;
  date?: string | undefined;
  place?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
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
          place: z.string().max(240).optional(),
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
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
