import {
  locatePassage,
  makePassageAnchor,
  type PassageAnchor,
  type PassageRange,
} from "./passage-anchor";

/** The fields used to place threads from either a vault or Studio. */
interface PassageThread {
  id: string;
  passage: PassageAnchor;
  created: string;
  resolved?: { at: string } | undefined;
  proposed?: { place?: string | undefined } | undefined;
}

interface PlacedComments<T> {
  open: { thread: T; range: PassageRange | undefined }[];
  resolved: T[];
}

/**
 * Open threads follow the text. Threads whose passage is gone keep their
 * original order at the end. Resolved threads are listed separately, newest first.
 */
export function placeComments<T extends PassageThread>(
  text: string,
  threads: readonly T[],
): PlacedComments<T> {
  const open = threads
    .filter((thread) => !thread.resolved)
    .map((thread) => ({ thread, range: locatePassage(text, thread.passage) }));
  open.sort((a, b) => {
    if (!a.range) return b.range ? 1 : 0;
    if (!b.range) return -1;
    return (
      a.range.from - b.range.from ||
      a.thread.created.localeCompare(b.thread.created)
    );
  });

  const resolved = threads
    .filter((thread) => thread.resolved)
    .sort((a, b) => (b.resolved?.at ?? "").localeCompare(a.resolved?.at ?? ""));
  return { open, resolved };
}

/** The ranges an editor can highlight for open threads. */
export function commentMarks(
  text: string,
  threads: readonly PassageThread[],
): { id: string; from: number; to: number }[] {
  return placeComments(text, threads).open.flatMap(({ thread, range }) =>
    range ? [{ id: thread.id, ...range }] : [],
  );
}

/** Return an anchor only when the selection is a valid passage. */
export function selectedPassage(
  text: string,
  range: PassageRange | null,
): PassageAnchor | undefined {
  if (!range || range.from === range.to) return undefined;
  try {
    return makePassageAnchor(text, range);
  } catch {
    // White space only, or longer than a passage may be.
    return undefined;
  }
}

/** A passage as one line for a thread's head. */
export function passageLine(passage: PassageAnchor, length = 140): string {
  const line = passage.quote.replace(/\s+/g, " ").trim();
  return line.length > length
    ? `${line.slice(0, length - 1).trimEnd()}…`
    : line;
}

/** Show the time for remarks made today and the date for older ones. */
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

/** Highlight the proposal in view alongside the accepted threads. */
export function markedThreads<T extends { id: string }>(
  threads: readonly T[],
  proposals: readonly T[],
  active: string | null | undefined,
): T[] {
  const shown = proposals.find(({ id }) => id === active);
  return shown ? [...threads, shown] : [...threads];
}

/** The conversation that supplied a proposed thread, when known. */
export function proposalSource(thread: PassageThread): string {
  return thread.proposed?.place
    ? `From the conversation in ${thread.proposed.place}`
    : "From a conversation";
}

/** Opening a thread is the only action without an existing thread id. */
type ThreadAction = { act: "open" } | { act: string; threadId: string };

/** An accepted or dismissed proposal leaves the list of suggestions. */
export function withoutProposal<T extends { id: string }>(
  proposals: readonly T[],
  action: ThreadAction,
): T[] {
  return action.act === "accept" || action.act === "dismiss"
    ? proposals.filter(({ id }) => id !== action.threadId)
    : [...proposals];
}

/** Apply the server's answer without changing the order of existing threads. */
export function withThread<
  T extends { id: string },
  Action extends ThreadAction,
>(threads: readonly T[], action: Action, answer: T | undefined): T[] {
  if (action.act === "remove")
    return threads.filter(({ id }) => id !== action.threadId);
  if (!answer) return [...threads];
  return threads.some(({ id }) => id === answer.id)
    ? threads.map((thread) => (thread.id === answer.id ? answer : thread))
    : [...threads, answer];
}
