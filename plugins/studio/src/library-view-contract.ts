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
export const libraryViewResult: z.ZodType<{ rows: LibraryViewRow[] }> =
  z.strictObject({
    rows: z
      .array(
        z.strictObject({
          id: z.string().min(1),
          title: z.string(),
          status: z.string(),
          date: z.iso.date().optional(),
        }),
      )
      .max(500),
  });
