import { and, eq } from "drizzle-orm";
import type { EntityDB } from "./db";
import { entities } from "./schema/entities";
import { entityRevision } from "./entity-revision";
import { normalizeEntityRow } from "./entity-data";
import {
  EntityWriteConflictError,
  type EntityWriteCondition,
} from "./entity-write-contracts";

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

/** The stored row changed between a write's check and its transaction. */
export class StaleEntityUpdateError extends Error {}

/** No row is stored under the id a write updates, or no longer. */
export class EntityNotFoundError extends Error {
  constructor(entity: { entityType: string; id: string }) {
    super(`Entity not found: ${entity.entityType}:${entity.id}`);
    this.name = "EntityNotFoundError";
  }
}
