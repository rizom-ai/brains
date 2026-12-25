import { AsyncLocalStorage } from "node:async_hooks";
import { SHARED_COPY_ENTITY_TYPE } from "@brains/contracts";

/**
 * Set while something keeps track of whether it reads a copy. Made on first
 * use: Studio's browser bundle loads this module, and has no
 * AsyncLocalStorage.
 */
let tracked: AsyncLocalStorage<{ read: boolean }> | undefined;

/**
 * Run something that will say whether it was made from what another brain
 * shared with this one: until it settles, `hasReadSharedCopy` answers for
 * every read of this service inside it, a plugin's own reads too.
 */
export function trackSharedCopyReads<T>(run: () => T): T {
  tracked ??= new AsyncLocalStorage<{ read: boolean }>();
  return tracked.run({ read: false }, run);
}

/** Whether a copy was read since `trackSharedCopyReads` began. */
export function hasReadSharedCopy(): boolean {
  return tracked?.getStore()?.read ?? false;
}

/** Called for each row a read gives, whatever is done with it. */
export function noteRowRead(row: { entityType: string }): void {
  const reads = tracked?.getStore();
  if (reads && row.entityType === SHARED_COPY_ENTITY_TYPE) reads.read = true;
}
