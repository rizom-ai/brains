import type { EditorState, TransactionSpec } from "@codemirror/state";
import { styleTags, tags } from "@lezer/highlight";
import type { InlineContext, MarkdownConfig } from "@lezer/markdown";

/**
 * Links to entries have one form: `[[type/id|words]]`. The vault mirrors the
 * brain's folders, so Obsidian follows them as they are; a short `[[id]]`,
 * as Obsidian users type it, is read as well.
 */
export const WikiLink: MarkdownConfig = {
  defineNodes: ["WikiLink", "WikiLinkMark", "WikiLinkTarget", "WikiLinkWords"],
  props: [
    styleTags({
      WikiLinkMark: tags.processingInstruction,
      WikiLinkTarget: tags.url,
      WikiLinkWords: tags.link,
    }),
  ],
  parseInline: [
    {
      name: "WikiLink",
      before: "Link",
      parse(cx: InlineContext, next: number, pos: number): number {
        // "[[" opens a link; "![[" is an image embed, left to the vault.
        if (next !== 91 || cx.char(pos + 1) !== 91 || cx.char(pos - 1) === 33)
          return -1;
        const rest = cx.slice(pos + 2, cx.end);
        const close = rest.indexOf("]]");
        if (close <= 0) return -1;
        const inner = rest.slice(0, close);
        if (/[\n[]/.test(inner)) return -1;
        const end = pos + 2 + close + 2;
        const pipe = inner.indexOf("|");
        const parts =
          pipe >= 0
            ? [
                cx.elt("WikiLinkTarget", pos + 2, pos + 2 + pipe),
                cx.elt("WikiLinkMark", pos + 2 + pipe, pos + 3 + pipe),
                cx.elt("WikiLinkWords", pos + 3 + pipe, end - 2),
              ]
            : [cx.elt("WikiLinkTarget", pos + 2, end - 2)];
        return cx.addElement(
          cx.elt("WikiLink", pos, end, [
            cx.elt("WikiLinkMark", pos, pos + 2),
            ...parts,
            cx.elt("WikiLinkMark", end - 2, end),
          ]),
        );
      },
    },
  ],
};

/** Sent from the writing when a link to an entry is followed (⌘-click). */
export const OPEN_WIKI_LINK_EVENT = "studio:open-wiki-link";

/** What a link names: an entry's type and id, or, typed short, its id. */
export function parseWikiTarget(target: string): {
  type?: string;
  id: string;
} {
  const path = target.split("#")[0]?.trim().replace(/\.md$/i, "") ?? "";
  const slash = path.lastIndexOf("/");
  return slash > 0
    ? { type: path.slice(0, slash), id: path.slice(slash + 1) }
    : { id: path };
}

/** The one form a link to an entry is written in. */
export function wikiLinkMarkdown(entry: {
  type: string;
  id: string;
  words: string;
}): string {
  const words = entry.words
    .replace(/\||\]\]|\[\[/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `[[${entry.type}/${entry.id}|${words}]]`;
}

/** What a link is made to: an entry, or a web address. */
export type LinkChoice =
  | { kind: "entry"; type: string; id: string; title: string }
  | { kind: "web"; url: string };

/**
 * Makes the selected words a link, or, with nothing selected, inserts one
 * by the entry's title (or the address). The cursor ends after it.
 */
export function insertLink(
  state: EditorState,
  choice: LinkChoice,
): TransactionSpec {
  const range = state.selection.main;
  const selected = state.sliceDoc(range.from, range.to).trim();
  const insert =
    choice.kind === "entry"
      ? wikiLinkMarkdown({
          type: choice.type,
          id: choice.id,
          words: selected || choice.title,
        })
      : `[${(selected || choice.url).replace(/[[\]]/g, "")}](${choice.url})`;
  return {
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: range.from + insert.length },
    scrollIntoView: true,
    userEvent: "input.link",
  };
}
