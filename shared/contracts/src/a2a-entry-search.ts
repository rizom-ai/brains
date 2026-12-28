import { z } from "@brains/utils/zod";
import { peerRefusedSchema, type PeerRefusedSchema } from "./a2a-peer-refusal";
import { defineBusContract, type BusContract } from "./bus-contract";

/** The most entries one brain answers a search of it with. */
export const MAX_ENTRY_SEARCH_RESULTS = 10;
/** The longest search one brain asks another, in characters. */
export const MAX_ENTRY_SEARCH_QUERY = 500;

/** The most numbers a search's vector holds: more than any model makes. */
export const MAX_ENTRY_SEARCH_VECTOR_DIMENSIONS = 8_192;

export type EntrySearchVectorSchema = z.ZodObject<{
  model: z.ZodString;
  dimensions: z.ZodNumber;
  promptRevision: z.ZodNumber;
  values: z.ZodArray<z.ZodNumber>;
}>;

/**
 * A search's meaning: the vector of exactly the words sent as its query,
 * with the model that made it, the vector's size and the revision of the
 * text the model was given. A brain that indexes with the same model, size
 * and revision compares it directly and embeds nothing; any other brain
 * searches the words. It is never the vector of a stored entry, which
 * carries the whole entry's meaning.
 */
export const entrySearchVectorSchema: EntrySearchVectorSchema = z
  .object({
    /** Canonical `provider:model`. */
    model: z.string().min(1),
    dimensions: z.number().int().min(1).max(MAX_ENTRY_SEARCH_VECTOR_DIMENSIONS),
    promptRevision: z.number().int().nonnegative(),
    // Finite numbers only: Zod refuses NaN and the infinities.
    values: z.array(z.number()).max(MAX_ENTRY_SEARCH_VECTOR_DIMENSIONS),
  })
  .refine((vector) => vector.values.length === vector.dimensions, {
    message: "A vector holds as many numbers as its dimensions",
  });

export type EntrySearchVector = z.output<typeof entrySearchVectorSchema>;

/**
 * A search's vector, or nothing when it cannot be read, so the words are
 * searched as from a brain that sent none.
 */
export type OptionalEntrySearchVectorSchema = z.ZodCatch<
  z.ZodOptional<EntrySearchVectorSchema>
>;

export const optionalEntrySearchVectorSchema: OptionalEntrySearchVectorSchema =
  entrySearchVectorSchema.optional().catch(undefined);

type EntrySearchResultSchema = z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  title: z.ZodString;
  excerpt: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodURL>;
  score: z.ZodNumber;
}>;

/**
 * One of a brain's entries a search found: its title, where it matched and
 * its page when it has one. Never its text.
 */
export const entrySearchResultSchema: EntrySearchResultSchema = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  title: z.string(),
  excerpt: z.string().optional(),
  url: z.url().optional(),
  /** How well it matches; higher is better. */
  score: z.number(),
});

export type EntrySearchResult = z.output<typeof entrySearchResultSchema>;

type EntrySearchAnswerSchema = z.ZodObject<{
  results: z.ZodArray<EntrySearchResultSchema>;
}>;

/** What a brain answers a search of its entries with, best first. */
export const entrySearchAnswerSchema: EntrySearchAnswerSchema = z.object({
  results: z.array(entrySearchResultSchema).max(MAX_ENTRY_SEARCH_RESULTS),
});

export type EntrySearchAnswer = z.output<typeof entrySearchAnswerSchema>;

type EntrySearchRequestSchema = z.ZodObject<{
  brain: z.ZodString;
  query: z.ZodString;
  limit: z.ZodOptional<z.ZodNumber>;
  publicOnly: z.ZodOptional<z.ZodBoolean>;
  vector: z.ZodOptional<EntrySearchVectorSchema>;
}>;

type EntrySearchResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      results: EntrySearchAnswerSchema["shape"]["results"];
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    z.ZodObject<
      PeerRefusedSchema["shape"] & {
        retryAfterSeconds: z.ZodOptional<z.ZodNumber>;
      }
    >,
  ]
>;

