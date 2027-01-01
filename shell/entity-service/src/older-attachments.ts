import { slugify } from "@brains/utils/string-utils";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { EntityDB } from "./db";
import {
  cameFrom,
  fileTypesOf,
  originSaidBy,
  type Address,
  type Origin,
  type StoredRow,
} from "./entity-attachments";
import { TRANSLATION_TYPE } from "./entity-dependents";
import { filesShownBy, headerOf } from "./files-in-text";
import { entities } from "./schema/entities";
import { entityAttachments } from "./schema/entity-attachments";
import type { EntityRegistry } from "./types";

/** Rows are read this many at a time when every one is looked through. */
const PAGE = 200;

/**
 * Find what the files and language versions came from that were stored before
 * this was kept. A file whose entry is gone by then, or has another id, came
 * from nothing that can be told any more, and is as it is stored. One
 * transaction, so no read goes by half of it.
 */
export async function indexOlderAttachments(
  db: Pick<EntityDB, "select" | "insert">,
  registry: EntityRegistry,
): Promise<void> {
  const known = sql`EXISTS (SELECT 1 FROM ${entityAttachments} WHERE ${and(
    eq(entityAttachments.attachedType, entities.entityType),
    eq(entityAttachments.attachedId, entities.id),
  )})`;
  const older = await db
    .select({
      entityType: entities.entityType,
      id: entities.id,
      metadata: entities.metadata,
    })
    .from(entities)
    .where(
      and(
        inArray(entities.entityType, [
          ...fileTypesOf(registry),
          TRANSLATION_TYPE,
        ]),
        sql`NOT ${known}`,
      ),
    );
  await older.reduce<Promise<void>>(async (previous, row) => {
    await previous;
    const said = originSaidBy(registry, row);
    if (!said) return;
    const stored = await isStored(db, said);
    await cameFrom(db, row, [
      { ...said, withoutEntry: stored ? said.withoutEntry : "as-stored" },
    ]);
  }, Promise.resolve());
  await indexFetchedImages(db, registry, older);
}

async function isStored(
  db: Pick<EntityDB, "select">,
  { entryType, entryId }: Origin,
): Promise<boolean> {
  const [entry] = await db
    .select({ id: entities.id })
    .from(entities)
    .where(and(eq(entities.entityType, entryType), eq(entities.id, entryId)))
    .limit(1);
  return entry !== undefined;
}

/**
 * What an image that sync fetched was fetched for, before it said so. It was
 * named after that entry, `<slug>-cover` or `<slug>-inline-<number>`, and
 * keeps the address it was fetched from. That entry must still show it: the
 * name alone is no proof. Sync gave one image to every entry that had its
 * address, so it came from each of the others that show it as well.
 */
const FETCHED_FOR = /^(.+)-(?:cover|inline-\d+)(?:-\d+)?$/;

async function indexFetchedImages(
  db: Pick<EntityDB, "select" | "insert">,
  registry: EntityRegistry,
  older: readonly StoredRow[],
): Promise<void> {
  const fetched = older.flatMap(({ entityType, id, metadata }) => {
    const slug = FETCHED_FOR.exec(id)?.[1];
    return slug !== undefined &&
      typeof metadata["sourceUrl"] === "string" &&
      metadata["sourceEntityType"] === undefined
      ? [{ entityType, id, slug }]
      : [];
  });
  if (fetched.length === 0) return;
  const showing = await showingAnyOf(db, registry, fetched, 0);
  await fetched.reduce<Promise<void>>(async (previous, { slug, ...image }) => {
    await previous;
    const entries = showing.filter(({ shown }) =>
      shown.some(
        ({ entityType, id }) =>
          entityType === image.entityType && id === image.id,
      ),
    );
    if (!entries.some(({ slugs }) => slugs.includes(slug))) return;
    await cameFrom(
      db,
      image,
      entries.map(({ entityType, id }) => ({
        entryType: entityType,
        entryId: id,
        withoutEntry: "closed",
      })),
    );
  }, Promise.resolve());
}

type Showing = Address & { slugs: string[]; shown: Address[] };

/** The entries that show any of these files, and the slugs each may have. */
async function showingAnyOf(
  db: Pick<EntityDB, "select">,
  registry: EntityRegistry,
  files: readonly Address[],
  after: number,
): Promise<Showing[]> {
  const rowid = sql<number>`rowid`;
  const types = fileTypesOf(registry);
  const rows = await db
    .select({
      rowid,
      entityType: entities.entityType,
      id: entities.id,
      content: entities.content,
      metadata: entities.metadata,
    })
    .from(entities)
    .where(
      and(
        gt(rowid, after),
        sql`${entities.entityType} NOT IN (SELECT value FROM json_each(${JSON.stringify([...types, TRANSLATION_TYPE])}))`,
      ),
    )
    .orderBy(rowid)
    .limit(PAGE);
  const showing = rows.flatMap((row) => {
    const text = `${row.content}\n${JSON.stringify(row.metadata)}`;
    // Most name none, and are not parsed.
    if (!files.some(({ id }) => text.includes(id))) return [];
    const { slug, title } = { ...headerOf(row.content), ...row.metadata };
    return [
      {
        entityType: row.entityType,
        id: row.id,
        slugs: [
          row.id,
          ...(typeof slug === "string" ? [slug] : []),
          ...(typeof title === "string" ? [slugify(title)] : []),
        ],
        shown: filesShownBy(types, row),
      },
    ];
  });
  const last = rows.at(-1);
  return last && rows.length === PAGE
    ? [...showing, ...(await showingAnyOf(db, registry, files, last.rowid))]
    : showing;
}
