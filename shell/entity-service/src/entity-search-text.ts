import type { EntityDB } from "./db";
import { deleteEntityFts, insertEntityFts } from "./entity-fts";
import { indexedText, readTextOf } from "./entity-read-text";
import type { EntityRegistry } from "./types";

/** Which text each entry is found by in full-text search, kept in step with its writes. */

/**
 * Synchronize FTS independently from vector embedding policy. A type found
 * by its file's text is indexed by the text read from the file this row
 * names, or not at all until it is read: a title edit keeps the text, a new
 * file waits for its reading.
 */
export async function syncEntityFts(
  database: Pick<EntityDB, "run" | "select" | "insert">,
  entityRegistry: EntityRegistry,
  target: {
    entityId: string;
    entityType: string;
    content: string;
    contentHash: string;
    metadata: Record<string, unknown>;
  },
): Promise<void> {
  const { entityId, entityType } = target;
  await deleteEntityFts(database, entityType, entityId);
  const text = await indexedContent(database, entityRegistry, target);
  if (text === undefined) return;
  await insertEntityFts(database, entityType, entityId, text);
}

/** The text a row is found by in full-text search, if any. */
async function indexedContent(
  database: Pick<EntityDB, "select" | "insert">,
  entityRegistry: EntityRegistry,
  target: {
    entityType: string;
    content: string;
    contentHash: string;
    metadata: Record<string, unknown>;
  },
): Promise<string | undefined> {
  const reader = entityRegistry.getAdapter(target.entityType).readText;
  if (reader) {
    if (!reader.appliesTo(target.metadata)) return undefined;
    return indexedText(await readTextOf(database, target.contentHash));
  }
  return isFullTextSearchable(entityRegistry, target.entityType)
    ? target.content
    : undefined;
}

/** Drop a row's full-text entry once its type is no longer found by its content. */
export async function pruneEntityFtsIfExcluded(
  database: Pick<EntityDB, "run">,
  entityRegistry: EntityRegistry,
  entityId: string,
  entityType: string,
): Promise<void> {
  if (isFullTextSearchable(entityRegistry, entityType)) return;
  // Its row holds read text, which an unchanged write leaves as it is.
  if (entityRegistry.getAdapter(entityType).readText) return;
  await deleteEntityFts(database, entityType, entityId);
}

/** Whether a row's content is its full-text row; a type read from its file indexes the text instead. */
function isFullTextSearchable(
  entityRegistry: EntityRegistry,
  entityType: string,
): boolean {
  return (
    entityRegistry.getEntityTypeConfig(entityType).fullTextSearchable !==
      false && entityRegistry.getAdapter(entityType).readText === undefined
  );
}
