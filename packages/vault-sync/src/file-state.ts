import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { PathState, SyncState } from "./state";

export type FileState =
  /** The vault and the brain hold what they last agreed on. */
  | "in-step"
  /** Only the vault has it: never sent, or edited after the brain deleted it. */
  | "new-here"
  /** Only the brain has it: never fetched, or changed there after it went here. */
  | "new-in-brain"
  /** In both, and never compared. */
  | "met"
  | "changed-here"
  | "changed-in-brain"
  | "changed-in-both"
  /** Gone from the vault, and nobody said it was deleted. */
  | "missing-here"
  /** The person deleted it; the brain has not. */
  | "deleted-here"
  | "deleted-in-brain"
  | "gone"
  /** Either name of a rename the brain has not made yet. */
  | "renaming";

const COMPARED = [
  "in-step",
  "new-here",
  "new-in-brain",
  "met",
  "changed-here",
  "changed-in-brain",
  "changed-in-both",
  "missing-here",
  "deleted-here",
  "deleted-in-brain",
  "gone",
  "renaming",
] as const satisfies readonly FileState[];

/**
 * What a sync does with a file, by how the vault and the brain compare. A
 * file whose rename waits for the brain is neither sent, fetched nor
 * deleted: under its new name it would become a second entry.
 */
export const fileMachine: StateMachine<
  FileState,
  "send" | "meet" | "fetch" | "deleteThere" | "deleteHere" | "forget"
> = defineStateMachine({
  name: "vault file",
  // A file is compared anew at each sync, whatever it was at the last one.
  initial: COMPARED,
  states: COMPARED,
  steps: {
    send: {
      from: ["new-here", "changed-here", "changed-in-both"],
      to: "in-step",
    },
    /** The same on both sides, or the vault's gives way. */
    meet: { from: ["met"], to: "in-step" },
    fetch: {
      from: ["new-in-brain", "changed-in-brain", "missing-here"],
      to: "in-step",
    },
    deleteThere: { from: ["deleted-here", "missing-here"], to: "gone" },
    deleteHere: { from: ["deleted-in-brain"], to: "gone" },
    forget: { from: ["gone"], to: "gone" },
  },
});

/** How the vault and the brain compare on one file. */
export function fileState(
  path: string,
  state: Pick<SyncState, "renames" | "deletes">,
  seen: {
    /** What they last agreed on. */
    known: Pick<PathState, "etag" | "hash"> | undefined;
    /** The brain's version now. */
    etag: string | undefined;
    /** The vault's file now. */
    file: { hash: string } | undefined;
  },
): FileState {
  const { known, etag, file } = seen;
  if (isRenaming(state, path)) return "renaming";
  if (!known) {
    if (file) return etag === undefined ? "new-here" : "met";
    return etag === undefined ? "gone" : "new-in-brain";
  }
  const changedInBrain = etag !== undefined && etag !== known.etag;
  if (!file) {
    if (etag === undefined) return "gone";
    if (changedInBrain) return "new-in-brain";
    return state.deletes.includes(path) ? "deleted-here" : "missing-here";
  }
  const changedHere = file.hash !== known.hash;
  // Deleted in the brain, edited here: the edit survives as a new entry.
  if (etag === undefined) return changedHere ? "new-here" : "deleted-in-brain";
  if (changedHere) return changedInBrain ? "changed-in-both" : "changed-here";
  return changedInBrain ? "changed-in-brain" : "in-step";
}

/** Whether a rename of the file, from or to this name, waits for the brain. */
export function isRenaming(
  { renames }: Pick<SyncState, "renames">,
  path: string,
): boolean {
  return renames.some(({ from, to }) => from === path || to === path);
}
