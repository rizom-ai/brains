import type { CommentPassage, CommentThread } from "@brains/contracts";
import { commentMarks as threadMarks } from "@brains/utils/comment-threads";
import { locatePassage } from "@brains/utils/passage-anchor";

export {
  markedThreads,
  passageLine,
  placeComments,
  proposalSource,
  remarkTime,
  selectedPassage,
  withoutProposal,
  withThread,
} from "@brains/utils/comment-threads";

/** The mark of the passage a comment is being written on: no thread yet. */
export const DRAFT_MARK = "";

/**
 * Where the open threads' passages are in the text, and the passage a
 * comment is being written on: what the page marks.
 */
export function commentMarks(
  text: string,
  threads: readonly CommentThread[],
  draft?: CommentPassage | null,
): { id: string; from: number; to: number }[] {
  const writing = draft ? locatePassage(text, draft) : undefined;
  return [
    ...threadMarks(text, threads),
    ...(writing ? [{ id: DRAFT_MARK, ...writing }] : []),
  ];
}

/** Who may take a thread away: who opened it, and an admin. */
export function canRemoveThread(
  thread: CommentThread,
  reader: { me: string; admin: boolean },
): boolean {
  return reader.admin || thread.remarks[0]?.by === reader.me;
}
