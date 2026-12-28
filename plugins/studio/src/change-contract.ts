import { z } from "@brains/utils/zod";

/** An entry that was created, changed or deleted, as a page is told of it. */
export interface ChangedEntry {
  entityType: string;
  entityId: string;
}

/** What `GET /studio/api/changes` answers. */
export interface EntryNews {
  /** Given back with the next question, so nothing falls between the two. */
  seen: string;
  changes: ChangedEntry[];
  /** More happened than is kept, so whoever asks reads everything again. */
  missed: boolean;
  /** Revalidate listings without naming any entry the reader cannot see. */
  recheck?: boolean | undefined;
}

export const entryNewsSchema: z.ZodType<EntryNews> = z.object({
  seen: z.string().min(1),
  changes: z.array(z.object({ entityType: z.string(), entityId: z.string() })),
  missed: z.boolean(),
  recheck: z.boolean().optional(),
});
