import { z } from "@brains/utils/zod";

export const STUDIO_CLEANUP_WORKSPACE_ID = "studio:cleanup";
export const CLEANUP_PAGE_SIZE = 50;

interface CleanupFile {
  id: string;
  title: string;
  created: string;
  format: string;
  pages?: number | undefined;
}
export interface CleanupCopy {
  ticket: string;
  older: CleanupFile;
  newer: CleanupFile;
}
export interface CleanupUses {
  file: CleanupFile;
  newer?: CleanupFile | undefined;
  uses: {
    entityType: string;
    id: string;
    title: string;
    replaceTicket?: string | undefined;
  }[];
  moreTicket?: string | undefined;
}
export interface CleanupPage {
  copies: CleanupCopy[];
  attempts: {
    ticket: string;
    title: string;
    type: string;
    failedAt: number;
    retryable?: boolean | undefined;
  }[];
  protected: CleanupUses[];
  more: boolean;
}
const file = z.strictObject({
  id: z.string(),
  title: z.string(),
  created: z.string(),
  format: z.string(),
  pages: z.number().optional(),
});
const ticket = z.uuid();
const entry = z.strictObject({
  entityType: z.string(),
  id: z.string(),
  title: z.string(),
  replaceTicket: ticket.optional(),
});
export const cleanupUsesSchema: z.ZodType<CleanupUses> = z.strictObject({
  file,
  newer: file.optional(),
  uses: z.array(entry),
  moreTicket: ticket.optional(),
});
export const cleanupMoreSchema: z.ZodType<{
  action: "more-uses";
  ticket: string;
}> = z.strictObject({ action: z.literal("more-uses"), ticket });
export const cleanupPageSchema: z.ZodType<CleanupPage> = z.strictObject({
  copies: z.array(z.strictObject({ ticket, older: file, newer: file })),
  attempts: z.array(
    z.strictObject({
      ticket,
      title: z.string(),
      type: z.string(),
      failedAt: z.number(),
      retryable: z.boolean().optional(),
    }),
  ),
  protected: z.array(cleanupUsesSchema),
  more: z.boolean(),
});
export const cleanupReplaceSchema: z.ZodType<{
  action: "replace-attachment";
  ticket: string;
  confirmed: true;
}> = z.strictObject({
  action: z.literal("replace-attachment"),
  ticket,
  confirmed: z.literal(true),
});
export const cleanupRetrySchema: z.ZodType<
  | { action: "review-retry"; ticket: string }
  | { action: "retry"; ticket: string; confirmed: true }
> = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("review-retry"), ticket }),
  z.strictObject({
    action: z.literal("retry"),
    ticket,
    confirmed: z.literal(true),
  }),
]);
export const cleanupRetryPreviewSchema: z.ZodType<{
  summary: string;
  preview: string;
}> = z.strictObject({ summary: z.string(), preview: z.string() });
export const cleanupActionSchema: z.ZodType<{
  action: "remove";
  confirmed: true;
  tickets: string[];
}> = z.strictObject({
  action: z.literal("remove"),
  confirmed: z.literal(true),
  tickets: z
    .array(ticket)
    .min(1)
    .max(CLEANUP_PAGE_SIZE)
    .refine((ids) => new Set(ids).size === ids.length),
});
export type CleanupResult = {
  ticket: string;
  status: "removed" | "kept" | "unknown";
  reason?: "used" | "changed" | "permission" | undefined;
}[];
export const cleanupResultSchema: z.ZodType<CleanupResult> = z.array(
  z.strictObject({
    ticket,
    status: z.enum(["removed", "kept", "unknown"]),
    reason: z.enum(["used", "changed", "permission"]).optional(),
  }),
);
