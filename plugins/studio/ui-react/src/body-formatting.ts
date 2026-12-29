import {
  EditorSelection,
  type EditorState,
  type TransactionSpec,
} from "@codemirror/state";

/**
 * Formatting as edits to the Markdown: what the bar, the / menu and the
 * shortcuts do. Each returns the change for the editor to apply, so the
 * document only ever holds what a person could have typed.
 */
export type InlineMark = "**" | "*" | "~~" | "`";

export type BlockKind =
  | "text"
  | "heading"
  | "subheading"
  | "bullet"
  | "numbered"
  | "checklist"
  | "quote";

const BLOCK_PREFIX =
  /^(\s*)(#{1,6}\s+|>\s?|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+)?/;

function kindOfPrefix(prefix: string): BlockKind {
  if (/^###/.test(prefix)) return "subheading";
  if (/^#/.test(prefix)) return "heading";
  if (/^>/.test(prefix)) return "quote";
  if (/\[[ xX]\]/.test(prefix)) return "checklist";
  if (/^[-*+]/.test(prefix)) return "bullet";
  if (/^\d/.test(prefix)) return "numbered";
  return "text";
}

/** The Markdown that starts a line of this kind (a list's first item). */
export function prefixFor(kind: BlockKind, index: number): string {
  switch (kind) {
    case "heading":
      return "## ";
    case "subheading":
      return "### ";
    case "bullet":
      return "- ";
    case "numbered":
      return `${index + 1}. `;
    case "checklist":
      return "- [ ] ";
    case "quote":
      return "> ";
    case "text":
      return "";
  }
}

/** The kind of block at a position: what the bar's style shows. */
export function blockKindAt(state: EditorState, position: number): BlockKind {
  const line = state.doc.lineAt(position);
  const match = BLOCK_PREFIX.exec(line.text);
  return kindOfPrefix(match?.[2] ?? "");
}

/** Every line the selection touches, in order, without repeats. */
function selectedLines(state: EditorState): number[] {
  const lines = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let line = first; line <= last; line += 1) lines.add(line);
  }
  return [...lines].sort((left, right) => left - right);
}

/**
 * Makes the touched lines a kind of block. Asked for the kind they already
 * all are, it turns them back to text.
 */
export function setBlock(state: EditorState, kind: BlockKind): TransactionSpec {
  const lines = selectedLines(state);
  const already = lines.every(
    (number) => blockKindAt(state, state.doc.line(number).from) === kind,
  );
  const target: BlockKind = already ? "text" : kind;
  return {
    changes: lines.map((number, index) => {
      const line = state.doc.line(number);
      const match = BLOCK_PREFIX.exec(line.text);
      const indent = match?.[1] ?? "";
      const prefix = match?.[2] ?? "";
      return {
        from: line.from + indent.length,
        to: line.from + indent.length + prefix.length,
        insert: prefixFor(target, index),
      };
    }),
    scrollIntoView: true,
    userEvent: "input.format",
  };
}

/**
 * Wraps the selection in a mark, or unwraps it where it is already wrapped,
 * selected inside the marks or with them. With nothing selected it opens a
 * pair to type into.
 */
export function toggleInline(
  state: EditorState,
  mark: InlineMark,
): TransactionSpec {
  const size = mark.length;
  return {
    ...state.changeByRange((range) => {
      const before = state.sliceDoc(range.from - size, range.from);
      const after = state.sliceDoc(range.to, range.to + size);
      const text = state.sliceDoc(range.from, range.to);
      if (!range.empty && before === mark && after === mark)
        return {
          changes: [
            { from: range.from - size, to: range.from },
            { from: range.to, to: range.to + size },
          ],
          range: EditorSelection.range(range.from - size, range.to - size),
        };
      if (
        text.length >= size * 2 &&
        text.startsWith(mark) &&
        text.endsWith(mark)
      )
        return {
          changes: [
            { from: range.from, to: range.from + size },
            { from: range.to - size, to: range.to },
          ],
          range: EditorSelection.range(range.from, range.to - size * 2),
        };
      return {
        changes: [
          { from: range.from, insert: mark },
          { from: range.to, insert: mark },
        ],
        range: EditorSelection.range(range.from + size, range.to + size),
      };
    }),
    scrollIntoView: true,
    userEvent: "input.format",
  };
}

/** A divider on its own line, with the cursor after it. */
export function insertDivider(state: EditorState): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head);
  const insert = line.text.trim() ? "\n\n---\n\n" : "---\n\n";
  const from = line.text.trim() ? line.to : line.from;
  return {
    changes: { from, to: line.to, insert },
    selection: { anchor: from + insert.length },
    scrollIntoView: true,
    userEvent: "input.format",
  };
}
