import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Set while something keeps track of what it reads of other brains. Made on
 * first use: Studio's browser bundle loads this module, and has no
 * AsyncLocalStorage.
 */
let tracked: AsyncLocalStorage<Tracked | undefined> | undefined;

interface Tracked {
  /** What was read inside it. */
  read: Set<string>;
  /** What it builds on had read: an earlier answer, the turn that queued it. */
  inherited: Set<string>;
  /** What this runs inside, which reads whatever is read here. */
  outer: Tracked | undefined;
  /** How a person is asked before a public entry is kept here for it. */
  asks: PeerContentAsk | undefined;
}

/**
 * How a person says that a public entry may stay in this brain for what was
 * read: they approve a request that tells them, or whoever calls for them
 * says so in the call. Nobody is there to ask in a job.
 */
export type PeerContentAsk = "approval" | "input";

/**
 * Run something that will say whose words it was given: until it settles,
 * `peerContentRead` names each brain whose shared content was read inside
 * it, a plugin's own reads too. `already` is what was read for it before,
 * as a queued job's was by the turn that queued it. `asks` where a
 * person is there to be asked before a public entry written from it stays here.
 */
export function trackPeerContent<T>(
  run: () => T,
  already: readonly string[] = [],
  asks?: PeerContentAsk,
): T {
  tracked ??= new AsyncLocalStorage();
  return tracked.run(
    {
      read: new Set(),
      inherited: new Set(already),
      outer: tracked.getStore(),
      asks,
    },
    run,
  );
}

/**
 * Run something on its own account: what it reads and writes is not the
 * work of whatever is being tracked around it.
 */
export function outsidePeerContent<T>(run: () => T): T {
  return tracked ? tracked.run(undefined, run) : run();
}

/** Run what the person has been told of: its writes ask nothing more. */
export function withPeerContentAgreed<T>(run: () => T): T {
  const store = tracked?.getStore();
  return tracked && store
    ? tracked.run({ ...store, asks: undefined }, run)
    : run();
}

/** How a person is to be asked before a public entry is kept here, if one is. */
export function peerContentAsk(): PeerContentAsk | undefined {
  return tracked?.getStore()?.asks;
}

/** Say that what another brain shared was read: its content, never its card. */
export function notePeerContent(brains: readonly string[]): void {
  noteRead(tracked?.getStore(), brains);
}

function noteRead(store: Tracked | undefined, brains: readonly string[]): void {
  if (!store) return;
  brains.forEach((brain) => store.read.add(brain));
  noteRead(store.outer, brains);
}

/**
 * Say that what this builds on had read it: an earlier answer it was given.
 * What is written now may hold it, and nothing was read again.
 */
export function inheritPeerContent(brains: readonly string[]): void {
  const store = tracked?.getStore();
  brains.forEach((brain) => store?.inherited.add(brain));
}

/** The brains whose words what is written now may hold: read or inherited. */
export function peerContentRead(): string[] {
  const store = tracked?.getStore();
  return store ? [...new Set([...store.read, ...store.inherited])].sort() : [];
}

/** The brains whose shared content was itself read since the tracking began. */
export function peerContentReadHere(): string[] {
  return [...(tracked?.getStore()?.read ?? [])].sort();
}
