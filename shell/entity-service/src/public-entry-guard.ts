import { StaysHereRefusal } from "@brains/contracts";
import { and, eq } from "drizzle-orm";
import type { EntityDB } from "./db";
import {
  quotingOf,
  TRANSLATION_TYPE,
  versionsOf,
  type EntryPolicy,
} from "./entity-dependents";
import type { EntityUpdatePlan } from "./entity-write-planner";
import { untouchedStub } from "./generation-retention";
import { takeKeptHereConsent } from "./kept-here-consent";
import { readerConditions } from "./reader-conditions";
import { entities } from "./schema/entities";
import type { EntityRegistry } from "./types";

type Database = Pick<EntityDB, "select">;

interface EntryAddress {
  entityType: string;
  id: string;
}

/** Whether everyone can read an entry now, by the condition such reads go by. */
async function isOnTheSite(
  db: Database,
  { entityType, id }: EntryAddress,
): Promise<boolean> {
  const [row] = await db
    .select({ generationStub: entities.generationStub })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entityType),
        eq(entities.id, id),
        ...readerConditions("public", undefined, [entityType]),
      ),
    )
    .limit(1);
  // A placeholder a generation has yet to fill is new, not taken from anyone.
  return row !== undefined && !untouchedStub(row);
}

/**
 * Refuse an update that would take a public entry off the site without
 * anybody having agreed to it. One written from what another brain shared is
 * kept in this brain, so naming a brain on an entry everyone can read makes
 * it disappear for them, and only an Admin brings it back.
 *
 * This is the one place it is settled, inside the transaction every update
 * commits in: an update, an upsert, a file's import, a write made once under a
 * receipt, and a fold with the entry it removes. It settles it for the
 * language versions and quoting entries that follow the change, too, and
 * one of those written on its own is not refused for what its entry names. A
 * caller with someone to ask passes their agreement; any other handles the
 * refusal. A new entry takes nothing away, so it is made and kept here.
 *
 * It goes by the row as it is in the transaction, never as the write was
 * planned: an Admin may have chosen Allow sharing since, which a write that
 * still names the brain must not undo. Answers who could read the row, and
 * the brains it named.
 */
export async function assertStaysOnTheSite(
  db: Database,
  registry: EntityRegistry,
  plan: EntityUpdatePlan,
): Promise<EntryPolicy> {
  const { entity, options, fold, followed } = plan;
  const [row] = await db
    .select({
      fromBrains: entities.fromBrains,
      visibility: entities.visibility,
      groups: entities.groups,
    })
    .from(entities)
    .where(
      and(
        eq(entities.entityType, entity.entityType),
        eq(entities.id, entity.id),
      ),
    )
    .limit(1);
  const previously: EntryPolicy = {
    visibility: row?.visibility ?? entity.visibility,
    brains: row?.fromBrains ?? [],
    groups: row?.groups ?? undefined,
  };
  const brains = (entity.fromBrains ?? []).filter(
    (brain) => !followed?.stored?.brains.includes(brain),
  );
  const agreed = takeKeptHereConsent(options, entity, brains, plan);
  if (brains.length === 0 || agreed) return previously;
  const added = brains.filter((brain) => !previously.brains.includes(brain));
  const leaving = [
    ...(added.length > 0
      ? [
          entity,
          ...(await versionsOf(registry, entity.entityType, entity.id, db)).map(
            ({ id }) => ({ entityType: TRANSLATION_TYPE, id }),
          ),
          ...(await quotingOf(registry, entity.entityType, entity.id, db)),
        ]
      : []),
    ...(fold ? [fold.prior] : []),
  ];
  const onTheSite = await Promise.all(
    leaving.map((entry) => isOnTheSite(db, entry)),
  );
  const taken = leaving.find((_entry, index) => onTheSite[index]);
  if (taken) throw StaysHereRefusal.of(taken, brains);
  return previously;
}
