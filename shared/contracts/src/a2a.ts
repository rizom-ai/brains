import { z } from "@brains/utils/zod";
import { actorRefSchema } from "./actor-ref";
import { SourceCitationSchema } from "./agent-response";
import { defineBusContract, type BusContract } from "./bus-contract";
import { defineChannel, type Channel } from "./channel";
import { httpUrlSchema } from "@brains/utils/http-url";

type A2APeerAnswerSchema = z.ZodObject<{
  state: z.ZodString;
  response: z.ZodString;
  sources: z.ZodArray<typeof SourceCitationSchema>;
}>;

/** What a peer's answer gives the asking brain: its text and its citations. */
export const a2aPeerAnswerSchema: A2APeerAnswerSchema = z.object({
  state: z.string(),
  response: z.string(),
  sources: z.array(SourceCitationSchema),
});

export type A2APeerAnswer = z.output<typeof a2aPeerAnswerSchema>;

/** The exact text a network question sends, including its public-answer request. */
export function networkAskMessage(question: string): string {
  return [
    question,
    "",
    "Asked on behalf of a visitor to another brain's site. Answer briefly, from your own public content, and cite what you draw on.",
  ].join("\n");
}

// The in-process ask carries cancellation through selection and peer I/O.
const askSignalSchema: z.ZodCustom<AbortSignal, AbortSignal> =
  z.custom<AbortSignal>(
    (value) =>
      typeof AbortSignal !== "undefined" && value instanceof AbortSignal,
  );

/** The level of whoever asks: only peers saved for it are asked. */
const askerLevelSchema: z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}> = z.enum(["admin", "trusted", "public"]);

type A2AAskRequestSchema = z.ZodObject<{
  agent: z.ZodString;
  question: z.ZodString;
  userPermissionLevel: z.ZodOptional<typeof askerLevelSchema>;
  /** Use only public contacts and never present this Brain's credentials on a site visitor's behalf. */
  publicOnly: z.ZodOptional<z.ZodLiteral<true>>;
  signal: z.ZodOptional<typeof askSignalSchema>;
}>;

export const a2aAskRequestSchema: A2AAskRequestSchema = z.object({
  agent: z.string().trim().min(1).max(253),
  question: z.string().trim().min(1).max(4_000),
  userPermissionLevel: askerLevelSchema.optional(),
  publicOnly: z.literal(true).optional(),
  signal: askSignalSchema.optional(),
});

/**
 * Ask one saved, approved peer a question within the network-ask budget: one
 * the asker's level may see, and without a level one saved public. The A2A
 * interface owns it; a peer that does not complete its answer is a failure
 * with the reason.
 */
export const a2aAskContract: BusContract<
  A2AAskRequestSchema,
  A2APeerAnswerSchema,
  "request"
> = defineBusContract({
  channel: "a2a:ask:request",
  request: a2aAskRequestSchema,
  response: a2aPeerAnswerSchema,
  delivery: "request",
});

type A2ATurnRequestSchema = z.ZodObject<{
  agent: z.ZodString;
  message: z.ZodString;
}>;

export const a2aTurnRequestSchema: A2ATurnRequestSchema = z.object({
  agent: z.string().trim().min(1).max(253),
  message: z.string().trim().min(1).max(32_000),
});

/**
 * Put one turn of an exchange to a saved, approved peer, within the turn
 * budget. Unlike an ask, the message reaches the peer as written and may
 * carry what other peers answered, so it is longer than a question and says
 * itself what kind of answer it wants. It carries no level, so
 * only peers saved public are reached, and a peer that does not complete its
 * answer is a failure with the reason.
 */
export const a2aTurnContract: BusContract<
  A2ATurnRequestSchema,
  A2APeerAnswerSchema,
  "request"
> = defineBusContract({
  channel: "a2a:turn:request",
  request: a2aTurnRequestSchema,
  response: a2aPeerAnswerSchema,
  delivery: "request",
});

type A2AAgentsRequestSchema = z.ZodObject<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  actor: z.ZodOptional<typeof actorRefSchema>;
  interfaceType: z.ZodOptional<z.ZodString>;
  userPermissionLevel: typeof askerLevelSchema;
}>;

/**
 * The entity and person a Studio call is about, carried for the record, and
 * the author's level: the saved agents listed and called are the ones it can
 * see.
 */
