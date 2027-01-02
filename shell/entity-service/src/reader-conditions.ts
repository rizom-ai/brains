import { AsyncLocalStorage } from "node:async_hooks";
import {
  SHARED_COPY_ENTITY_TYPE,
  type EntitySharingTarget,
} from "@brains/contracts";
import { and, eq, inArray, isNull, ne, sql, type SQL } from "drizzle-orm";
import { admitKept } from "./kept-targets";
import { entities } from "./schema/entities";
import { entityAttachments } from "./schema/entity-attachments";
import { getVisibleContentVisibilities, type ContentVisibility } from "./types";

/**
 * Set while a read is made for another brain. Made on the first such read:
 * Studio's browser bundle loads this module, and has no AsyncLocalStorage.
 */
let peerBrainReads: AsyncLocalStorage<true> | undefined;

/**
 * Run something for another brain: until it settles, no read of this service
 * gives what a third brain shared with this one alone, as a copy or in an
 * entry written from it. A visibility says who here may read it, and its
 * owner consented to nobody else, so no scope admits it for a peer. It holds
 * for whatever runs inside, a plugin's own reads too, so a tool needs no
 * rule of its own.
 */
export function readAsPeerBrain<T>(run: () => T): T {
  peerBrainReads ??= new AsyncLocalStorage<true>();
  return peerBrainReads.run(true, run);
}

/**
 * Run something whose result others will be given, such as a rule that
 * derives this brain's topics: it reads what another brain would.
 */
export const readForOthers: <T>(run: () => T) => T = readAsPeerBrain;

/** Whether what is being read now is read for another brain. */
export function isPeerBrainRead(): boolean {
  return peerBrainReads?.getStore() === true;
}

/** An entry written from no other brain's words, or cleared by its owner. */
const ownWords = (): SQL => isNull(entities.fromBrains);

/** Nothing to add for this brain's own people; a peer reads only our own words. */
export function withheldFromPeerBrain(): SQL[] {
  return peerBrainReads?.getStore()
    ? [ne(entities.entityType, SHARED_COPY_ENTITY_TYPE), ownWords()]
    : [];
}

/**
 * The stored entry a write replaces, found by its visibility alone: one
 * written from another brain's words is still there to be written again,
 * and stays marked. No other brain writes here.
 */
export function writerConditions(
  visibilityScope: ContentVisibility | undefined,
): SQL[] {
  return [
    inArray(
      entities.visibility,
      getVisibleContentVisibilities(visibilityScope ?? "public"),
    ),
    ...withheldFromPeerBrain(),
  ];
}

/** What a row's own level says of who may read it. */
function ownConditions(
  scope: ContentVisibility,
  keptTargets: readonly EntitySharingTarget[] | undefined,
  entityTypes?: readonly string[],
): SQL[] {
  const visible = inArray(
    entities.visibility,
    getVisibleContentVisibilities(scope),
  );
  return [
    ...(scope === "restricted"
      ? []
      : [
          admitKept(
            scope === "public"
              ? (and(visible, ownWords()) ?? visible)
              : visible,
            keptTargets,
            entityTypes,
          ),
        ]),
    ...withheldFromPeerBrain(),
  ];
}

/**
 * What came from an entry, a file made from it, fetched for it or uploaded
 * into it or a language version of it, is read by nobody who may not read
 * that entry, whatever it was stored with: one that came from several is for
 * whoever reads any of them. The entry is asked for by the same conditions,
 * in the query itself, so it opens and closes with every change of it. An
 * entry that only shows a file neither closes nor opens it.
 *
 * A file whose entry is deleted stays closed. A version whose entry is not
 * stored is of something the code holds, and is as it is stored.
 */
function besideItsEntries(conditions: readonly SQL[]): SQL {
  const attached = sql`SELECT 1 FROM ${entityAttachments} WHERE ${and(
    eq(entityAttachments.attachedType, entities.entityType),
    eq(entityAttachments.attachedId, entities.id),
  )}`;
  // Within this, `entities` is the entry and no longer the row that is read.
  const entry = (which: readonly SQL[]): SQL =>
    sql`EXISTS (SELECT 1 FROM ${entities} WHERE ${and(
      eq(entities.entityType, entityAttachments.entryType),
      eq(entities.id, entityAttachments.entryId),
      ...which,
    )})`;
  return sql`(NOT EXISTS (${attached} AND (${eq(entityAttachments.withoutEntry, "closed")} OR ${entry([])}))
    OR EXISTS (${attached} AND ${entry(conditions)}))`;
}

/**
 * Who may read a row: what the scope admits, records kept for the reader's
 * groups beside it, and never for another brain what a third one shared. The
 * public scope is everyone, other brains among them: a page, a feed or a
 * visitor is given no entry written from another brain's words. What came
 * from an entry is for who may read that entry too.
 * Fail closed: an undefined scope admits public records only.
 */
export function readerConditions(
  visibilityScope: ContentVisibility | undefined,
  keptTargets?: readonly EntitySharingTarget[],
  /** The types the query reads, when it names them. */
  entityTypes?: readonly string[],
): SQL[] {
  const scope = visibilityScope ?? "public";
  const own = ownConditions(scope, keptTargets, entityTypes);
  if (own.length === 0) return [];
  const entry = ownConditions(scope, keptTargets);
  // The entry may itself have come from one, as a language version that a
  // picture was uploaded into did.
  return [...own, besideItsEntries([...entry, besideItsEntries(entry)])];
}
