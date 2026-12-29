import {
  entitySharingTargetSchema,
  type EntitySharingTarget,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { entities } from "./schema/entities";

/** The kept records a read may admit beside what its scope already does. */
export const keptTargetsSchema: z.ZodReadonly<
  z.ZodArray<typeof entitySharingTargetSchema>
> = z.array(entitySharingTargetSchema).readonly();

/**
 * What a read's role scope admits, or a restricted record one of these
 * targets names with its current sharing key. A record nobody prepared for
 * sharing has no key and never matches; a record on a wider level is that
 * level's. With no target of the types read, it is the role condition alone.
 * The published gate on a public read is such a condition too: a group reads
 * its drafts.
 *
 * The targets travel as one bound value, so their number meets no limit on
 * bound parameters, and SQLite builds the list once per statement.
 */
export function admitKept(
  visible: SQL,
  keptTargets: readonly EntitySharingTarget[] | undefined,
  /** The types the query reads, when it names them. */
  entityTypes?: readonly string[],
): SQL {
  const targets = (keptTargets ?? []).filter(
    ({ entityType }) => !entityTypes || entityTypes.includes(entityType),
  );
  if (targets.length === 0) return visible;
  const list = JSON.stringify(
    targets.map(({ entityType, entityId, sharingKey }) => [
      entityType,
      entityId,
      sharingKey,
    ]),
  );
  const kept = and(
    eq(entities.visibility, "restricted"),
    sql`(${entities.entityType}, ${entities.id}, ${entities.sharingKey}) IN (
      SELECT kept.value ->> 0, kept.value ->> 1, kept.value ->> 2
      FROM json_each(${list}) AS kept
    )`,
  );
  return or(visible, kept) ?? visible;
}
