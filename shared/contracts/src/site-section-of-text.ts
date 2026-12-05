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

export const sitePageTextsRequestSchema: z.ZodObject<
  { page: z.ZodString },
  z.core.$strict
> = z.strictObject({ page: z.string() });

/**
 * The texts one page has in one language: the id each section's text is
 * saved under, in the page's order, and whether the language is the site's
 * default, where a section without one shows its design's default.
 */
export const sitePageTextsSchema: z.ZodObject<
  {
    language: z.ZodOptional<z.ZodString>;
    isDefault: z.ZodBoolean;
    texts: z.ZodArray<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  language: z.string().optional(),
  isDefault: z.boolean(),
  texts: z.array(z.string()),
});

export type SitePageTexts = z.output<typeof sitePageTextsSchema>;

export const sitePageTextsResponseSchema: z.ZodNullable<
  typeof sitePageTextsSchema
> = sitePageTextsSchema.nullable();

/**
 * The texts a page in a language is built from, by the page's prefix of
 * those texts' ids (`route`, or `<tag>:route` in another language); none
 * for a prefix that is no page.
 */
export const sitePageTextsContract: BusContract<
  typeof sitePageTextsRequestSchema,
  typeof sitePageTextsResponseSchema,
  "request"
> = defineBusContract({
  channel: "site-builder:page-texts",
  request: sitePageTextsRequestSchema,
  response: sitePageTextsResponseSchema,
  delivery: "request",
});
