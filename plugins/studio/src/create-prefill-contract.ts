import { canonicalContentVisibilitySchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";

const safeText = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value));

const safeBody = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) =>
      Array.from(value).every(
        (character) =>
          character === "\n" ||
          character === "\t" ||
          // Joins one emoji out of several.
          character === "\u200d" ||
          !/[\p{Cc}\p{Cf}]/u.test(character),
      ),
    );

/** Where a new note comes from: its last section links there. */
export interface PrefillSource {
  label: string;
  /** An entry, or a conversation in Chat. */
  href: string;
}
const sourceSchema: z.ZodObject<
  { label: z.ZodString; href: z.ZodString },
  z.core.$strict
> = z.strictObject({
  label: safeText(160).regex(/^[^[\]]+$/),
  href: safeText(1_000).regex(/^(?:entity:\/\/[^/]+\/.+|\/chat\?[^\s()]+)$/),
});

export const studioCreatePrefillSchema: z.ZodObject<
  {
    version: z.ZodLiteral<3>;
    entityType: z.ZodLiteral<"note">;
    title: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
    source: typeof sourceSchema;
    visibility: z.ZodOptional<typeof canonicalContentVisibilitySchema>;
    forGroup: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  version: z.literal(3),
  entityType: z.literal("note"),
  title: safeText(160),
  body: safeBody(200_000).optional(),
  source: sourceSchema,
  /** Who may read it, or fewer; without one, whatever a new note has. */
  visibility: canonicalContentVisibilitySchema.optional(),
  /** The people group it is written for, by name: only they read it. */
  forGroup: safeText(80).optional(),
});

export type StudioCreatePrefill = z.output<typeof studioCreatePrefillSchema>;

export const studioCreatePrefillStateSchema: z.ZodObject<
  { studioCreatePrefill: typeof studioCreatePrefillSchema },
  z.core.$loose
> = z.looseObject({ studioCreatePrefill: studioCreatePrefillSchema });

export type StudioCreatePrefillState = z.output<
  typeof studioCreatePrefillStateSchema
>;

export function createStudioCreatePrefillState(
  note: Omit<StudioCreatePrefill, "version" | "entityType">,
): StudioCreatePrefillState {
  return studioCreatePrefillStateSchema.parse({
    studioCreatePrefill: { version: 3, entityType: "note", ...note },
  });
}

/** The source of a note taken from an Inbox item. */
export const inboxSource = (href: string): PrefillSource => ({
  label: "Open the Inbox item",
  href,
});
