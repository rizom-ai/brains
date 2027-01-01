import {
  distinctBrains,
  isVisibleWithinScope,
  normalizeContentVisibility,
} from "@brains/contracts";
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { EntityDB } from "./db";
import { brainsBehind } from "./peer-content-reads";
import { entities } from "./schema/entities";
import type {
  BaseEntity,
  ContentVisibility,
  DeleteEntityRequest,
  EntityRegistry,
} from "./types";

/** The type every language version is stored as. */
export const TRANSLATION_TYPE = "translation";

/**
 * The rows whose id starts with this, and what of their id comes after it.
 * The database counts the characters itself: an emoji is one to it, and two
 * to JavaScript.
 */
function namedAfter(prefix: string): { matches: SQL; rest: SQL } {
  return {
    matches: sql`substr(${entities.id}, 1, length(${prefix})) = ${prefix}`,
    rest: sql`substr(${entities.id}, length(${prefix}) + 1)`,
  };
}

/** The entry a language version is of, by its id. */
export function versionedEntry(id: string): DeleteEntityRequest {
  const [entityType = "", ...rest] = id.split(":");
  return { entityType, id: rest.slice(0, -1).join(":") };
}

/**
 * An entry's language versions, as stored: the `translation` rows named
 * `<type>:<entry id>:<language>`, never those of an entry nested under
 * it. None for a type that translates nothing.
 */
export async function versionsOf(
  entityRegistry: EntityRegistry,
  entityType: string,
  entityId: string,
  db: Pick<EntityDB, "select">,
): Promise<Array<{ id: string; visibility: string }>> {
  if (
    entityType === TRANSLATION_TYPE ||
    entityRegistry.getEntityTypeConfig(entityType).translatable !== true
  )
    return [];
  const named = namedAfter(`${entityType}:${entityId}:`);
  return db
    .select({ id: entities.id, visibility: entities.visibility })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, TRANSLATION_TYPE),
        named.matches,
        sql`instr(${named.rest}, ':') = 0`,
      ),
    );
}

/** The entities that quote an entry's text, by the types that say they do. */
export async function quotingOf(
  entityRegistry: EntityRegistry,
  entityType: string,
  entityId: string,
  db: Pick<EntityDB, "select">,
): Promise<Array<{ entityType: string; id: string }>> {
  const found = await Promise.all(
    entityRegistry.getAllEntityTypes().map(async (type) => {
      const fields = entityRegistry.getEntityTypeConfig(type).quotesEntry;
      if (!fields) return [];
      const field = (name: string): SQL =>
        sql`json_extract(${entities.metadata}, ${`$.${name}`})`;
      return db
        .select({ entityType: entities.entityType, id: entities.id })
        .from(entities)
        .where(
          and(
            eq(entities.entityType, type),
            eq(field(fields.typeField), entityType),
            eq(field(fields.idField), entityId),
          ),
        );
    }),
  );
  return found.flat();
}

/** The entry something follows, and who may read it now. */
export interface FollowedEntry {
  /** A language version says what its entry says; a quote holds a passage. */
  as: "version" | "quote";
  entityType: string;
  id: string;
  /** None while the entry is not stored. */
  stored: EntryPolicy | undefined;
}

/** Who may read a stored entry, and the brains whose words it may hold. */
export interface EntryPolicy {
  visibility: ContentVisibility;
  brains: string[];
  groups?: string[] | undefined;
}

/** What of a stored entity says which entry it follows. */
export type Follower = Pick<BaseEntity, "entityType" | "id"> & {
  metadata: Record<string, unknown>;
};

/** Where the entry is that an entity is a version of, or quotes. */
function followedAddress(
  entityRegistry: EntityRegistry,
  { entityType, id, metadata }: Follower,
): Omit<FollowedEntry, "stored"> | undefined {
  if (entityType === TRANSLATION_TYPE)
    return { as: "version", ...versionedEntry(id) };
  const fields = entityRegistry.getEntityTypeConfig(entityType).quotesEntry;
  return (
    fields && {
      as: "quote",
      entityType: String(metadata[fields.typeField]),
      id: String(metadata[fields.idField]),
    }
  );
}

