import type {
  CommentAction,
  CommentPassage,
  CommentThread,
} from "@brains/contracts";
import {
  locatePassage,
  makePassageAnchor,
  type PassageRange,
} from "@brains/utils/passage-anchor";

/** A thread, and where its passage is in the text shown, if it still is. */
export interface PlacedThread {
  thread: CommentThread;
  range: PassageRange | undefined;
}

/**
 * The open threads in the order their passages come in the text, those
 * whose passage is gone last, and the resolved ones, newest first.
 */
export interface PlacedComments {
  open: PlacedThread[];
  resolved: CommentThread[];
}

export function placeComments(
  text: string,
  threads: readonly CommentThread[],
): PlacedComments {
  const open = threads
    .filter((thread) => !thread.resolved)
    .map((thread) => ({ thread, range: locatePassage(text, thread.passage) }));
  return {
    open: [
      ...open
        .filter(({ range }) => range)
        .sort(
          (a, b) =>
            (a.range?.from ?? 0) - (b.range?.from ?? 0) ||
            a.thread.created.localeCompare(b.thread.created),
        ),
      ...open.filter(({ range }) => !range),
    ],
    resolved: threads
      .filter((thread) => thread.resolved)
      .sort((a, b) =>
        (b.resolved?.at ?? "").localeCompare(a.resolved?.at ?? ""),
      ),
  };
}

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
    ...placeComments(text, threads).open.flatMap(({ thread, range }) =>
      range ? [{ id: thread.id, ...range }] : [],
    ),
    ...(writing ? [{ id: DRAFT_MARK, ...writing }] : []),
  ];
}

/** The selected words as a passage to comment on, or why they cannot be. */
export function selectedPassage(
  text: string,
  range: PassageRange | null,
): CommentPassage | undefined {
  if (!range || range.from === range.to) return undefined;
  try {
    return makePassageAnchor(text, range);
  } catch {
    // White space only, or longer than a passage may be.
    return undefined;
  }
}

/** A passage as one line for a thread's head. */
export function passageLine(passage: CommentPassage, length = 140): string {
  const line = passage.quote.replace(/\s+/g, " ").trim();
  return line.length > length
    ? `${line.slice(0, length - 1).trimEnd()}…`
    : line;
}

/** When a remark was made, briefly: the time today, else the day. */
export function remarkTime(at: string, now: Date = new Date()): string {
  const made = new Date(at);
  if (Number.isNaN(made.getTime())) return "";
  const today = made.toDateString() === now.toDateString();
  return today
    ? made.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : made.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        ...(made.getFullYear() !== now.getFullYear() && { year: "numeric" }),
      });
}

/** Who may take a thread away: who opened it, and an admin. */
export function canRemoveThread(
  thread: CommentThread,
  reader: { me: string; admin: boolean },
): boolean {
  return reader.admin || thread.remarks[0]?.by === reader.me;
}

/** Where a proposed thread's remarks were said, as one line. */
export function proposalSource(thread: CommentThread): string {
  return thread.proposed?.place
    ? `From the conversation in ${thread.proposed.place}`
    : "From a conversation";
}

/**
 * What the page marks: the threads, and the proposal in view, so its
 * passage can be seen before it is accepted.
 */
export function markedThreads(
  threads: readonly CommentThread[],
  proposals: readonly CommentThread[],
  active: string | null,
): CommentThread[] {
  const shown = proposals.find(({ id }) => id === active);
  return shown ? [...threads, shown] : [...threads];
}

/** What is still proposed once an action's answer has come back. */
export function withoutProposal(
  proposals: readonly CommentThread[],
  action: CommentAction,
): CommentThread[] {
  return action.act === "accept" || action.act === "dismiss"
    ? proposals.filter(({ id }) => id !== action.threadId)
    : [...proposals];
}

/** The threads as they are once an action's answer has come back. */
export function withThread(
  threads: readonly CommentThread[],
  action: CommentAction,
  answer: CommentThread | undefined,
): CommentThread[] {
  if (action.act === "remove")
    return threads.filter(({ id }) => id !== action.threadId);
  if (!answer) return [...threads];
  return threads.some(({ id }) => id === answer.id)
    ? threads.map((thread) => (thread.id === answer.id ? answer : thread))
    : [...threads, answer];
}
