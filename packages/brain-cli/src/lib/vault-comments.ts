import type { CommentAction, CommentThread } from "@brains/vault-sync";
import { getErrorMessage } from "@brains/utils/error";
import {
  locatePassage,
  makePassageAnchor,
  type PassageAnchor,
  type PassageRange,
} from "@brains/utils/passage-anchor";
import type {
  BufferRange,
  CommentAsk,
  NoPassage,
  PlacedThread,
} from "../commands/vault-io";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Where a place in a text is in the buffer: its line, and its byte in the line. */
function placeOf(text: string, offset: number): { line: number; col: number } {
  const start = offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
  return {
    line: text.slice(0, start).split("\n").length,
    col: encoder.encode(text.slice(start, offset)).length,
  };
}

/**
 * Where a line and a byte of it are in the text. A byte past the line's end
 * is its end, and one inside a character counts that character whole.
 */
function offsetOf(lines: readonly string[], line: number, col: number): number {
  const start = lines
    .slice(0, line - 1)
    .reduce((sum, before) => sum + before.length + 1, 0);
  const bytes = encoder.encode(lines[line - 1] ?? "");
  return start + decoder.decode(bytes.subarray(0, col)).length;
}

/**
 * The passage a selection of a buffer is, kept by its words. Throws when
 * the selection holds no words or more than a passage may.
 */
export function passageAt(
  buffer: string,
  selection: BufferRange,
): PassageAnchor {
  const lines = buffer.split("\n");
  return makePassageAnchor(buffer, {
    from: offsetOf(lines, selection.line, selection.col),
    to: offsetOf(lines, selection.endLine, selection.endCol),
  });
}

/** A thread with where a stretch of the text is in the buffer; as it is without one. */
function placedAt(
  buffer: string,
  thread: CommentThread,
  range: PassageRange | undefined,
): PlacedThread {
  if (!range) return thread;
  const from = placeOf(buffer, range.from);
  const to = placeOf(buffer, range.to);
  return { ...thread, at: { ...from, endLine: to.line, endCol: to.col } };
}

/**
 * The threads of a note as an editor lists them, each with where its passage
 * is in the buffer now: the open ones in the order of their passages, those
 * whose passage is gone after them, then the resolved ones, newest first.
 */
export function placedThreads(
  buffer: string,
  threads: readonly CommentThread[],
): PlacedThread[] {
  const placed = threads.map((thread) => ({
    thread,
    range: locatePassage(buffer, thread.passage),
  }));
  const open = placed.filter(({ thread }) => !thread.resolved);
  return [
    ...open
      .filter(({ range }) => range)
      .sort(
        (a, b) =>
          (a.range?.from ?? 0) - (b.range?.from ?? 0) ||
          a.thread.created.localeCompare(b.thread.created),
      ),
    ...open.filter(({ range }) => !range),
    ...placed
      .filter(({ thread }) => thread.resolved)
      .sort((a, b) =>
        (b.thread.resolved?.at ?? "").localeCompare(
          a.thread.resolved?.at ?? "",
        ),
      ),
  ].map(({ thread, range }) => placedAt(buffer, thread, range));
}

/**
 * What the brain suggests as threads, in the order it gave them, each with
 * where its passage is in the buffer now.
 */
export function placedProposals(
  buffer: string,
  proposals: readonly CommentThread[],
): PlacedThread[] {
  return proposals.map((proposal) =>
    placedAt(buffer, proposal, locatePassage(buffer, proposal.passage)),
  );
}

/**
 * What an editor does with a comment, as the brain takes it: a selection of
 * the buffer as its passage. Or why the selection is no passage.
 */
export function commentActionOf(asked: CommentAsk): CommentAction | NoPassage {
  if (asked.act !== "open" && asked.act !== "attach") return asked;
  const { buffer, selection, ...rest } = asked;
  try {
    return { ...rest, passage: passageAt(buffer, selection) };
  } catch (error) {
    return { status: "no-passage", reason: getErrorMessage(error) };
  }
}
