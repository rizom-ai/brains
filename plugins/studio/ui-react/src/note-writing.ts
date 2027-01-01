import type { EntityContentForm } from "@brains/contracts";
import { isRecord } from "@brains/utils/is-record";
import type { EntityDetail } from "./api";
import type { StudioNoteDrafts } from "./studio-note-drafts";
import { noteWritingBody } from "../../src/note-draft-contract";
import { repeatsTitle } from "../../src/repeated-title";
import {
  FRONTMATTER_BLOCK,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import {
  EditorSelection,
  EditorState,
  type Extension,
} from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";

/** Only fold a complete mapping. Markdown rules, malformed YAML and an
 * unfinished header must remain visible, not silently lose a paragraph. */
export function noteHeader(source: string): string {
  const block = FRONTMATTER_BLOCK.exec(source)?.[0];
  if (!block?.endsWith("\n")) return "";
  try {
    const { data } = readMarkdownFrontmatter(block);
    return isRecord(data) && Object.keys(data).length ? block : "";
  } catch {
    // Invalid input is still editable Markdown, not a metadata block.
    return "";
  }
}

/** A title taken from the text is edited in the text itself. Don't put
 * another copy above the toolbar. A distinct title or a later heading stays. */
export function opensWithTitle(body: string, title: string): boolean {
  const heading = /^(?:[ \t]*\r?\n)*#[ \t]+([^\r\n]+)/.exec(body)?.[1];
  return repeatsTitle(heading, title);
}

/** Start from a saved, shareable note. Never send its metadata to the card body. */
export function noteCardAction(
  note: Pick<EntityDetail, "id" | "body" | "frontmatter" | "contentHash">,
  title: string,
  unsaved: boolean,
  drafts: StudioNoteDrafts,
  showBoard: () => void,
  /** A raw note's body is its whole document; any other note's is a body. */
  form: EntityContentForm,
): { label: string; open?: () => void } | undefined {
  const visibility = note.frontmatter["visibility"];
  if (visibility !== "public" && visibility !== "shared") return undefined;
  if (unsaved) return { label: "Save note before creating a task" };
  // The Board can only link back to ids within its link target limit.
  if (note.id.length > 120)
    return { label: "Note ID too long for a task link" };
  // The same writing a post starts from, cut where the brain cuts the header.
  const text = noteWritingBody(note.body, title, form);
  if (text === undefined)
    return { label: "Check the note's opening frontmatter first" };
  const existing = drafts.readNewCard();
  return {
    label:
      existing.source || Object.keys(existing.fields).length
        ? "Resume unfinished task"
        : "Create task from note",
    open: (): void => {
      drafts.openCard(
        { id: note.id, hash: note.contentHash, title, visibility },
        text,
      );
      showBoard();
    },
  };
}

/** CodeMirror counts a line break as one character. Ask edits the original file. */
export function noteSelection(
  source: string,
  range: { from: number; to: number },
): { from: number; to: number } {
  let { from, to } = range;
  for (const match of source.matchAll(/\r\n/g)) {
    if (match.index >= to) break;
    if (match.index < from) from++;
    to++;
  }
  return { from, to };
}

/** Keep one Markdown document, history and coordinate system for both
 * views. The folded header is outside the writing selection, even for
 * Select All, and Backspace at the start cannot eat its closing fence. */
export function foldNoteHeader(header: string): Extension {
  const length = header.length;
  if (!length) return [];
  const folded = Decoration.set([
    Decoration.replace({
      block: true,
      inclusiveStart: true,
      inclusiveEnd: false,
    }).range(0, length),
  ]);
  const present = (state: EditorState): boolean =>
    state.doc.sliceString(0, length) === header;
  return [
    EditorView.decorations.compute(["doc"], (state) =>
      present(state) ? folded : Decoration.none,
    ),
    EditorState.transactionFilter.of((tr) => {
      if (!present(tr.startState)) return tr;
      if (tr.changes.touchesRange(0, length - 1)) return [];
      const range = tr.newSelection.main;
      if (range.from >= length) return tr;
      return [
        tr,
        {
          sequential: true,
          selection: EditorSelection.single(
            Math.max(range.anchor, length),
            Math.max(range.head, length),
          ),
        },
      ];
    }),
  ];
}
