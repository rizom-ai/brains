import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import { and, eq, gt, ne, or, sql } from "drizzle-orm";
import type { EntityDB } from "./db";
import { TRANSLATION_TYPE, versionedEntry } from "./entity-dependents";
import { entities } from "./schema/entities";
import { entityAttachments } from "./schema/entity-attachments";
import type { DeleteEntityRequest, EntityRegistry } from "./types";

/**
 * Which files and language versions belong to which entries. Reads go by it:
 * see `readerConditions`, where what belongs to an entry is for nobody who
 * may not read one of its entries.
 */

type Attachment = typeof entityAttachments.$inferInsert;
type Database = Pick<EntityDB, "select" | "insert" | "delete">;
type Address = Pick<DeleteEntityRequest, "entityType" | "id">;
type StoredText = Address & {
  content: string;
  metadata: Record<string, unknown>;
};

/** Rows are read this many at a time when every one is indexed. */
const INDEX_PAGE = 200;

/** What a file says it was made from. */
const madeFromSchema = z.object({
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().min(1),
});

/** The types whose entries are files: pictures, documents and videos. */
function fileTypesOf(registry: EntityRegistry): string[] {
  return registry
    .getAllEntityTypes()
    .filter(
      (type) => registry.getEntityTypeConfig(type).binaryStorage !== undefined,
    );
}

/** An id as it may be written in an address, also where it is percent-encoded. */
function decoded(id: string): string[] {
  try {
    return [id, decodeURIComponent(id)];
  } catch {
    return [id];
  }
}

