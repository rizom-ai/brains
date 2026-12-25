import { StaysHereRefusal } from "@brains/contracts";
import { and, eq } from "drizzle-orm";
import type { EntityDB } from "./db";
import { quotingOf, TRANSLATION_TYPE, versionsOf } from "./entity-dependents";
import type { EntityUpdatePlan } from "./entity-write-planner";
import { untouchedStub } from "./generation-retention";
import { agreedToKeepHere } from "./kept-here-consent";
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
 * receipt, a fold with the entry it removes, and the language versions and
 * quoting entries that follow the change. A caller with someone to ask
 * passes their agreement; any other handles the refusal. A new entry takes
 * nothing away, so it is made and kept here.
 */
export async function assertStaysOnTheSite(
  db: Database,
  registry: EntityRegistry,
  { entity, options, fold, previousFromBrains }: EntityUpdatePlan,
): Promise<void> {
  const brains = entity.fromBrains ?? [];
  const added = brains.filter((brain) => !previousFromBrains.includes(brain));
  if (brains.length === 0 || agreedToKeepHere(options, entity)) return;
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
}