/**
 * The entry an entity follows, as it is stored now: what it is a language
 * version of, or quotes. None for an entity that follows none.
 */
export async function followedEntry(
  entityRegistry: EntityRegistry,
  follower: Follower,
  db: Pick<EntityDB, "select">,
): Promise<FollowedEntry | undefined> {
  const address = followedAddress(entityRegistry, follower);
  return (
    address && {
      ...address,
      stored: await entryPolicy(address.entityType, address.id, db),
    }
  );
}

/** Who may read an entry as it is stored now; none when it is not stored. */
export async function entryPolicy(
  entityType: string,
  id: string,
  db: Pick<EntityDB, "select">,
): Promise<EntryPolicy | undefined> {
  const [entry] = await db
    .select({
      entityType: entities.entityType,
      metadata: entities.metadata,
      visibility: entities.visibility,
      fromBrains: entities.fromBrains,
    })
    .from(entities)
    .where(and(eq(entities.entityType, entityType), eq(entities.id, id)))
    .limit(1);
  return (
    entry && {
      visibility: normalizeContentVisibility(entry.visibility),
      brains: brainsBehind(entry),
    }
  );
}

/**
 * Who may read an entity beside its entry: nobody who may not read the
 * entry. It is only ever held narrower; a type kept at one visibility stays
 * at that one.
 */
export function visibilityBeside(
  entityRegistry: EntityRegistry,
  entityType: string,
  own: ContentVisibility,
  entry: ContentVisibility,
): ContentVisibility {
  const { fixedVisibility } = entityRegistry.getEntityTypeConfig(entityType);
  // What the scope of the entry admits is as wide as the entry, or wider.
  return fixedVisibility === undefined && isVisibleWithinScope(own, entry)
    ? entry
    : own;
}

/**
 * An entity as the entry it follows allows: read by nobody who may not read
 * that entry, and a version written from the brains its entry was. The
 * brains behind what it quotes are settled with its own.
 */
export function heldToEntry<T extends BaseEntity>(
  entityRegistry: EntityRegistry,
  entity: T,
  entry: FollowedEntry | undefined,
): T {
  if (!entry?.stored) return entity;
  const { visibility, brains } = entry.stored;
  return {
    ...entity,
    visibility: visibilityBeside(
      entityRegistry,
      entity.entityType,
      entity.visibility,
      visibility,
    ),
    ...(entry.as === "version" &&
      brains.length > 0 && {
        fromBrains: distinctBrains([...(entity.fromBrains ?? []), ...brains]),
      }),
  };
}

/**
 * The brains an entity names, and which of those it has only from the entry
 * it quotes: it gives those up when that entry does.
 */
export function brainsBeside(
  own: readonly string[],
  quoted: readonly string[],
): { fromBrains: string[]; quotedBrains: string[] } {
  return {
    fromBrains: distinctBrains([...quoted, ...own]),
    quotedBrains: distinctBrains(quoted).filter(
      (brain) => !own.includes(brain),
    ),
  };
}

/** Direct dependents only: each contained entry may have its own versions. */
export async function dependentsOf(
  entityRegistry: EntityRegistry,
  { entityType: containerType, id: containerId }: DeleteEntityRequest,
  db: Pick<EntityDB, "select">,
): Promise<DeleteEntityRequest[]> {
  const { matches } = namedAfter(`${containerId}:`);
  const containedTypes = [...entityRegistry.getContainment()]
    .filter(([, container]) => container === containerType)
    .map(([type]) => type);
  const contents = await Promise.all(
    containedTypes.map(async (type) =>
      (
        await db
          .select({ id: entities.id })
          .from(entities)
          .where(and(eq(entities.entityType, type), matches))
      ).map(({ id }) => ({ entityType: type, id })),
    ),
  );
  const versions = await versionsOf(
    entityRegistry,
    containerType,
    containerId,
    db,
  );
  return [
    ...contents.flat(),
    ...versions.map(({ id }) => ({ entityType: TRANSLATION_TYPE, id })),
  ];
}
