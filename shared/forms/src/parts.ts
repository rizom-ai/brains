import { TRANSLATABLE } from "@brains/utils/translatable";
import { z } from "@brains/utils/zod";

/** Every form posts its token and a honeypot under these names. */
export const RESERVED_FIELD_IDS: ReadonlySet<string> = new Set([
  "token",
  "website",
]);

export const slugSchema: z.ZodString = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,63}$/);
export const fieldIdSchema: z.ZodString = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,63}$/)
  .refine((id) => !RESERVED_FIELD_IDS.has(id), "This field id is reserved");
export const labelSchema: z.ZodString = z.string().trim().min(1).max(200);
export const copySchema: z.ZodString = z.string().trim().min(1).max(4000);
/** A label a visitor reads, translated in each language version. */
export const shownLabelSchema: z.ZodString = labelSchema.meta(TRANSLATABLE);
/** Copy a visitor reads, translated in each language version. */
export const shownCopySchema: z.ZodString = copySchema.meta(TRANSLATABLE);
