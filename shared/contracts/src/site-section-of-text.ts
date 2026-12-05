import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

export const siteSectionOfTextRequestSchema: z.ZodObject<
  { id: z.ZodString },
  z.core.$strict
> = z.strictObject({ id: z.string() });

/**
 * The section a site text is the copy of: the template its text is written
 * in, the language it is written for where the site declares languages, and
 * the id of the default language's text of the same section.
 */
export const siteSectionOfTextSchema: z.ZodObject<
  {
    template: z.ZodString;
    language: z.ZodOptional<z.ZodString>;
    original: z.ZodString;
  },
  z.core.$strict
> = z.strictObject({
  template: z.string(),
  language: z.string().optional(),
  original: z.string(),
});

export type SiteSectionOfText = z.output<typeof siteSectionOfTextSchema>;

export const siteSectionOfTextResponseSchema: z.ZodNullable<
  typeof siteSectionOfTextSchema
> = siteSectionOfTextSchema.nullable();

/**
 * The section a `site-content` entry is the copy of, for an editor that
 * presents its text as the section's fields; none for a text no page has.
 */
export const siteSectionOfTextContract: BusContract<
  typeof siteSectionOfTextRequestSchema,
  typeof siteSectionOfTextResponseSchema,
  "request"
> = defineBusContract({
  channel: "site-builder:section-of-text",
  request: siteSectionOfTextRequestSchema,
  response: siteSectionOfTextResponseSchema,
  delivery: "request",
});
