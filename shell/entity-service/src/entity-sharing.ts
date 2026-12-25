import type { EntitySharingTarget } from "@brains/contracts";
import { randomUUID } from "node:crypto";
import type { FreezeRegistry } from "./entity-type-config";
import { frozenColumn } from "./current-entities";
import {
  and,
  eq,
  getTableColumns,
  inArray,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { EntityDB } from "./db";
import { normalizeEntityRow, type EntityData } from "./entity-data";
import {
  publishedStatusCondition,
  type PublishGate,
} from "./published-condition";
import { entities } from "./schema/entities";
import {
  getVisibleContentVisibilities,
  type ContentVisibility,
} from "@brains/contracts";

interface RecordAddress {
  entityType: string;
  entityId: string;
}

/** Store-private binding for an Admin's confirmation. Never a bearer credential. */
export type SharingTarget = EntitySharingTarget;

export interface SharingRecord {
  entityType: string;
  id: string;
  contentHash: string;
  visibility: ContentVisibility;
}

function atRecord(target: RecordAddress): SQL | undefined {
  return and(
    eq(entities.entityType, target.entityType),
    eq(entities.id, target.entityId),
  );
}

/** Only prepare a key when sharing a non-public record. Concurrent first
 * shares agree on one key without changing the content, revision or timestamp. */
export async function prepareSharingTarget(
  db: EntityDB,
  { entityType, entityId }: RecordAddress,
  version?: Pick<SharingRecord, "contentHash" | "visibility">,
): Promise<SharingTarget | null> {
  const [row] = await db
    .update(entities)
    .set({ sharingKey: sql`coalesce(${entities.sharingKey}, ${randomUUID()})` })
    .where(
      and(
        atRecord({ entityType, entityId }),
        inArray(entities.visibility, ["shared", "restricted"]),
        version && eq(entities.contentHash, version.contentHash),
        version && eq(entities.visibility, version.visibility),
      ),
    )
    .returning({ sharingKey: entities.sharingKey });
  return row?.sharingKey
    ? { entityType, entityId, sharingKey: row.sharingKey }
    : null;
}

/** Looking at the audience of an already role-scoped record never mints a key. */
export async function currentSharingTarget(
  db: EntityDB,
  record: SharingRecord,
): Promise<SharingTarget | null> {
  const { entityType, id: entityId, visibility, contentHash } = record;
  const [row] = await db
    .select({ sharingKey: entities.sharingKey })
    .from(entities)
    .where(
      and(
        atRecord({ entityType, entityId }),
        eq(entities.contentHash, contentHash),
        eq(entities.visibility, visibility),
      ),
    );
  return row?.sharingKey
    ? { entityType, entityId, sharingKey: row.sharingKey }
    : null;
}

/** For an already authorized grant from auth storage, never client filters.
 * No fallback to role visibility if a replacement now occupies the address. */
export async function readGrantedEntityData(
  db: EntityDB,
  { entityType, entityId, sharingKey }: SharingTarget,
  publishGate?: { publishedStatuses: PublishGate | undefined },
  registry?: FreezeRegistry,
): Promise<EntityData | null> {
  const [row] = await db
    .select({
      ...getTableColumns(entities),
      ...frozenColumn(registry, entityType),
    })
    .from(entities)
    .where(
      and(
        atRecord({ entityType, entityId }),
        eq(entities.sharingKey, sharingKey),
        publishGate && publishedStatusCondition(publishGate.publishedStatuses),
      ),
    );
  // The equality predicate matched the exact ID, even if the driver would
  // truncate the returned text at an embedded NUL.
  return row ? normalizeEntityRow({ ...row, id: entityId }) : null;
}

/** Evaluate the old visibility and file reference in the write itself, not
 * against a potentially stale read obtained while preparing the update. */
export function sharingKeyForUpdate(next: {
  visibility: ContentVisibility;
  replaceInstance?: boolean | undefined;
  fileHash?: string | undefined;
}): SQL | null | undefined {
  if (next.replaceInstance) return null;
  const wider = getVisibleContentVisibilities(next.visibility).filter(
    (visibility) => visibility !== next.visibility,
  );
  const reset = or(
    wider.length ? inArray(entities.visibility, wider) : undefined,
    next.fileHash === undefined
      ? undefined
      : ne(entities.contentHash, next.fileHash),
  );
  return reset
    ? sql`case when ${reset} then null else ${entities.sharingKey} end`
    : undefined;
}
