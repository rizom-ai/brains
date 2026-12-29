import {
  ENTITY_SHARING_EXTENSION_URI,
  entitySharingRequestSchema,
  SHARED_COPY_ENTITY_TYPE,
  sharedEntityStatement,
  type EntitySharingRequest,
  type EntrySearchAnswer,
  MAX_ENTRY_SEARCH_RESULTS,
  type ResolvedEntry,
  type SharedEntity,
  type SharedEntityListing,
} from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import { z } from "@brains/utils/zod";

const EXTENSIONS_HEADER = "x-a2a-extensions";

const dataPartsSchema = z.looseObject({
  message: z.looseObject({
    parts: z.array(z.looseObject({ kind: z.string(), data: z.unknown() })),
  }),
});

/** Whether a request asks for the entity-sharing extension. */
export function asksForEntitySharing(headers: Headers): boolean {
  return (headers.get(EXTENSIONS_HEADER) ?? "")
    .split(",")
    .some((uri) => uri.trim() === ENTITY_SHARING_EXTENSION_URI);
}

/** The entity a `message/send` names in a data part, when it names one. */
export function entitySharingRequestOf(
  params: unknown,
): EntitySharingRequest | undefined {
  const parsed = dataPartsSchema.safeParse(params);
  if (!parsed.success) return undefined;
  return parsed.data.message.parts
    .filter((part) => part.kind === "data")
    .map((part) => entitySharingRequestSchema.safeParse(part.data))
    .find((request) => request.success)?.data;
}

/**
 * Whether a type holds what an owner can share. A system type holds the
 * brain's own records, which are stored as shared by default and were
 * marked for nobody; a copy taken from another brain is its owner's.
 */
function isShareable(
  entityReads: Pick<
    InterfaceRuntime["entityReads"],
    "hasEntityType" | "getEntityTypeConfig"
  >,
  entityType: string,
): boolean {
  return (
    entityType !== SHARED_COPY_ENTITY_TYPE &&
    entityReads.hasEntityType(entityType) &&
    entityReads.getEntityTypeConfig(entityType).classification !== "system"
  );
}

/** Sign a statement with this brain's key, naming the key. */
export type StatementSigner = (
  statement: string,
) => Promise<{ keyId: string; signature: string }>;

/**
 * The shared entity a peer may take, signed, or nothing. Nothing is the one
 * answer for every miss: a caller who is not trusted, a type the brain does
 * not have or keeps for itself, an entity that is absent, not published,
 * restricted, or public, a copy this brain took from another, or a brain
 * that cannot sign. Only
 * what an owner marked shared is served, and only its own; public entities
 * are pointed to, never copied.
 */
export async function readSharedEntity(
  entityReads: Pick<
    InterfaceRuntime["entityReads"],
    "hasEntityType" | "getEntityTypeConfig" | "getEntity"
  >,
  callerPermissionLevel: UserPermissionLevel,
  request: { entityType: string; id: string } | undefined,
  sign: StatementSigner | undefined,
  now: () => Date = (): Date => new Date(),
): Promise<SharedEntity | undefined> {
  if (!request || !sign || callerPermissionLevel !== "trusted") {
    return undefined;
  }
  if (!isShareable(entityReads, request.entityType)) return undefined;
  const entity = await entityReads.getEntity({
    entityType: request.entityType,
    id: request.id,
    visibilityScope: "shared",
    publishedOnly: true,
    // The stored document: what a copy is, byte for byte.
    source: true,
  });
  if (entity?.visibility !== "shared") return undefined;
  const served = {
    entityType: entity.entityType,
    id: entity.id,
    markdown: entity.content,
    // Of the document served, so the taker can check its copy against it.
    contentHash: computeContentHash(entity.content),
  };
  const signedAt = now().toISOString();
  const signed = await sign(
    sharedEntityStatement({ ...served, attestation: { signedAt } }),
  );
  return { ...served, attestation: { signedAt, ...signed } };
}

/**
 * What this brain shares with a peer it trusts, each entity named and none
 * of its text: its own shared, published entities, of every type. Nothing
 * for a caller it does not trust.
 */
export async function listSharedEntities(
  entityReads: InterfaceRuntime["entityReads"],
  callerPermissionLevel: UserPermissionLevel,
): Promise<SharedEntityListing | undefined> {
  if (callerPermissionLevel !== "trusted") return undefined;
  const types = entityReads
    .getEntityTypes()
    .filter((entityType) => isShareable(entityReads, entityType));
  const byType = await Promise.all(
    types.map((entityType) =>
      entityReads.listEntities({
        entityType,
        options: { filter: { visibilityScope: "shared" }, publishedOnly: true },
      }),
    ),
  );
  return {
    entities: byType
      .flat()
      .filter((entity) => entity.visibility === "shared")
      .map((entity) => {
        const title = entity.metadata["title"] ?? entity.metadata["name"];
        return {
          entityType: entity.entityType,
          id: entity.id,
          title: typeof title === "string" ? title : entity.id,
        };
      }),
  };
}

