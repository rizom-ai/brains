import { z } from "@brains/utils/zod";

/*
 * A section's own page: what is new in it, and how its pages stand. The
 * browser draws the section's pages from the navigation tree; the server adds
 * what only it can read.
 */

/** The sections whose own page Studio composes; Home and Chat have theirs. */
export const COMPOSED_SECTIONS = [
  "work",
  "library",
  "publish",
  "brain",
  "settings",
] as const;
export type ComposedSection = (typeof COMPOSED_SECTIONS)[number];

/** How many entries a page of the Library's newest shows. */
export const SECTION_PAGE = 30;
/** How far back the Library's newest reach; a type's own list has them all. */
export const SECTION_REACH = 300;

type SectionQuerySchema = z.ZodObject<{
  id: z.ZodEnum<{ [K in ComposedSection]: K }>;
  offset: z.ZodDefault<z.ZodCoercedNumber>;
}>;

export const sectionQuerySchema: SectionQuerySchema = z.object({
  id: z.enum(COMPOSED_SECTIONS),
  offset: z.coerce
    .number()
    .int()
    .min(0)
    .max(SECTION_REACH - SECTION_PAGE)
    .default(0),
});

type SectionEntrySchema = z.ZodObject<
  {
    id: z.ZodString;
    entityType: z.ZodString;
    typeLabel: z.ZodString;
    title: z.ZodString;
    href: z.ZodString;
    at: z.ZodOptional<z.ZodISODateTime>;
    due: z.ZodOptional<
      z.ZodObject<
        { label: z.ZodString; day: z.ZodISODate; overdue: z.ZodBoolean },
        z.core.$strict
      >
    >;
    failed: z.ZodOptional<z.ZodLiteral<true>>;
  },
  z.core.$strict
>;

const sectionEntrySchema: SectionEntrySchema = z.strictObject({
  id: z.string().min(1),
  entityType: z.string().min(1),
  /** What one entry of its type is called, such as "Post". */
  typeLabel: z.string().min(1),
  title: z.string().min(1),
  href: z.string().min(1),
  /** When it last changed or went out. */
  at: z.iso.datetime().optional(),
  /** The day it is kept for, and what that day is. */
  due: z
    .strictObject({
      label: z.string().min(1),
      day: z.iso.date(),
      overdue: z.boolean(),
    })
    .optional(),
  /** It did not go out. */
  failed: z.literal(true).optional(),
});
export type SectionEntry = z.output<SectionEntrySchema>;

type SectionBandSchema = z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    empty: z.ZodString;
    entries: z.ZodArray<SectionEntrySchema>;
  },
  z.core.$strict
>;

const sectionBandSchema: SectionBandSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  /** What it says when it holds nothing. */
  empty: z.string().min(1),
  entries: z.array(sectionEntrySchema).max(SECTION_PAGE),
});
export type SectionBand = z.output<SectionBandSchema>;

type SectionStateSchema = z.ZodObject<
  {
    label: z.ZodString;
    tone: z.ZodOptional<
      z.ZodEnum<{
        good: "good";
        warn: "warn";
        error: "error";
        neutral: "neutral";
      }>
    >;
  },
  z.core.$strip
>;

/** How a page stands, in its own words. */
export const sectionStateSchema: SectionStateSchema = z.object({
  label: z.string().min(1),
  tone: z.enum(["good", "warn", "error", "neutral"]).optional(),
});

type SectionPageSchema = z.ZodObject<
  {
    now: z.ZodISODateTime;
    bands: z.ZodArray<SectionBandSchema>;
    states: z.ZodRecord<z.ZodString, SectionStateSchema>;
    next: z.ZodNullable<z.ZodNumber>;
  },
  z.core.$strict
>;

export const sectionPageSchema: SectionPageSchema = z.strictObject({
  now: z.iso.datetime(),
  bands: z.array(sectionBandSchema).max(4),
  /** How the section's pages stand, by workspace id. */
  states: z.record(z.string(), sectionStateSchema),
  /** Where the next entries start; none after the last. */
  next: z.number().int().positive().nullable(),
});
export type SectionPage = z.output<SectionPageSchema>;
