import { and, asc, eq, gt } from "drizzle-orm";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import type { EntityDB } from "./db";
import type { EntitySerializer } from "./entity-serializer";
import { withoutFrontmatterFields } from "./frontmatter-extensions";
import { canonicalProjectionJson } from "./projection-write-intent-applier";
import { entities } from "./schema/entities";

/** Stored rows are scanned for retired frontmatter fields this many at a time. */
const STORED_FIELD_SCAN_PAGE = 200;

/**
 * Ids of stored entities of a type whose content, as stored, still carries
 * any of the given frontmatter fields. Reads raw rows, in id order.
 */
export async function idsCarryingFrontmatterFields(
  db: EntityDB,
  entityType: string,
  fields: readonly string[],
  after?: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: entities.id, content: entities.content })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        after === undefined ? undefined : gt(entities.id, after),
      ),
    )
    .orderBy(asc(entities.id))
    .limit(STORED_FIELD_SCAN_PAGE);
  const carrying = rows
    .filter(
      (row) => withoutFrontmatterFields(row.content, fields) !== row.content,
    )
    .map((row) => row.id);
  const tail = rows.at(-1);
  return tail && rows.length === STORED_FIELD_SCAN_PAGE
    ? [
        ...carrying,
        ...(await idsCarryingFrontmatterFields(
          db,
          entityType,
          fields,
          tail.id,
        )),
      ]
    : carrying;
}

export interface MetadataReconcileDeps {
  db: EntityDB;
  serializer: EntitySerializer;
  logger: Logger;
}

/**
 * Re-derive one declared type's stored metadata from its stored markdown,
 * page by page, writing the metadata column alone: content, hash and
 * `updated` stay, so no export, re-import or embedding follows. A row
 * whose markdown does not decode is logged and left. Returns how many
 * rows it wrote.
 */
export async function reconcileDeclaredMetadata(
  deps: MetadataReconcileDeps,
  entityType: string,
  after?: string,
): Promise<number> {
  const rows = await deps.db
    .select({
      id: entities.id,
      content: entities.content,
      metadata: entities.metadata,
    })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        after === undefined ? undefined : gt(entities.id, after),
      ),
    )
    .orderBy(asc(entities.id))
    .limit(STORED_FIELD_SCAN_PAGE);
  const stale = rows.flatMap((row) => {
    try {
      const decoded =
        deps.serializer.deserializeEntity(row.content, entityType).metadata ??
        {};
      return canonicalProjectionJson(decoded) ===
        canonicalProjectionJson(row.metadata)
        ? []
        : [{ id: row.id, metadata: decoded }];
    } catch (error) {
      // A row whose stored markdown no longer decodes keeps its metadata:
      // reads already leave it out, and an edit or import that fixes the
      // file writes the metadata with it. Logged so the row can be found.
      deps.logger.warn("Stored entity metadata could not be re-derived", {
        entityType,
        id: row.id,
        error: getErrorMessage(error),
      });
      return [];
    }
  });
  await stale.reduce<Promise<void>>(async (previous, { id, metadata }) => {
    await previous;
    await deps.db
      .update(entities)
      .set({ metadata })
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
  }, Promise.resolve());
  const tail = rows.at(-1);
  return tail && rows.length === STORED_FIELD_SCAN_PAGE
    ? stale.length +
        (await reconcileDeclaredMetadata(deps, entityType, tail.id))
    : stale.length;
}
