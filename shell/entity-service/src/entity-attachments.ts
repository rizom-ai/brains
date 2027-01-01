import { z } from "@brains/utils/zod";
import { and, eq, ne, sql, type SQL } from "drizzle-orm";
import type { EntityDB } from "./db";
import { TRANSLATION_TYPE, versionedEntry } from "./entity-dependents";
import { filesShownBy } from "./files-in-text";
import { entityAttachments } from "./schema/entity-attachments";
import type { DeleteEntityRequest, EntityRegistry } from "./types";

/**
 * Which entries a file or a language version came from. Reads go by it: see
 * `readerConditions`, where what came from an entry is for nobody who may not
 * read one of the entries it came from.
 */

type Attachment = typeof entityAttachments.$inferInsert;
export type Origin = Pick<Attachment, "entryType" | "entryId" | "withoutEntry">;
type Database = Pick<EntityDB, "select" | "insert" | "delete" | "update">;
export type Address = Pick<DeleteEntityRequest, "entityType" | "id">;
export type StoredRow = Address & { metadata: Record<string, unknown> };
type StoredText = StoredRow & { content: string };

/** The id of an entry that is still being written, and has none. */
const NOT_SAVED_YET = "";

/**
 * What a file says it came from: the entry it was made from, fetched for,
 * chosen for or uploaded into, or only the type of an entry that was new.
 */
const cameFromSchema = z.object({
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().default(NOT_SAVED_YET),
});

/** The types whose entries are files: pictures, documents and videos. */
export function fileTypesOf(registry: EntityRegistry): string[] {
  return registry
    .getAllEntityTypes()
    .filter(
      (type) => registry.getEntityTypeConfig(type).binaryStorage !== undefined,
    );
}

/** The entry a stored row says it came from, if it is a file or a version. */
export function originSaidBy(
  registry: EntityRegistry,
  { entityType, id, metadata }: StoredRow,
): Origin | undefined {
  if (entityType === TRANSLATION_TYPE) {
    const entry = versionedEntry(id);
    return {
      entryType: entry.entityType,
      entryId: entry.id,
      withoutEntry: "as-stored",
    };
  }
  if (!fileTypesOf(registry).includes(entityType)) return undefined;
  const said = cameFromSchema.safeParse(metadata);
  if (!said.success) return undefined;
  const { sourceEntityType, sourceEntityId } = said.data;
  return {
    entryType: sourceEntityType,
    entryId: sourceEntityId,
    withoutEntry: sourceEntityId === NOT_SAVED_YET ? "as-stored" : "closed",
  };
}

const isOf = ({ entityType, id }: Address): SQL | undefined =>
  and(
    eq(entityAttachments.attachedType, entityType),
    eq(entityAttachments.attachedId, id),
  );

const isFrom = (entityType: string, id: string): SQL | undefined =>
  and(
    eq(entityAttachments.entryType, entityType),
    eq(entityAttachments.entryId, id),
  );

/** Forget what a row came from, once it is gone. */
export async function clearAttachments(
  db: Pick<EntityDB, "delete">,
  row: Address,
): Promise<void> {
  await db.delete(entityAttachments).where(isOf(row));
}

/** Keep that a row came from these entries, beside what is known of it. */
export async function cameFrom(
  db: Pick<EntityDB, "insert">,
  { entityType, id }: Address,
  origins: readonly Origin[],
): Promise<void> {
  if (origins.length === 0) return;
  await db
    .insert(entityAttachments)
    .values(
      origins.map((origin) => ({
        attachedType: entityType,
        attachedId: id,
        ...origin,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Keep what a row came from, in the transaction that writes it. What is known
 * of it stays for as long as it says nothing else: it says one entry, and may
 * have come from more.
 */
export async function recordAttachments(
  db: Database,
  registry: EntityRegistry,
  row: StoredText,
): Promise<void> {
  const said = originSaidBy(registry, row);
  if (!said) return takeUploads(db, registry, row);
  const known = await db.select().from(entityAttachments).where(isOf(row));
  const holds =
    said.entryId === NOT_SAVED_YET
      ? known.length > 0
      : known.some(
          ({ entryType, entryId }) =>
            entryType === said.entryType && entryId === said.entryId,
        );
  if (holds) return;
  await clearAttachments(db, row);
  await cameFrom(db, row, [said]);
}

/**
 * An upload for a new entry came from the entry that is first saved with it:
 * until then the entry had no id to say.
 */
async function takeUploads(
  db: Database,
  registry: EntityRegistry,
  entry: StoredText,
): Promise<void> {
  const waiting = isFrom(entry.entityType, NOT_SAVED_YET);
  const uploads = await db.select().from(entityAttachments).where(waiting);
  if (uploads.length === 0) return;
  const shown = filesShownBy(fileTypesOf(registry), entry);
  const taken = shown.filter(({ entityType, id }) =>
    uploads.some(
      ({ attachedType, attachedId }) =>
        attachedType === entityType && attachedId === id,
    ),
  );
  await taken.reduce<Promise<void>>(async (previous, upload) => {
    await previous;
    await db
      .update(entityAttachments)
      .set({ entryId: entry.id, withoutEntry: "closed" })
      .where(and(isOf(upload), waiting));
  }, Promise.resolve());
}

/**
 * Say that a file came from an entry too, such as an image that two notes
 * name by one address. A file that came from no entry stays on its own.
 */
export async function addOrigin(
  db: Database,
  file: Address,
  entry: Address,
): Promise<void> {
  const known = await db
    .select()
    .from(entityAttachments)
    .where(and(isOf(file), eq(entityAttachments.withoutEntry, "closed")));
  if (known.length > 0)
    await cameFrom(db, file, [
      {
        entryType: entry.entityType,
        entryId: entry.id,
        withoutEntry: "closed",
      },
    ]);
}

/** What came from a row that gets another id goes on coming from it. */
export async function moveAttachments(
  db: Pick<EntityDB, "run">,
  { entityType, id, newId }: Address & { newId: string },
): Promise<void> {
  // An entry that had the new id before, and is gone, may have left a row.
  await db.run(
    sql`UPDATE OR REPLACE ${entityAttachments} SET entry_id = ${newId} WHERE ${isFrom(entityType, id)}`,
  );
  await db.run(
    sql`UPDATE OR REPLACE ${entityAttachments} SET attached_id = ${newId} WHERE ${isOf({ entityType, id })}`,
  );
}

/** The files that came from an entry. */
export async function filesFrom(
  db: Pick<EntityDB, "select">,
  { entityType, id }: Address,
): Promise<Address[]> {
  return db
    .select({
      entityType: entityAttachments.attachedType,
      id: entityAttachments.attachedId,
    })
    .from(entityAttachments)
    .where(
      and(
        isFrom(entityType, id),
        ne(entityAttachments.attachedType, TRANSLATION_TYPE),
      ),
    );
}
