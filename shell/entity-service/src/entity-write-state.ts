import {
  isVisibleWithinScope,
  sameGroups,
  type ContentVisibility,
} from "@brains/contracts";
import { and, eq } from "drizzle-orm";
import type { EntityDB } from "./db";
import { entities } from "./schema/entities";
import { entityRevision } from "./entity-revision";
import { normalizeEntityRow } from "./entity-data";
import {
  EntityWriteConflictError,
  type EntityWriteCondition,
} from "./entity-write-contracts";
import type { BaseEntity, EntityRegistry, UpdateEntityOptions } from "./types";

/** The destination a condition was declared for, fixed before validation. */
export interface EntityWritePrecondition extends EntityWriteCondition {
  entityType: string;
  entityId: string;
}

/**
 * Must run in the same write transaction as the mutation. SQLite serializes
 * writers, so comparing the stored row's derived revision here is the
 * precondition; no separate SQL predicate is needed.
 */
export async function assertEntityWriteCondition(
  db: Pick<EntityDB, "select">,
  precondition: EntityWritePrecondition,
  entity: { entityType: string; id: string },
): Promise<void> {
  if (
    entity.entityType !== precondition.entityType ||
    entity.id !== precondition.entityId
  ) {
    throw new Error(
      "Entity validation changed the conditional write destination",
    );
  }
  // Check related snapshots under the same write lock, not in a separate
  // read before the transaction. Never identify a changed dependency to the caller.
  for (const expected of [
    {
      entityType: entity.entityType,
      id: entity.id,
      revision: precondition.expectedRevision,
      created: precondition.expectedCreated,
    },
    ...(precondition.references ?? []),
  ]) {
    const [current] = await db
      .select()
      .from(entities)
      .where(
        and(
          eq(entities.entityType, expected.entityType),
          eq(entities.id, expected.id),
        ),
      )
      .limit(1);
    const revision = current
      ? entityRevision(normalizeEntityRow(current))
      : null;
    if (
      revision !== expected.revision ||
      (expected.created !== undefined && current?.created !== expected.created)
    )
      throw new EntityWriteConflictError(entity.entityType, entity.id);
  }
}

/** Who may see an entity, as it is written or as its row has it. */
interface Audience {
  visibility: ContentVisibility;
  groups?: readonly string[] | null | undefined;
}

/** Whether an entity as written is open to anyone its stored row is not. */
function opens(written: Audience, stored: Audience): boolean {
  if (written.visibility !== stored.visibility)
    return !isVisibleWithinScope(stored.visibility, written.visibility);
  const groups = stored.groups ?? [];
  return !sameGroups([...groups, ...(written.groups ?? [])], groups);
}

/**
 * Whether a write that names the content hash it read was made on who may see
 * the entity now. A text's hash says so, as its header states it. A stored
 * file's hash is that of its bytes, so a write that names it alone may not
 * open the file to anyone: whoever read it before it was made private would
 * hand the older audience back.
 */
export function readsCurrentAudience(
  registry: Pick<EntityRegistry, "getEntityTypeConfig">,
  entity: BaseEntity,
  options: UpdateEntityOptions | undefined,
  stored: Audience,
): boolean {
  const read = options?.readAudience;
  if (read)
    return (
      read.visibility === stored.visibility &&
      sameGroups(read.groups, stored.groups ?? undefined)
    );
  return (
    options?.expectedContentHash === undefined ||
    registry.getEntityTypeConfig(entity.entityType).binaryStorage !== "asset" ||
    !opens(entity, stored)
  );
}

/** The stored row changed between a write's check and its transaction. */
export class StaleEntityUpdateError extends Error {}

/** No row is stored under the id a write updates, or no longer. */
export class EntityNotFoundError extends Error {
  constructor(entity: { entityType: string; id: string }) {
    super(`Entity not found: ${entity.entityType}:${entity.id}`);
    this.name = "EntityNotFoundError";
  }
}
