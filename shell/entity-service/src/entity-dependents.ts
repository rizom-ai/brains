import { and, eq, sql } from "drizzle-orm";
import type { EntityDB } from "./db";
import { entities } from "./schema/entities";
import type { DeleteEntityRequest, EntityRegistry } from "./types";

/** The type every language version is stored as. */
export const TRANSLATION_TYPE = "translation";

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
  const prefix = `${entityType}:${entityId}:`;
  return db
    .select({ id: entities.id, visibility: entities.visibility })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, TRANSLATION_TYPE),
        sql`substr(${entities.id}, 1, ${prefix.length}) = ${prefix}`,
        sql`instr(substr(${entities.id}, ${prefix.length + 1}), ':') = 0`,
      ),
    );
}

/** Direct dependents only: each contained entry may have its own versions. */
export async function dependentsOf(
  entityRegistry: EntityRegistry,
  { entityType: containerType, id: containerId }: DeleteEntityRequest,
  db: Pick<EntityDB, "select">,
): Promise<DeleteEntityRequest[]> {
  const prefix = `${containerId}:`;
  const containedTypes = [...entityRegistry.getContainment()]
    .filter(([, container]) => container === containerType)
    .map(([type]) => type);
  const contents = await Promise.all(
    containedTypes.map(async (type) =>
      (
        await db
          .select({ id: entities.id })
          .from(entities)
          .where(
            and(
              eq(entities.entityType, type),
              sql`substr(${entities.id}, 1, ${prefix.length}) = ${prefix}`,
            ),
          )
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
