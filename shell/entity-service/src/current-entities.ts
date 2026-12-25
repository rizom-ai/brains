import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "@brains/utils/zod";
import { EntityValidationError } from "./errors";
import type { EntityTransaction } from "./projection-transaction-runner";
import { entities } from "./schema/entities";
import type { FreezeRegistry as Registry } from "./entity-type-config";

/** Resolve local type/id addresses, including folders and optional headings.
 * The uncorrelated subquery builds the set once, before ranking or paging.
 * A remote @brain/type/id never matches. No holding record is disclosed. */
function frozenReferences(registry?: Registry, type?: string): SQL | undefined {
  if (!registry) return undefined;
  const conditions: SQL[] = [];
  for (const [owner, rule] of registry.getReferenceFreezes()) {
    if (type && !rule.types.includes(type)) continue;
    const statuses = rule.statuses.map((status) => sql`${status}`);
    const address = sql`trim(ref.value, char(9,10,11,12,13,32))`;
    const match = sql`(${entities.entityType} || '/' || ${entities.id}) IN (
      SELECT substr(${address}, 1, instr(${address} || '#', '#') - 1)
      FROM ${entities} AS holder, json_each(holder.metadata, ${`$.${rule.field}`}) AS ref
      WHERE holder.entityType = ${owner}
        AND json_extract(holder.metadata, '$.status') IN (${sql.join(statuses, sql`, `)})
        AND ref.type = 'text'
    )`;
    conditions.push(
      type
        ? match
        : sql`(${inArray(entities.entityType, [...rule.types])} AND ${match})`,
    );
  }
  return or(...conditions);
}

/** Memory uses its status; generated records keep their processing state. */
export function currentEntities(registry?: Registry, type?: string): SQL {
  const frozen = frozenReferences(registry, type);
  const current = sql`(json_extract(${entities.metadata}, '$.status') IS NOT 'superseded' AND json_extract(${entities.metadata}, '$.superseded') IS NOT 1)`;
  return frozen ? sql`(${current} AND NOT (${frozen}))` : current;
}

/** Only a boolean travels with a direct or historical read. */
export function frozenColumn(
  registry?: Registry,
  type?: string,
): { frozen?: SQL<boolean> } {
  const frozen = frozenReferences(registry, type);
  return frozen ? { frozen: frozen.mapWith(Boolean) } : {};
}

/** Always recheck under the mutation's write lock, regardless of the reader's scope. */
export async function assertNotFrozen(
  transaction: EntityTransaction,
  registry: Registry,
  { entityType, id }: { entityType: string; id: string },
): Promise<void> {
  const frozen = frozenReferences(registry, entityType);
  if (!frozen) return;
  const [held] = await transaction
    .select({ id: entities.id })
    .from(entities)
    .where(
      and(eq(entities.entityType, entityType), eq(entities.id, id), frozen),
    )
    .limit(1);
  if (held)
    throw new EntityValidationError(
      entityType,
      new z.ZodError([
        {
          code: "custom",
          path: [],
          message: "This entry is frozen. Make a copy to edit it.",
        },
      ]),
      "persist",
    );
}
