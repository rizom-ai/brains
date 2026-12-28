import { httpUrlSchema } from "@brains/utils/http-url";
import { z } from "@brains/utils/zod";

type RelatedEntrySchema = z.ZodObject<{
  path: z.ZodString;
  title: z.ZodString;
  entityType: z.ZodString;
  distance: z.ZodNumber;
}>;

const relatedEntrySchema: RelatedEntrySchema = z.object({
  /** The entry's file, as a path below the drive's root. */
  path: z.string().min(1),
  title: z.string(),
  entityType: z.string().min(1),
  /** How far it is from the entry asked about; nearer is smaller. */
  distance: z.number(),
});

/** An entry the brain holds near another. */
export type RelatedEntry = z.output<RelatedEntrySchema>;

type FoundEntrySchema = z.ZodObject<{
  path: z.ZodString;
  title: z.ZodString;
  entityType: z.ZodString;
  score: z.ZodNumber;
  excerpt: z.ZodString;
}>;

const foundEntrySchema: FoundEntrySchema = z.object({
  /** The entry's file, as a path below the drive's root. */
  path: z.string().min(1),
  title: z.string(),
  entityType: z.string().min(1),
  /** How well it matches; higher is better. */
  score: z.number(),
  /** Where in its text it matched. */
  excerpt: z.string(),
});

/** An entry a search of the brain found. */
export type FoundEntry = z.output<FoundEntrySchema>;

type OtherBrainFoundSchema = z.ZodObject<{
  brain: z.ZodString;
  results: z.ZodArray<
    z.ZodObject<{
      address: z.ZodString;
      title: z.ZodString;
      excerpt: z.ZodOptional<z.ZodString>;
      url: z.ZodOptional<z.ZodString>;
      score: z.ZodNumber;
    }>
  >;
}>;

const otherBrainFoundSchema: OtherBrainFoundSchema = z.object({
  /** The brain's domain. */
  brain: z.string().min(1),
  results: z.array(
    z.object({
      /** The entry's address: `@brain/type/id`. */
      address: z.string().min(1),
      title: z.string(),
      /** Where in its text it matched. */
      excerpt: z.string().optional(),
      /** Its page, when it has one. */
      url: z.string().optional(),
      score: z.number(),
    }),
  ),
});

/** What another brain found, each entry by its address. */
export type OtherBrainFound = z.output<OtherBrainFoundSchema>;

export const searchAnswerSchema: z.ZodObject<{
  results: z.ZodArray<FoundEntrySchema>;
  others: z.ZodOptional<z.ZodArray<OtherBrainFoundSchema>>;
  notAnswering: z.ZodOptional<z.ZodArray<z.ZodString>>;
  busy: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  results: z.array(foundEntrySchema),
  /** Each other brain that answered a search across brains. */
  others: z.array(otherBrainFoundSchema).optional(),
  /** The brains that did not answer in time. */
  notAnswering: z.array(z.string()).optional(),
  /** The brains past their limits, by their own say. */
  busy: z.array(z.string()).optional(),
});

/** What a search of the brain found, and of the brains it is connected with when they were asked. */
export type DriveSearchAnswer = z.output<typeof searchAnswerSchema>;

type LinkableBrainSchema = z.ZodObject<{
  domain: z.ZodString;
  name: z.ZodString;
}>;

const linkableBrainSchema: LinkableBrainSchema = z.object({
  /** The brain's domain, as a link names it: `[[@yeehaa.io/…]]`. */
  domain: z.string().min(1),
  /** The name the brain is shown under. */
  name: z.string(),
});

/** A brain this one is connected with, which a note may link to. */
export type LinkableBrain = z.output<LinkableBrainSchema>;

export const brainsAnswerSchema: z.ZodObject<{
  brains: z.ZodArray<LinkableBrainSchema>;
}> = z.object({ brains: z.array(linkableBrainSchema) });

type EntryLinkAnswerSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      title: z.ZodString;
      url: z.ZodURL;
      stale: z.ZodOptional<z.ZodBoolean>;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"copy">;
      title: z.ZodString;
      path: z.ZodString;
      copyId: z.ZodString;
    }>,
    z.ZodObject<{
      status: z.ZodLiteral<"shared">;
      title: z.ZodString;
      text: z.ZodString;
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-answering"> }>,
  ]
>;

export const entryLinkAnswerSchema: EntryLinkAnswerSchema =
  z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      title: z.string(),
      /** Only a web page: the editor opens it. */
      url: httpUrlSchema,
      /** The page the brain last gave: it did not answer now. */
      stale: z.boolean().optional(),
    }),
    z.object({
      status: z.literal("copy"),
      title: z.string(),
      /** The copy's file in the vault: `@brain/type/id.md`. */
      path: z.string(),
      /** The copy's id on the brain. */
      copyId: z.string(),
    }),
    z.object({
      status: z.literal("shared"),
      title: z.string(),
      /** The owner's signed document, to read, never to edit. */
      text: z.string(),
    }),
    z.object({ status: z.literal("not-found") }),
    z.object({ status: z.literal("not-answering") }),
  ]);

/**
 * Where another brain's entry is: its title and page, a copy the brain
 * holds, the text of an entry shared with the brain, that the brain shows
 * no such entry, or that it did not answer.
 */
export type EntryLinkAnswer = z.output<EntryLinkAnswerSchema>;

export const relatedAnswerSchema: z.ZodObject<{
  related: z.ZodArray<RelatedEntrySchema>;
  indexed: z.ZodDefault<z.ZodBoolean>;
  others: z.ZodOptional<z.ZodArray<OtherBrainFoundSchema>>;
  notAnswering: z.ZodOptional<z.ZodArray<z.ZodString>>;
  busy: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  related: z.array(relatedEntrySchema),
  /** False from a brain that keeps no index of meaning: it has nothing to measure by. */
  indexed: z.boolean().default(true),
  /** Each other brain that answered, when they were asked. */
  others: z.array(otherBrainFoundSchema).optional(),
  /** The brains that did not answer in time. */
  notAnswering: z.array(z.string()).optional(),
  /** The brains past their limits, by their own say. */
  busy: z.array(z.string()).optional(),
});

/**
 * What the brain holds nearest to a file, and what the brains it is
 * connected with hold near it when they were asked.
 */
export type DriveRelatedAnswer = z.output<typeof relatedAnswerSchema>;