export const a2aAgentsRequestSchema: A2AAgentsRequestSchema = z.object({
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  actor: actorRefSchema.optional(),
  interfaceType: z.string().optional(),
  userPermissionLevel: askerLevelSchema,
});

type A2ACallRequestSchema = z.ZodObject<
  {
    agent: z.ZodString;
    instruction: z.ZodString;
    selection: z.ZodString;
  } & A2AAgentsRequestSchema["shape"]
>;

export const a2aCallRequestSchema: A2ACallRequestSchema = z.object({
  agent: z.string().trim().min(1).max(253),
  instruction: z.string().trim().min(1).max(2_000),
  selection: z.string().min(1).max(8_000),
  ...a2aAgentsRequestSchema.shape,
});

/**
 * Ask one saved, approved agent about selected markdown, through the same
 * validation, signing and network path as `agent_call`.
 */
export const a2aCallContract: BusContract<
  A2ACallRequestSchema,
  A2APeerAnswerSchema,
  "request"
> = defineBusContract({
  channel: "a2a:call:request",
  request: a2aCallRequestSchema,
  response: a2aPeerAnswerSchema,
  delivery: "request",
});

type A2AAgentsResponseSchema = z.ZodObject<{
  agents: z.ZodArray<z.ZodObject<{ id: z.ZodString; label: z.ZodString }>>;
}>;

export const a2aAgentsResponseSchema: A2AAgentsResponseSchema = z.object({
  agents: z.array(z.object({ id: z.string(), label: z.string() })),
});

export type A2ADirectoryAgent = z.output<
  typeof a2aAgentsResponseSchema
>["agents"][number];

/** The approved agents a Studio author may ask, sorted by label. */
export const a2aAgentsContract: BusContract<
  A2AAgentsRequestSchema,
  A2AAgentsResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:call:agents",
  request: a2aAgentsRequestSchema,
  response: a2aAgentsResponseSchema,
  delivery: "request",
});

/**
 * The runtime-state namespace that holds which peers this brain may
 * contact: one record per approved peer, keyed by its domain. It is runtime
 * state so that nothing written as content can approve a peer; the agent
 * directory writes it and the A2A client reads it.
 */
export const A2A_CONTACT_APPROVALS_NAMESPACE = "a2a.contact-approvals";

type A2AContactApprovalSchema = z.ZodObject<{
  approvedAt: z.ZodString;
  approvedBy: z.ZodOptional<z.ZodString>;
}>;

/** An admin's approval of this brain contacting a peer. */
export const a2aContactApprovalSchema: A2AContactApprovalSchema = z.object({
  approvedAt: z.string(),
  /** The user who approved, when a signed-in user did. */
  approvedBy: z.string().optional(),
});

export type A2AContactApproval = z.output<typeof a2aContactApprovalSchema>;

/**
 * The A2A extension a brain declares on its Agent Card to serve its shared
 * entities to peers it trusts. A request activates it with the
 * `X-A2A-Extensions` header and names what it wants in a data part of an
 * ordinary `message/send`; it is answered before any model sees it.
 */
export const ENTITY_SHARING_EXTENSION_URI =
  "https://rizom.ai/ext/entity-sharing/v1";

/** The JSON-RPC method a brain asks a peer for its fuller, signed-caller Agent Card with. */
export const A2A_EXTENDED_CARD_METHOD = "agent/getAuthenticatedExtendedCard";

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

/** The most entries one brain answers a search of it with. */
export const MAX_ENTRY_SEARCH_RESULTS = 10;
/** The longest search one brain asks another, in characters. */
export const MAX_ENTRY_SEARCH_QUERY = 500;

/** The most numbers a search's vector holds: more than any model makes. */
export const MAX_ENTRY_SEARCH_VECTOR_DIMENSIONS = 8_192;

