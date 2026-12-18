import { z } from "@brains/utils/zod";

/** Broadest to narrowest. A copy cannot start with a wider audience. */
export const noteDraftVisibilities: readonly [
  "public",
  "shared",
  "restricted",
] = ["public", "shared", "restricted"];
export type DraftVisibility = (typeof noteDraftVisibilities)[number];
export interface SourceNote {
  id: string;
  contentHash: string;
  visibility: DraftVisibility;
}
export const sourceNoteSchema: z.ZodType<SourceNote> = z.strictObject({
  id: z.string().min(1),
  contentHash: z.string().min(1),
  visibility: z.enum(noteDraftVisibilities),
});

export function draftAudiences(
  source: unknown,
  allowed: readonly string[] | undefined,
): DraftVisibility[] {
  const start = noteDraftVisibilities.findIndex((value) => value === source);
  if (start < 0) return [];
  return noteDraftVisibilities
    .slice(start)
    .filter((value) => allowed?.includes(value));
}
