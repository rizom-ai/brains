import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Set while something keeps track of what it reads of other brains. Made on
 * first use: Studio's browser bundle loads this module, and has no
 * AsyncLocalStorage.
 */
let tracked: AsyncLocalStorage<Set<string> | undefined> | undefined;

/**
 * Run something that will say whose words it was given: until it settles,
 * `peerContentRead` names each brain whose shared content was read inside
 * it, a plugin's own reads too. `already` is what was read for it before,
 * as a queued job's was by the turn that queued it.
 */
export function trackPeerContent<T>(
  run: () => T,
  already: readonly string[] = [],
): T {
  tracked ??= new AsyncLocalStorage();
  return tracked.run(new Set(already), run);
}

/**
 * Run something on its own account: what it reads and writes is not the
 * work of whatever is being tracked around it.
 */
export function outsidePeerContent<T>(run: () => T): T {
  return tracked ? tracked.run(undefined, run) : run();
}

/** Say that what another brain shared was read: its content, never its card. */
export function notePeerContent(brains: readonly string[]): void {
  const read = tracked?.getStore();
  if (read) brains.forEach((brain) => read.add(brain));
}

/** The brains whose shared content was read since the tracking began. */
export function peerContentRead(): string[] {
  return [...(tracked?.getStore() ?? [])].sort();
}
