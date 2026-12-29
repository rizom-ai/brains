import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import type { TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { prefixFor, type BlockKind } from "./body-formatting";
import { openImagePicker } from "./body-images";

/**
 * The / menu: a slash at the start of a line offers blocks to write in.
 * Choosing one replaces the slash with the block's Markdown.
 */
export interface SlashItem {
  label: string;
  /** What it is written as, for those who want to learn it. */
  markdown: string;
  section: "Text" | "Insert";
  block?: BlockKind;
  /** Text put in place of the slash; the cursor goes to its marker. */
  insert?: { text: string; cursor: number };
  /** Opens a chooser instead of writing Markdown. */
  opens?: "image";
}

export const SLASH_ITEMS: readonly SlashItem[] = [
  { label: "Heading", markdown: "##", section: "Text", block: "heading" },
  {
    label: "Subheading",
    markdown: "###",
    section: "Text",
    block: "subheading",
  },
  { label: "Bulleted list", markdown: "-", section: "Text", block: "bullet" },
  {
    label: "Numbered list",
    markdown: "1.",
    section: "Text",
    block: "numbered",
  },
  { label: "Checklist", markdown: "[ ]", section: "Text", block: "checklist" },
  { label: "Quote", markdown: ">", section: "Text", block: "quote" },
  { label: "Image…", markdown: "![ ]", section: "Insert", opens: "image" },
  {
    label: "Code",
    markdown: "```",
    section: "Insert",
    insert: { text: "```\n\n```", cursor: 4 },
  },
  {
    label: "Table",
    markdown: "| |",
    section: "Insert",
    insert: {
      text: "| Column | Column |\n| --- | --- |\n|  |  |",
      cursor: 2,
    },
  },
  {
    label: "Divider",
    markdown: "---",
    section: "Insert",
    insert: { text: "---\n\n", cursor: 5 },
  },
];

const SECTIONS = {
  Text: { name: "Text", rank: 0 },
  Insert: { name: "Insert", rank: 1 },
} as const;

/** Replaces the slash and what follows it with the chosen block. */
export function slashItemChange(
  item: SlashItem,
  from: number,
  to: number,
): TransactionSpec {
  if (item.insert)
    return {
      changes: { from, to, insert: item.insert.text },
      selection: { anchor: from + item.insert.cursor },
      scrollIntoView: true,
      userEvent: "input.format",
    };
  // A slash only opens the menu at the start of a line, so the slash and
  // its query give way to the block's own start.
  const prefix = prefixFor(item.block ?? "text", 0);
  return {
    changes: { from, to, insert: prefix },
    selection: { anchor: from + prefix.length },
    scrollIntoView: true,
    userEvent: "input.format",
  };
}

export function slashCompletions(
  context: CompletionContext,
): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const before = context.state.sliceDoc(line.from, context.pos);
  const match = /^(\s*)\/([\p{L} ]*)$/u.exec(before);
  if (!match) return null;
  const slash = line.from + (match[1]?.length ?? 0);
  return {
    // The query is what follows the slash; the slash goes with the choice.
    from: slash + 1,
    // In the order drawn: text blocks first, then what can be inserted.
    options: SLASH_ITEMS.map((item, index): Completion => ({
      label: item.label,
      detail: item.markdown,
      section: SECTIONS[item.section],
      boost: 50 - index,
      apply: (view: EditorView, _completion, _from, to): void => {
        if (item.opens === "image") {
          view.dispatch({ changes: { from: slash, to } });
          openImagePicker(view);
          return;
        }
        view.dispatch(slashItemChange(item, slash, to));
      },
    })),
    validFor: /^[\p{L} ]*$/u,
  };
}
