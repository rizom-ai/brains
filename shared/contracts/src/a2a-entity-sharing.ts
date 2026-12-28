import { z } from "@brains/utils/zod";
import {
  MAX_ENTRY_SEARCH_QUERY,
  MAX_ENTRY_SEARCH_RESULTS,
  optionalEntrySearchVectorSchema,
  type OptionalEntrySearchVectorSchema,
} from "./a2a-entry-search";
import { peerRefusedSchema, type PeerRefusedSchema } from "./a2a-peer-refusal";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * The A2A extension a brain declares on its Agent Card to serve its shared
 * entities to peers it trusts. A request activates it with the
 * `X-A2A-Extensions` header and names what it wants in a data part of an
 * ordinary `message/send`; it is answered before any model sees it.
 */
export const ENTITY_SHARING_EXTENSION_URI =
  "https://rizom.ai/ext/entity-sharing/v1";

type EntitySharingGetSchema = z.ZodObject<{
  op: z.ZodLiteral<"get">;
  entityType: z.ZodString;
  id: z.ZodString;
}>;

type EntitySharingResolveSchema = z.ZodObject<{
  op: z.ZodLiteral<"resolve">;
  entityType: z.ZodString;
  id: z.ZodString;
  shared: z.ZodOptional<z.ZodBoolean>;
}>;

type EntitySharingSearchSchema = z.ZodObject<{
  op: z.ZodLiteral<"search">;
  query: z.ZodString;
  limit: z.ZodOptional<z.ZodNumber>;
  publicOnly: z.ZodOptional<z.ZodBoolean>;
  vector: OptionalEntrySearchVectorSchema;
}>;

type EntitySharingRequestSchema = z.ZodDiscriminatedUnion<
  [
    EntitySharingGetSchema,
    z.ZodObject<{ op: z.ZodLiteral<"list"> }>,
    EntitySharingResolveSchema,
    EntitySharingSearchSchema,
  ]
>;

/**
 * What a brain is asked over the entity-sharing extension: where one of
 * its entries is (`resolve`, of anyone, with a shared entry's signed text
 * for a peer it trusts), which of its entries match the
 * words a person typed (`search`, of anyone, for what the asker may see),
 * or, of a peer it trusts, one shared entity by its type and id, or the list
 * of what it shares with the asker.
 */
export const entitySharingRequestSchema: EntitySharingRequestSchema =
  z.discriminatedUnion("op", [
    z.object({
      op: z.literal("get"),
      entityType: z.string().min(1),
      id: z.string().min(1),
    }),
    z.object({ op: z.literal("list") }),
    z.object({
      op: z.literal("resolve"),
      entityType: z.string().min(1),
      id: z.string().min(1),
      /**
       * A shared entry's signed document too, as `get` serves it, when the
       * asker is trusted. A brain from before drops the key and answers
       * public entries only, as an asker from before is answered.
       */
      shared: z.boolean().optional(),
    }),
    z.object({
      op: z.literal("search"),
      /**
       * The words the person typed, or, for Related across brains, the
       * title and opening of the note they are in; never the whole note.
       */
      query: z.string().trim().min(1).max(MAX_ENTRY_SEARCH_QUERY),
      limit: z.number().int().min(1).max(MAX_ENTRY_SEARCH_RESULTS).optional(),
      /**
       * Only what anyone may see, though the asking brain is trusted: the
       * person it asks for is not.
       */
      publicOnly: z.boolean().optional(),
      /**
       * The query's meaning, for a brain on the same model to compare
       * directly. A brain from before vectors drops it as an unknown key and
       * searches the words, which always go too.
       */
      vector: optionalEntrySearchVectorSchema,
    }),
  ]);

type SharedEntityListingSchema = z.ZodObject<{
  entities: z.ZodArray<
    z.ZodObject<{
      entityType: z.ZodString;
      id: z.ZodString;
      title: z.ZodString;
    }>
  >;
}>;

/** What a brain shares with the asker: each entity named, none of its text. */
export const sharedEntityListingSchema: SharedEntityListingSchema = z.object({
  entities: z.array(
    z.object({
      entityType: z.string().min(1),
      id: z.string().min(1),
      title: z.string(),
    }),
  ),
});

export type SharedEntityListing = z.output<typeof sharedEntityListingSchema>;

export type EntitySharingRequest = z.output<typeof entitySharingRequestSchema>;

