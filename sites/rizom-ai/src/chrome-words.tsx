/** @jsxImportSource react */
import { Fragment, type JSX } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteLayoutCopy,
  type SiteSectionGroup,
} from "@rizom/site";

/**
 * A Rizom site's own chrome words, kept in its brain one text per language
 * (docs/plans/site-copy-in-the-brain.md): its bar's links, the call to
 * action for each of its rooms, its own footer columns, the note beside the
 * copyright and the newsletter signup's words. The links between the two
 * sites stay in the shared chrome: they are no one site's words.
 */

type LinkSchema = z.ZodObject<{ label: z.ZodString; href: z.ZodString }>;
const linkSchema: LinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

type CtaSchema = z.ZodObject<{
  room: z.ZodEnum<{ brain: "brain"; work: "work"; foundation: "foundation" }>;
  label: z.ZodString;
  short: z.ZodDefault<z.ZodString>;
  href: z.ZodString;
}>;
const ctaSchema: CtaSchema = z.object({
  /** The room whose pages show it. */
  room: z.enum(["brain", "work", "foundation"]),
  label: z.string(),
  /** One word for the bar on a phone, where the label does not fit. */
  short: z.string().default(""),
  href: z.string(),
});

type ColumnSchema = z.ZodObject<{
  heading: z.ZodString;
  links: z.ZodArray<LinkSchema>;
}>;
const columnSchema: ColumnSchema = z.object({
  heading: z.string(),
  links: z.array(linkSchema),
});

type ChromeWordsSchema = z.ZodObject<{
  bar: z.ZodArray<LinkSchema>;
  cta: z.ZodArray<CtaSchema>;
  columns: z.ZodArray<ColumnSchema>;
  note: z.ZodDefault<z.ZodString>;
  signup: z.ZodDefault<
    z.ZodNullable<z.ZodObject<{ label: z.ZodString; line: z.ZodString }>>
  >;
}>;

export const chromeWordsSchema: ChromeWordsSchema = z.object({
  /** The bar's links, in order. */
  bar: z.array(linkSchema),
  /** The bar's call to action for each room the site's pages are in. */
  cta: z.array(ctaSchema),
  /** The site's own footer columns. */
  columns: z.array(columnSchema),
  /** A line beside the copyright. */
  note: z.string().default(""),
  /** The newsletter signup's words; without them, no signup. */
  signup: z
    .object({ label: z.string(), line: z.string() })
    .nullable()
    .default(null),
});

export type ChromeWords = z.output<typeof chromeWordsSchema>;

/** The chrome's words as a section of their own, drawn by the layout. */
export const chromeSections: SiteSectionGroup = sectionGroup("chrome", {
  words: defineSection(chromeWordsSchema, (): JSX.Element => <Fragment />, {
    title: "Menu and footer",
    description:
      "The bar's links, the call to action, the site's own footer columns, the note beside the copyright and the newsletter signup's words.",
  }),
});

/** A site's chrome words as the layout copy its brain starts from. */
export function chromeLayoutCopy(words: ChromeWords): SiteLayoutCopy {
  return { template: "chrome:words", content: words };
}

/** The brain's words when they read as chrome words, else the starting ones. */
export function chromeWordsFrom(
  copy: unknown,
  starting: ChromeWords,
): ChromeWords {
  const kept = chromeWordsSchema.safeParse(copy);
  return kept.success ? kept.data : starting;
}
