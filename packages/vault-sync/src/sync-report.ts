export type SyncStatus =
  | "synced"
  /** The vault was never synced: a plan waits for the person's yes. */
  | "first-sync"
  | "offline"
  /** The brain is there but not answering for now, as during a deploy. */
  | "unavailable"
  | "signed-out"
  | "no-drive"
  /** The brain is from before the sync endpoints: it is not synced with. */
  | "old-brain";

export interface FileNote {
  path: string;
  reason: string;
}

export type Notice =
  /** A version lost; its text is in the Conflicts folder, and in the brain's Inbox when kept there. */
  | { kind: "conflict"; path: string; copy: string; inInbox: boolean }
  /** The person chose their version of a conflict, but its file changed after the two were shown: nothing was replaced. */
  | { kind: "conflict-changed"; path: string }
  /** A rename the brain refused was undone in the vault. */
  | { kind: "rename-undone"; from: string; to: string; reason: string };

/**
 * What a file in the vault is to the brain: in step with it, waiting to go
 * up, kept in the vault only, or with another version waiting to be compared.
 */
export type FileMark = "synced" | "waiting" | "local" | "conflict";

/** A conflict the person has not chosen a version for yet. */
export interface OpenConflict {
  /** The file both sides changed. */
  path: string;
  /** The person's version, in the Conflicts folder. */
  copy: string;
  flavor: "text" | "file";
  /** The brain's version, now in the file; absent when the file is gone. */
  brains?: string;
  /** The person's version; text files only. */
  yours?: string;
  /** What the file held when this was listed, by its hash; absent when the file is gone. */
  seen?: string;
}

/** Deletions the sync did not make on its own, for the person to decide. */
export interface DeleteDecision {
  /** Files missing from the vault without the plugin seeing them deleted, or too many at once. */
  localMissing: string[];
  /** Entries gone from the brain, when there are too many at once. */
  remoteGone: string[];
}

/** What the first sync of a vault will do, before anything is written. */
export interface FirstSyncPlan {
  download: string[];
  upload: string[];
  /** In both, with the same text: recorded as in step. */
  agreed: string[];
  /** In both, with different text: the vault's file goes to Conflicts first. */
  replace: string[];
  localOnly: FileNote[];
}

export interface SyncReport {
  status: SyncStatus;
  firstSync?: FirstSyncPlan;
  downloaded: string[];
  uploaded: string[];
  /** Files moved in the vault without the editor telling, moved in the brain too. */
  moved: { from: string; to: string }[];
  deletedInBrain: string[];
  trashed: string[];
  notices: Notice[];
  /** Files the brain refused, with its reason; they stay as they are. */
  issues: FileNote[];
  /** Files the brain has no place for. */
  localOnly: FileNote[];
  /** The types a partial sync compared; absent when everything was. */
  scope?: string[];
  decision?: DeleteDecision;
}

export function newReport(status: SyncStatus = "synced"): SyncReport {
  return {
    status,
    downloaded: [],
    uploaded: [],
    moved: [],
    deletedInBrain: [],
    trashed: [],
    notices: [],
    issues: [],
    localOnly: [],
  };
}