/**
 * The type a brain keeps its copies of other brains' entities as. Named
 * here because both sides of an exchange know it: the brain that takes a
 * copy stores it as one, and a brain that serves never serves one onward.
 */
export const SHARED_COPY_ENTITY_TYPE = "shared-copy";

type SharedEntityAttestationSchema = z.ZodObject<{
  signedAt: z.ZodString;
  keyId: z.ZodString;
  signature: z.ZodString;
}>;

/**
 * The owner's signature over what it served: the entity's type, id and
 * content hash, and the time, signed with the brain key it publishes for
 * A2A. Anyone holding that key can check a copy against it.
 */
export const sharedEntityAttestationSchema: SharedEntityAttestationSchema =
  z.object({
    signedAt: z.string().min(1),
    /** The signing key, as the owner's JWKS names it. */
    keyId: z.string().min(1),
    signature: z.string().min(1),
  });

export type SharedEntityAttestation = z.output<
  typeof sharedEntityAttestationSchema
>;

export type SharedEntitySchema = z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  markdown: z.ZodString;
  contentHash: z.ZodString;
  attestation: SharedEntityAttestationSchema;
}>;

/**
 * A shared entity as its owner serves it: its stored document, that
 * document's hash, and the owner's signature over the hash.
 */
export const sharedEntitySchema: SharedEntitySchema = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  markdown: z.string(),
  /** The SHA-256 of `markdown`, in hex. */
  contentHash: z.string().min(1),
  attestation: sharedEntityAttestationSchema,
});

export type SharedEntity = z.output<typeof sharedEntitySchema>;

/** The statement an owner signs for an entity it serves. */
export function sharedEntityStatement(entity: {
  entityType: string;
  id: string;
  contentHash: string;
  attestation: { signedAt: string };
}): string {
  return [
    ENTITY_SHARING_EXTENSION_URI,
    entity.entityType,
    entity.id,
    entity.contentHash,
    entity.attestation.signedAt,
  ].join("\n");
}

type SharedEntityAskRequestSchema = z.ZodObject<{
  agent: z.ZodString;
  entityType: z.ZodString;
  id: z.ZodString;
}>;

const sharedEntityAskRequestSchema: SharedEntityAskRequestSchema = z.object({
  /** The saved, approved peer to ask, by its id. */
  agent: z.string().min(1),
  entityType: z.string().min(1),
  id: z.string().min(1),
});

type SharedEntityAskResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ status: z.ZodLiteral<"found">; entity: SharedEntitySchema }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    PeerRefusedSchema,
  ]
>;

/**
 * What asking a peer for a shared entity comes to: the entity, the peer's
 * one answer for anything it will not serve, or why the peer was not asked
 * or could not be read.
 */
export const sharedEntityAskResponseSchema: SharedEntityAskResponseSchema =
  z.discriminatedUnion("status", [
    z.object({ status: z.literal("found"), entity: sharedEntitySchema }),
    z.object({ status: z.literal("not-found") }),
    peerRefusedSchema,
  ]);

export type SharedEntityAskResponse = z.output<
  typeof sharedEntityAskResponseSchema
>;

/** Ask a saved, approved peer for one of its shared entities. */
export const a2aSharedEntityContract: BusContract<
  SharedEntityAskRequestSchema,
  SharedEntityAskResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:shared-entity:get",
  request: sharedEntityAskRequestSchema,
  response: sharedEntityAskResponseSchema,
  delivery: "request",
});

type SharedEntityListAskRequestSchema = z.ZodObject<{ agent: z.ZodString }>;

type SharedEntityListAskResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      entities: SharedEntityListingSchema["shape"]["entities"];
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"not-found"> }>,
    PeerRefusedSchema,
  ]
>;

export const sharedEntityListAskResponseSchema: SharedEntityListAskResponseSchema =
  z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      entities: sharedEntityListingSchema.shape.entities,
    }),
    z.object({ status: z.literal("not-found") }),
    peerRefusedSchema,
  ]);

export type SharedEntityListAskResponse = z.output<
  typeof sharedEntityListAskResponseSchema
>;

/** Ask a saved, approved peer what it shares with this brain. */
export const a2aSharedEntityListContract: BusContract<
  SharedEntityListAskRequestSchema,
  SharedEntityListAskResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:shared-entity:list",
  request: z.object({ agent: z.string().min(1) }),
  response: sharedEntityListAskResponseSchema,
  delivery: "request",
});
