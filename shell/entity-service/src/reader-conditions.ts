import { AsyncLocalStorage } from "node:async_hooks";
import {
  SHARED_COPY_ENTITY_TYPE,
  type EntitySharingTarget,
} from "@brains/contracts";
import { and, inArray, isNull, ne, type SQL } from "drizzle-orm";
import { admitKept } from "./kept-targets";
import { entities } from "./schema/entities";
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

/**
 * Who may read a row: what the scope admits, records kept for the reader's
 * groups beside it, and never for another brain what a third one shared. The
 * public scope is everyone, other brains among them: a page, a feed or a
 * visitor is given no entry written from another brain's words.
 * Fail closed: an undefined scope admits public records only.
 */
export function readerConditions(
  visibilityScope: ContentVisibility | undefined,
  keptTargets?: readonly EntitySharingTarget[],
  /** The types the query reads, when it names them. */
  entityTypes?: readonly string[],
): SQL[] {
  const scope = visibilityScope ?? "public";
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
