import { AsyncLocalStorage } from "node:async_hooks";
import {
  SHARED_COPY_ENTITY_TYPE,
  type EntitySharingTarget,
} from "@brains/contracts";
import { inArray, ne, type SQL } from "drizzle-orm";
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
 * gives what a third brain shared with this one alone. A copy's visibility
 * says who here may read it, and its owner consented to nobody else, so no
 * scope admits it for a peer. It holds for whatever runs inside, a plugin's
 * own reads too, so a tool needs no rule of its own.
 */
export function readAsPeerBrain<T>(run: () => T): T {
  peerBrainReads ??= new AsyncLocalStorage<true>();
  return peerBrainReads.run(true, run);
}

/** Nothing to add for this brain's own people; a peer never reads a copy. */
export function withheldFromPeerBrain(): SQL[] {
  return peerBrainReads?.getStore()
    ? [ne(entities.entityType, SHARED_COPY_ENTITY_TYPE)]
    : [];
}

/**
 * Who may read a row: what the scope admits, records kept for the reader's
 * groups beside it, and never a copy for another brain.
 * Fail closed: an undefined scope admits public records only.
 */
export function readerConditions(
  visibilityScope: ContentVisibility | undefined,
  keptTargets?: readonly EntitySharingTarget[],
  /** The types the query reads, when it names them. */
  entityTypes?: readonly string[],
): SQL[] {
  const scope = visibilityScope ?? "public";
  return [
    ...(scope === "restricted"
      ? []
      : [
          admitKept(
            inArray(entities.visibility, getVisibleContentVisibilities(scope)),
            keptTargets,
            entityTypes,
          ),
        ]),
    ...withheldFromPeerBrain(),
  ];
}
