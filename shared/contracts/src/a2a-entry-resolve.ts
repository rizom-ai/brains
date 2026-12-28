import { z } from "@brains/utils/zod";
import { httpUrlSchema } from "@brains/utils/http-url";
import type { PermissionLevelSchema } from "./a2a-connected-brains";
import {
  sharedEntitySchema,
  type SharedEntitySchema,
} from "./a2a-entity-sharing";
import { peerRefusedSchema, type PeerRefusedSchema } from "./a2a-peer-refusal";
import { defineBusContract, type BusContract } from "./bus-contract";

type ResolvedEntrySchema = z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  title: z.ZodString;
  url: z.ZodURL;
  summary: z.ZodOptional<z.ZodString>;
  publishedAt: z.ZodOptional<z.ZodString>;
}>;

/**
 * Where one of a brain's public, published entries is: its title and its
 * page, and what a link to it may show beside them. Never its text.
 */
export const resolvedEntrySchema: ResolvedEntrySchema = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  title: z.string(),
  url: httpUrlSchema,
  summary: z.string().optional(),
  publishedAt: z.string().optional(),
});

export type ResolvedEntry = z.output<typeof resolvedEntrySchema>;

type EntryResolveRequestSchema = z.ZodObject<{
  brain: z.ZodString;
  entityType: z.ZodString;
  id: z.ZodString;
  shared: z.ZodOptional<z.ZodBoolean>;
}>;

type EntryResolveResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ status: z.ZodLiteral<"found">; entry: ResolvedEntrySchema }>,
    z.ZodObject<{ status: z.ZodLiteral<"shared">; entity: SharedEntitySchema }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    PeerRefusedSchema,
  ]
>;

/**
 * What asking a brain where its entry is comes to: the entry's title and
 * page, a shared entry's signed document when it was asked for and the
 * brain trusts this one, the brain's one answer for an entry it does not
 * show, or why the brain could not be asked or read.
 */
export const entryResolveResponseSchema: EntryResolveResponseSchema =
  z.discriminatedUnion("status", [
    z.object({ status: z.literal("found"), entry: resolvedEntrySchema }),
    z.object({ status: z.literal("shared"), entity: sharedEntitySchema }),
    z.object({ status: z.literal("not-found") }),
    peerRefusedSchema,
  ]);

export type EntryResolveResponse = z.output<typeof entryResolveResponseSchema>;

/**
 * Ask any brain, by its domain, where one of its public entries is. The
 * brain need not be saved or approved: a public entry is on its site for
 * anyone already. With `shared`, a brain that trusts this one answers for
 * a shared entry with its signed document.
 */
export const a2aEntryResolveContract: BusContract<
  EntryResolveRequestSchema,
  EntryResolveResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:entry:resolve",
  request: z.object({
    brain: z.string().min(1),
    entityType: z.string().min(1),
    id: z.string().min(1),
    shared: z.boolean().optional(),
  }),
  response: entryResolveResponseSchema,
  delivery: "request",
});

type EntryLinkResolveResponseSchema = z.ZodDiscriminatedUnion<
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

type EntryLinkResolveRequestSchema = z.ZodObject<{
  address: z.ZodString;
  userPermissionLevel: PermissionLevelSchema;
  readable: z.ZodOptional<z.ZodBoolean>;
}>;

/**
 * Where the entry a link names on another brain is, for a person following
 * it: its title and page, from what this brain last heard when it has that,
 * else asked of the brain now. `stale` when the brain did not answer and the
 * page is the one it last gave; `not-found` when it shows no such entry, and
 * `not-answering` when it did not answer and never gave one. Asked by an
 * editor that can show an entry's text (`readable`), it answers first with a
 * copy this brain holds, as the person may see it (`copy`: its file on the
 * drive and its entry here), and with the signed text of an entry a brain
 * shares with this one (`shared`), for a person at trusted or above.
 */
export const entryLinkResolveContract: BusContract<
  EntryLinkResolveRequestSchema,
  EntryLinkResolveResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent-discovery:entry:resolve",
  request: z.object({
    /** The entry's address: `@brain/type/id`. */
    address: z.string().min(1).max(1024),
    /** The level of the person asking, here. */
    userPermissionLevel: z.enum(["admin", "trusted", "public"]),
    /** The asking editor opens a copy held here and shows a shared entry's text. */
    readable: z.boolean().optional(),
  }),
  response: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      title: z.string(),
      url: httpUrlSchema,
      stale: z.boolean().optional(),
    }),
    z.object({
      status: z.literal("copy"),
      title: z.string(),
      /** Where the drive serves the copy: `@brain/type/id.md`. */
      path: z.string(),
      /** The copy's id here. */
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
  ]),
  delivery: "request",
});

export type EntryLinkResolution = z.output<
  typeof entryLinkResolveContract.response
>;