/** A field an entry holds as text, when it holds one. */
function textField(
  metadata: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = metadata[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Where one of this brain's entries is, for any caller: its title and its
 * page, for an entry that is public, published and has a page on the site.
 * Its text is never in that answer: the page is where it is read. A caller
 * this brain trusts that asks for shared entries is answered for a shared
 * one as `get` answers it, with the signed document. Nothing otherwise, the
 * one answer for every miss.
 */
export async function resolveEntry(
  entityReads: Pick<
    InterfaceRuntime["entityReads"],
    "hasEntityType" | "getEntityTypeConfig" | "getEntity"
  >,
  request: Extract<EntitySharingRequest, { op: "resolve" }>,
  pageUrlOf: InterfaceRuntime["pageUrlOf"],
  caller?: {
    callerPermissionLevel: UserPermissionLevel;
    sign: StatementSigner | undefined;
  },
): Promise<ResolvedEntry | SharedEntity | undefined> {
  const published = await publishedEntry(entityReads, request, pageUrlOf);
  if (published || !request.shared || !caller) return published;
  return readSharedEntity(
    entityReads,
    caller.callerPermissionLevel,
    request,
    caller.sign,
  );
}

/** A public, published entry's title and page, or nothing. */
async function publishedEntry(
  entityReads: Pick<
    InterfaceRuntime["entityReads"],
    "hasEntityType" | "getEntityTypeConfig" | "getEntity"
  >,
  request: { entityType: string; id: string },
  pageUrlOf: InterfaceRuntime["pageUrlOf"],
): Promise<ResolvedEntry | undefined> {
  if (!isShareable(entityReads, request.entityType)) return undefined;
  const entity = await entityReads.getEntity({
    entityType: request.entityType,
    id: request.id,
    visibilityScope: "public",
    publishedOnly: true,
  });
  if (entity?.visibility !== "public") return undefined;
  const url = pageUrlOf(entity);
  if (!url) return undefined;
  const { metadata } = entity;
  const summary =
    textField(metadata, "summary") ?? textField(metadata, "excerpt");
  const publishedAt = textField(metadata, "publishedAt");
  return {
    entityType: entity.entityType,
    id: entity.id,
    title:
      textField(metadata, "title") ?? textField(metadata, "name") ?? entity.id,
    url,
    ...(summary && { summary }),
    ...(publishedAt && { publishedAt }),
  };
}

/** Whether a type keeps a file's bytes, which a search never answers with. */
function storesBytes(
  entityReads: Pick<InterfaceRuntime["entityReads"], "getEntityTypeConfig">,
  entityType: string,
): boolean {
  return (
    entityReads.getEntityTypeConfig(entityType).binaryStorage !== undefined
  );
}

/**
 * The entries of this brain a search by any caller finds, best first, with
 * no language model run: public, published ones, and shared ones too for a caller it
 * trusts, unless that caller asks for public ones only. Each is named with
 * its title, where it matched and its page when it has one; never its text.
 * The brain's own records, copies of other brains' entries and files are
 * never searched. A vector sent beside the words is handed on: the entity
 * service compares it directly when it is of this brain's model, so no
 * embedding call is made, and embeds the words otherwise.
 */
export async function searchEntries(
  entityReads: Pick<
    InterfaceRuntime["entityReads"],
    "hasEntityType" | "getEntityTypes" | "getEntityTypeConfig" | "search"
  >,
  callerPermissionLevel: UserPermissionLevel,
  request: Extract<EntitySharingRequest, { op: "search" }>,
  pageUrlOf: InterfaceRuntime["pageUrlOf"],
): Promise<EntrySearchAnswer> {
  const scope =
    callerPermissionLevel === "trusted" && !request.publicOnly
      ? "shared"
      : "public";
  const searchable = (entityType: string): boolean =>
    isShareable(entityReads, entityType) &&
    !storesBytes(entityReads, entityType);
  const found = await entityReads.search({
    query: request.query,
    options: {
      limit: request.limit ?? MAX_ENTRY_SEARCH_RESULTS,
      // The types left out, not those kept, so the types that opted out of
      // broad search stay out.
      excludeTypes: entityReads
        .getEntityTypes()
        .filter((entityType) => !searchable(entityType)),
      visibilityScope: scope,
      publishedOnly: true,
      ...(request.vector && { vector: request.vector }),
    },
  });
  const visible =
    scope === "shared" ? new Set(["public", "shared"]) : new Set(["public"]);
  return {
    results: found
      .filter(
        ({ entity }) =>
          searchable(entity.entityType) && visible.has(entity.visibility),
      )
      .slice(0, MAX_ENTRY_SEARCH_RESULTS)
      .map(({ entity, score, excerpt }) => {
        const { metadata } = entity;
        // Only a public entry is on the site; a shared one has no page there.
        const url =
          entity.visibility === "public" ? pageUrlOf(entity) : undefined;
        const said = excerpt.trim();
        return {
          entityType: entity.entityType,
          id: entity.id,
          title:
            textField(metadata, "title") ??
            textField(metadata, "name") ??
            entity.id,
          ...(said && { excerpt: said }),
          ...(url && { url }),
          score,
        };
      }),
  };
}
