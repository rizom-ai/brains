import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/*
 * Chat beside a page of Studio, such as the Board, is about what that page
 * shows. Web Chat stores which page a conversation is about as its context
 * handoff, and asks Studio on every turn what the brain reads for it. Studio
 * names the read and its input, never the data: the brain reads it as the
 * asker, so it gets what they may see.
 */

/** The context handoff source a conversation about one page carries; its item is the page's id. */
export const STUDIO_PAGE_CONTEXT_SOURCE = "studio-page";

/** A page's URL state: its filters, by name. */
export const studioPageQuerySchema: z.ZodRecord<z.ZodString, z.ZodString> =
  z.record(z.string().min(1).max(60), z.string().max(500));

export const studioPageContextRequestSchema: z.ZodObject<
  {
    page: z.ZodString;
    beside: z.ZodOptional<
      z.ZodObject<
        { userId: z.ZodString; personId: z.ZodString },
        z.core.$strict
      >
    >;
    query: typeof studioPageQuerySchema;
    seen: z.ZodOptional<z.ZodString>;
    level: z.ZodEnum<{ public: "public"; trusted: "trusted"; admin: "admin" }>;
  },
  z.core.$strict
> = z.strictObject({
  page: z.string().min(1).max(200),
  /** Supplied by Web Chat from the authenticated owner, never by the browser. */
  beside: z
    .strictObject({ userId: z.string().min(1), personId: z.string().min(1) })
    .optional(),
  query: studioPageQuerySchema,
  /** The version of the page they had on screen, for its order. */
  seen: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  /** The asker's own level: a page they may not open answers nothing. */
  level: z.enum(["public", "trusted", "admin"]),
});

/** A row of a page, as someone can point at it. */
export const studioPageRowSchema: z.ZodObject<
  { id: z.ZodString; title: z.ZodOptional<z.ZodString> },
  z.core.$strict
> = z.strictObject({
  id: z.string().min(1).max(200),
  title: z.string().max(200).optional(),
});
export type StudioPageRow = z.output<typeof studioPageRowSchema>;

export const studioPageContextResponseSchema: z.ZodNullable<
  z.ZodObject<
    {
      label: z.ZodString;
      tool: z.ZodString;
      input: z.ZodRecord<z.ZodString, z.ZodUnknown>;
      presents: z.ZodOptional<z.ZodLiteral<true>>;
      pageVersion: z.ZodOptional<z.ZodString>;
      order: z.ZodOptional<z.ZodArray<z.ZodArray<typeof studioPageRowSchema>>>;
      moved: z.ZodOptional<z.ZodLiteral<true>>;
    },
    z.core.$strict
  >
> = z
  .strictObject({
    /** The page's name, as Studio shows it ("Tasks"). */
    label: z.string().min(1).max(200),
    /** The brain's own read of what the page shows, and its input there. */
    tool: z.string().min(1).max(200),
    input: z.record(z.string(), z.unknown()),
    /** That read with `present: true` also says what the page shows next. */
    presents: z.literal(true).optional(),
    /** The version `order` is of: the one they had on screen, or the page now. */
    pageVersion: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    /** Its rows as they stand, for each list or column. */
    order: z.array(z.array(studioPageRowSchema).max(40)).max(40).optional(),
    /** `order` is what they had on screen, and the page has another now. */
    moved: z.literal(true).optional(),
  })
  .nullable();

export type StudioPageContext = z.output<
  typeof studioPageContextResponseSchema
>;

/** What the brain reads for a question about one page, at its filters. */
export const studioPageContextContract: BusContract<
  typeof studioPageContextRequestSchema,
  typeof studioPageContextResponseSchema,
  "request"
> = defineBusContract({
  channel: "studio:page-context",
  request: studioPageContextRequestSchema,
  response: studioPageContextResponseSchema,
  delivery: "request",
});