/** The files a text addresses, `entity://<type>/<id>`, as a picture or a link. */
function filesInText(types: readonly string[], text: string): Address[] {
  const addresses = text.matchAll(
    new RegExp(`entity://(${types.join("|")})/([^)\\n]{1,512})(\\)?)`, "g"),
  );
  return [...addresses].flatMap(([, entityType = "", rest = "", closed]) => {
    // A title may follow the address; an id may hold a space.
    const first = rest.split(/[\s"'<>\]]/, 1)[0] ?? rest;
    return (closed ? [first, rest] : [first])
      .flatMap(decoded)
      .map((id) => ({ entityType, id }));
  });
}

/** The ids a field holds: one, a list of them, or records that have one. */
function idsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(idsIn);
  return isPlainRecord(value) ? idsIn(value["id"]) : [];
}

/**
 * The files the fields of an entry name, at any depth, by what the fields
 * are called: `coverImageId` names an image, `documents` and `documentIds`
 * name documents.
 */
function filesInFields(types: readonly string[], value: unknown): Address[] {
  if (Array.isArray(value))
    return value.flatMap((item) => filesInFields(types, item));
  if (!isPlainRecord(value)) return [];
  return Object.entries(value).flatMap(([field, held]) => {
    const name = field.toLowerCase();
    const entityType = types.find((type) =>
      ["", "s", "id", "ids"].some((end) => name.endsWith(type + end)),
    );
    return [
      ...(entityType ? idsIn(held).map((id) => ({ entityType, id })) : []),
      ...filesInFields(types, held),
    ];
  });
}

/** The header of a text that may name a file; most name none and are not parsed. */
function headerNaming(types: readonly string[], text: string): unknown {
  if (!new RegExp(`(${types.join("|")})(s|ids?)?["']?\\s*:`, "i").test(text))
    return {};
  try {
    return readMarkdownFrontmatter(text).data;
  } catch {
    // A header nothing can read names nothing for its readers either.
    return {};
  }
}

/** What a stored row says belongs to an entry: itself, or the files it names. */
function attachmentsOf(
  registry: EntityRegistry,
  { entityType, id, content, metadata }: StoredText,
): Attachment[] {
  const itself = { attachedType: entityType, attachedId: id };
  if (entityType === TRANSLATION_TYPE) {
    const entry = versionedEntry(id);
    return [
      {
        ...itself,
        entryType: entry.entityType,
        entryId: entry.id,
        how: "version",
      },
    ];
  }
  const types = fileTypesOf(registry);
  if (types.includes(entityType)) {
    const madeFrom = madeFromSchema.safeParse(metadata);
    return madeFrom.success
      ? [
          {
            ...itself,
            entryType: madeFrom.data.sourceEntityType,
            entryId: madeFrom.data.sourceEntityId,
            how: "made",
          },
        ]
      : [];
  }
  if (types.length === 0) return [];
  return [
    ...filesInText(types, content),
    ...filesInFields(types, metadata),
    ...filesInFields(types, headerNaming(types, content)),
  ].map((file) => ({
    attachedType: file.entityType,
    attachedId: file.id,
    entryType: entityType,
    entryId: id,
    how: "named",
  }));
}

/** Forget what a row said, when it is written again or gone. */
export async function clearAttachments(
  db: Pick<EntityDB, "delete">,
  { entityType, id }: Address,
): Promise<void> {
  await db
    .delete(entityAttachments)
    .where(
      or(
        and(
          eq(entityAttachments.how, "named"),
          eq(entityAttachments.entryType, entityType),
          eq(entityAttachments.entryId, id),
        ),
        and(
          ne(entityAttachments.how, "named"),
          eq(entityAttachments.attachedType, entityType),
          eq(entityAttachments.attachedId, id),
        ),
      ),
    );
}

async function addAttachments(
  db: Pick<EntityDB, "insert">,
  registry: EntityRegistry,
  row: StoredText,
): Promise<void> {
  const attachments = attachmentsOf(registry, row);
  if (attachments.length > 0)
    await db
      .insert(entityAttachments)
      .values(attachments)
      .onConflictDoNothing();
}

/** Keep what a row says in step with it, in the transaction that writes it. */
export async function recordAttachments(
  db: Database,
  registry: EntityRegistry,
  row: StoredText,
): Promise<void> {
  await clearAttachments(db, row);
  await addAttachments(db, registry, row);
}

/**
 * Take what belongs to what anew from every stored row: a brain that stored
 * them before this was kept, or one that ran an earlier release since, finds
 * them too. One transaction, so no read goes by half of it.
 */
export async function indexAllAttachments(
  db: Database,
  registry: EntityRegistry,
): Promise<void> {
  await db.delete(entityAttachments);
  await indexPage(db, registry, 0);
}

async function indexPage(
  db: Database,
  registry: EntityRegistry,
  after: number,
): Promise<void> {
  const rowid = sql<number>`rowid`;
  const types = fileTypesOf(registry);
  const isFile = sql`${entities.entityType} IN (SELECT value FROM json_each(${JSON.stringify(types)}))`;
  const rows = await db
    .select({
      rowid,
      entityType: entities.entityType,
      id: entities.id,
      // A file's content is its bytes or where they are, and names nothing.
      content: sql<string>`CASE WHEN ${isFile} THEN '' ELSE ${entities.content} END`,
      metadata: entities.metadata,
    })
    .from(entities)
    .where(gt(rowid, after))
    .orderBy(rowid)
    .limit(INDEX_PAGE);
  await rows.reduce<Promise<void>>(async (previous, row) => {
    await previous;
    await addAttachments(db, registry, row);
  }, Promise.resolve());
  const last = rows.at(-1);
  if (last && rows.length === INDEX_PAGE)
    await indexPage(db, registry, last.rowid);
}

/** The entities that belong to an entry in one of these ways. */
export async function attachedTo(
  db: Pick<EntityDB, "select">,
  { entityType, id }: Address,
  how: Attachment["how"],
): Promise<Address[]> {
  return db
    .select({
      entityType: entityAttachments.attachedType,
      id: entityAttachments.attachedId,
    })
    .from(entityAttachments)
    .where(
      and(
        eq(entityAttachments.how, how),
        eq(entityAttachments.entryType, entityType),
        eq(entityAttachments.entryId, id),
      ),
    );
}