type EntrySearchVectorSchema = z.ZodObject<{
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
type OptionalEntrySearchVectorSchema = z.ZodCatch<
  z.ZodOptional<EntrySearchVectorSchema>
>;

const optionalEntrySearchVectorSchema: OptionalEntrySearchVectorSchema =
  entrySearchVectorSchema.optional().catch(undefined);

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

type SharedEntitySchema = z.ZodObject<{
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

type PeerRefusedSchema = z.ZodObject<{
  status: z.ZodLiteral<"refused">;
  code: z.ZodString;
  error: z.ZodString;
}>;

/** Why a peer was not asked, or why its answer could not be read. */
const peerRefusedSchema: PeerRefusedSchema = z.object({
  status: z.literal("refused"),
  code: z.string(),
  error: z.string(),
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

type TrustedSkillSchema = z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  description: z.ZodString;
  tags: z.ZodArray<z.ZodString>;
}>;

/** One skill a peer shows only the brains it trusts, as its card lists it. */
export const trustedSkillSchema: TrustedSkillSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
});

export type TrustedSkill = z.output<typeof trustedSkillSchema>;

type TrustedSkillsAskResponseSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"found">;
      skills: z.ZodArray<TrustedSkillSchema>;
    }>,
    PeerRefusedSchema,
  ]
>;

/**
 * What asking a peer for its trusted-only skills comes to: the skills its
 * fuller card lists beyond its public one (none when it does not trust this
 * brain or offers no fuller card), or why the peer was not asked or could
 * not be read.
 */
export const trustedSkillsAskResponseSchema: TrustedSkillsAskResponseSchema =
  z.discriminatedUnion("status", [
    z.object({
      status: z.literal("found"),
      skills: z.array(trustedSkillSchema),
    }),
    peerRefusedSchema,
  ]);

export type TrustedSkillsAskResponse = z.output<
  typeof trustedSkillsAskResponseSchema
>;

/** Ask a saved, approved peer for the skills it shows only brains it trusts. */
export const a2aTrustedSkillsContract: BusContract<
  z.ZodObject<{ agent: z.ZodString }>,
  TrustedSkillsAskResponseSchema,
  "request"
> = defineBusContract({
  channel: "a2a:trusted-skills:get",
  request: z.object({ agent: z.string().min(1) }),
  response: trustedSkillsAskResponseSchema,
  delivery: "request",
});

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

type PermissionLevelSchema = z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}>;

type ConnectedBrainsResponseSchema = z.ZodObject<{
  brains: z.ZodArray<z.ZodObject<{ domain: z.ZodString; name: z.ZodString }>>;
}>;

/**
 * The brains a person may link to: the approved, non-archived ones this
 * brain is connected with, as that person may see them, each by its domain
 * and the name this brain shows it under.
 */
export const connectedBrainsContract: BusContract<
  z.ZodObject<{ userPermissionLevel: PermissionLevelSchema }>,
  ConnectedBrainsResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent-discovery:brains",
  request: z.object({
    /** The level of the person asking, here. */
    userPermissionLevel: z.enum(["admin", "trusted", "public"]),
  }),
  response: z.object({
    brains: z.array(z.object({ domain: z.string().min(1), name: z.string() })),
  }),
  delivery: "request",
});

export type ConnectedBrains = z.output<typeof connectedBrainsContract.response>;

/** A private, account-owned review. Never the guest or Studio transport. */
export const consultationInterfaceType = "web-chat-consultation";

/** Local directory lookup only. Does not contact peers or mint an approval. */
export const consultationPeersContract: BusContract<
  z.ZodObject<{ question: z.ZodString }>,
  ConnectedBrainsResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent:consultation-peers",
  request: z.object({ question: z.string().trim().min(1).max(4000) }),
  response: connectedBrainsContract.response,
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

export const a2aPeerTrustChangedPayloadSchema: z.ZodObject<{
  domain: z.ZodString;
  level: z.ZodEnum<{ trusted: "trusted"; public: "public" }>;
}> = z.object({
  domain: z.string().min(1),
  level: z.enum(["trusted", "public"]),
});

export type A2APeerTrustChangedPayload = z.output<
  typeof a2aPeerTrustChangedPayloadSchema
>;

/**
 * A peer brain's inbound trust changed: granted at `trusted`, or revoked
 * back to `public`. Heard by what keeps per-peer state, such as the room a
 * homeserver keeps for each trusted peer.
 */
export const a2aPeerTrustChangedChannel: Channel<
  A2APeerTrustChangedPayload,
  unknown,
  "a2a:peer-trust-changed"
> = defineChannel("a2a:peer-trust-changed", a2aPeerTrustChangedPayloadSchema);