/**
 * What searching a brain comes to: what it found, its one answer for a
 * brain that does not search (one from before it could), or why it could
 * not be asked or read. A brain past its limits is refused as `busy`, with
 * how long until it takes searches again.
 */
export const entrySearchResponseSchema: EntrySearchResponseSchema =
  z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      results: entrySearchAnswerSchema.shape.results,
    }),
    z.object({ status: z.literal("not-found") }),
    peerRefusedSchema.extend({
      retryAfterSeconds: z.number().int().nonnegative().optional(),
    }),
  ]);

export type EntrySearchResponse = z.output<typeof entrySearchResponseSchema>;

/**
 * Search any brain, by its domain, for its entries that match the words a
 * person typed: its public ones, and its shared ones too when it trusts this
 * brain. No language model runs on either side; the words may go with
 * their vector, which a brain on the same model compares directly.
 */
export const a2aEntrySearchContract: BusContract<
  EntrySearchRequestSchema,
  EntrySearchResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:entry:search",
  request: z.object({
    brain: z.string().min(1),
    query: z.string().trim().min(1).max(MAX_ENTRY_SEARCH_QUERY),
    limit: z.number().int().min(1).max(MAX_ENTRY_SEARCH_RESULTS).optional(),
    publicOnly: z.boolean().optional(),
    /** The vector of exactly `query`, sent beside it. */
    vector: entrySearchVectorSchema.optional(),
  }),
  response: entrySearchResponseSchema,
  delivery: "request",
});

type BrainFoundEntrySchema = z.ZodObject<{
  address: z.ZodString;
  title: z.ZodString;
  excerpt: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodURL>;
  score: z.ZodNumber;
}>;

type EntrySearchAcrossBrainsRequestSchema = z.ZodObject<{
  query: z.ZodString;
  limit: z.ZodOptional<z.ZodNumber>;
  brains: z.ZodUnion<[z.ZodLiteral<"all">, z.ZodArray<z.ZodString>]>;
  userPermissionLevel: z.ZodEnum<{
    admin: "admin";
    trusted: "trusted";
    public: "public";
  }>;
}>;

type EntrySearchAcrossBrainsResponseSchema = z.ZodObject<{
  others: z.ZodArray<
    z.ZodObject<{
      brain: z.ZodString;
      results: z.ZodArray<BrainFoundEntrySchema>;
    }>
  >;
  notAnswering: z.ZodArray<z.ZodString>;
  busy: z.ZodArray<z.ZodString>;
}>;

/**
 * Search the brains this brain is connected with, in parallel, for the
 * words a person typed: every approved, non-archived one (`all`), or those
 * of them named by domain. Each answer is that brain's, its entries named by
 * their address; a brain slow to answer is named as not answering, and one
 * past its limits as busy. Only the words leave the brain, or a note's title
 * and opening for Related across brains; a person below trusted here hears
 * only what each brain shows anyone.
 */
export const entrySearchAcrossBrainsContract: BusContract<
  EntrySearchAcrossBrainsRequestSchema,
  EntrySearchAcrossBrainsResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent-discovery:entry:search",
  request: z.object({
    query: z.string().trim().min(1).max(MAX_ENTRY_SEARCH_QUERY),
    limit: z.number().int().min(1).max(MAX_ENTRY_SEARCH_RESULTS).optional(),
    brains: z.union([z.literal("all"), z.array(z.string().min(1))]),
    /** The level of the person searching, here. */
    userPermissionLevel: z.enum(["admin", "trusted", "public"]),
  }),
  response: z.object({
    others: z.array(
      z.object({
        /** The brain's domain. */
        brain: z.string().min(1),
        results: z.array(
          z.object({
            /** The entry's address: `@brain/type/id`. */
            address: z.string().min(1),
            title: z.string(),
            excerpt: z.string().optional(),
            url: z.url().optional(),
            score: z.number(),
          }),
        ),
      }),
    ),
    notAnswering: z.array(z.string()),
    busy: z.array(z.string()),
  }),
  delivery: "request",
});

export type EntrySearchAcrossBrainsResponse = z.output<
  typeof entrySearchAcrossBrainsContract.response
>;
