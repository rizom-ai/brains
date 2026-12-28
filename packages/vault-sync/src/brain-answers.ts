import type { AskTurn } from "./drive-asks";
import type { CommentThread } from "./drive-comments";
import type {
  EntryLinkAnswer,
  FoundEntry,
  LinkableBrain,
  OtherBrainFound,
  RelatedEntry,
} from "./drive-entry-answers";

/** An entry the brain holds near a note, as a file of the vault. */
export interface RelatedNote extends RelatedEntry {
  /** Whether the vault holds its file, so it can be opened. */
  inVault: boolean;
}

/** An entry a search found, as a file of the vault. */
export interface FoundNote extends FoundEntry {
  /** Whether the vault holds its file, so it can be opened. */
  inVault: boolean;
}

/**
 * What a search of the brain found, or why it could not be asked. A search
 * across brains also holds what each other brain found, and names those
 * that did not answer in time and those past their limits.
 */
export type SearchAnswer =
  | {
      status: "ok";
      entries: FoundNote[];
      others?: OtherBrainFound[] | undefined;
      notAnswering?: string[] | undefined;
      busy?: string[] | undefined;
    }
  /** The brain is from before it could be searched. */
  | { status: "old-brain" }
  | { status: "offline" | "unavailable" | "signed-out" };

/**
 * What other brains hold near a file, when they were asked: each one's
 * entries by address, and those that did not answer in time and those
 * past their limits. Absent from a brain from before it could ask them.
 */
interface RelatedAcross {
  others?: OtherBrainFound[] | undefined;
  notAnswering?: string[] | undefined;
  busy?: string[] | undefined;
}

/** What the brain says is related to a file, or why it could not be asked. */
export type RelatedAnswer =
  | ({ status: "ok"; entries: RelatedNote[] } & RelatedAcross)
  /** The file is the vault's only, or has not gone up yet. */
  | { status: "not-in-brain" }
  /** The brain is from before it could tell. */
  | { status: "old-brain" }
  /** The brain keeps no index of meaning, so it has nothing of its own to tell by. */
  | ({ status: "no-index" } & RelatedAcross)
  | { status: "offline" | "unavailable" | "signed-out" };

/** Why the brain could not be asked. */
export interface DriveFailure {
  status: "offline" | "unavailable" | "signed-out";
}

/** The brains a note may link to, or why they could not be read. */
export type BrainsAnswer =
  | { status: "ok"; brains: LinkableBrain[] }
  /** The brain is from before it could tell. */
  | { status: "old-brain" }
  | DriveFailure;

/**
 * Where another brain's entry a link names is, or why it could not be
 * found: that brain shows no such entry, or did not answer.
 */
export type ResolveAnswer =
  | EntryLinkAnswer
  /** The brain is from before it could tell. */
  | { status: "old-brain" }
  | DriveFailure;

/** What came of asking the brain a question, or answering what it waits on. */
export type AskAnswer =
  | { status: "ok"; turn: AskTurn }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** The brain is from before it could be asked. */
  | { status: "old-brain" }
  | { status: "offline" | "unavailable" | "signed-out" };

/** The threads of comments on a file's entry, or why they could not be read. */
export type CommentsAnswer =
  /**
   * Every thread, resolved ones too, oldest first; and what the brain
   * suggests as threads, for this person to add or dismiss.
   */
  | { status: "ok"; threads: CommentThread[]; proposals: CommentThread[] }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** The file is the vault's only, or has not gone up yet. */
  | { status: "not-in-brain" }
  /** The brain is from before it kept comments. */
  | { status: "old-brain" }
  | DriveFailure;

/** What came of opening a thread or doing something with one. */
export type CommentAnswer =
  /** The thread as it is now; none once it is removed or dismissed. */
  | { status: "ok"; thread?: CommentThread }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** The file is the vault's only, or has not gone up yet. */
  | { status: "not-in-brain" }
  /** The brain is from before it kept comments. */
  | { status: "old-brain" }
  | DriveFailure;

/** What came of asking the brain to publish a file's entry. */
export type PublishAnswer =
  | { status: "published"; url?: string }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** The file is the vault's only, or has not gone up yet. */
  | { status: "not-in-brain" }
  /**
   * The person's version lost to a newer one in the brain: what the brain
   * holds is not what they see, so nothing was asked. The conflict waits.
   */
  | { status: "conflict" }
  /** What the person changed could not be sent first, so nothing was asked. */
  | { status: "unsent"; reason: string }
  /** The brain is from before it could be asked. */
  | { status: "old-brain" }
  | { status: "offline" | "unavailable" | "signed-out" };
