import { describe, expect, it } from "bun:test";
import { ensureSyntaxTree } from "@codemirror/language";
import { createBodyEditorState } from "./body-editor";
import { liveMarks } from "./body-live-preview";
import { EditorState } from "@codemirror/state";
import { insertLink, parseWikiTarget, wikiLinkMarkdown } from "./body-wikilink";

function nodes(doc: string): string[] {
  const state = createBodyEditorState(doc);
  const names: string[] = [];
  ensureSyntaxTree(state, doc.length, 1000)?.iterate({
    enter: (node) => {
      names.push(`${node.name}:${doc.slice(node.from, node.to)}`);
    },
  });
  return names;
}

function shown(doc: string): string {
  const state = createBodyEditorState(doc);
  return liveMarks(state, new Set())
    .filter((mark) => mark.kind === "hide")
    .sort((left, right) => right.from - left.from)
    .reduce(
      (text, mark) => text.slice(0, mark.from) + text.slice(mark.to),
      doc,
    );
}

describe("links to entries", () => {
  it("reads [[type/id|words]] and [[id]] as links", () => {
    expect(nodes("See [[post/notes|the notes]].")).toEqual(
      expect.arrayContaining([
        "WikiLink:[[post/notes|the notes]]",
        "WikiLinkTarget:post/notes",
        "WikiLinkWords:the notes",
      ]),
    );
    expect(nodes("See [[notes]].")).toContain("WikiLinkTarget:notes");
  });

  it("leaves an image embed and an unclosed link as they are", () => {
    expect(
      nodes("![[wall.png]]").some((node) => node.startsWith("WikiLink:")),
    ).toBe(false);
    expect(
      nodes("[[unclosed").some((node) => node.startsWith("WikiLink:")),
    ).toBe(false);
  });

  it("draws a link as its words off the cursor's line", () => {
    expect(shown("See [[post/notes|the notes]].")).toBe("See the notes.");
    // Without words, the link shows what it names.
    expect(shown("See [[notes]].")).toBe("See notes.");
  });

  it("names what a link points at: a type and id, or an id alone", () => {
    expect(parseWikiTarget("post/notes-from-the-rhizome")).toEqual({
      type: "post",
      id: "notes-from-the-rhizome",
    });
    expect(parseWikiTarget("notes-from-the-rhizome")).toEqual({
      id: "notes-from-the-rhizome",
    });
    // Obsidian's heading part and file extension are not part of the entry.
    expect(parseWikiTarget("post/notes.md#Rules")).toEqual({
      type: "post",
      id: "notes",
    });
  });

  it("writes the one form, with words that cannot end it early", () => {
    expect(
      wikiLinkMarkdown({ type: "post", id: "notes", words: "The notes" }),
    ).toBe("[[post/notes|The notes]]");
    expect(
      wikiLinkMarkdown({ type: "post", id: "notes", words: "A|B ]] C" }),
    ).toBe("[[post/notes|A B C]]");
  });
});

describe("inserting a link", () => {
  const at = (doc: string, from: number, to = from): EditorState =>
    EditorState.create({ doc, selection: { anchor: from, head: to } });

  it("turns the selected words into a link to the entry chosen", () => {
    const state = at("The release checklist has the rest.", 4, 21);
    const next = state.update(
      insertLink(state, {
        kind: "entry",
        type: "documentation",
        id: "release-checklist",
        title: "Release checklist",
      }),
    ).state;
    expect(next.doc.toString()).toBe(
      "The [[documentation/release-checklist|release checklist]] has the rest.",
    );
  });

  it("with nothing selected, links by the entry's title", () => {
    const state = at("See ", 4);
    const next = state.update(
      insertLink(state, {
        kind: "entry",
        type: "post",
        id: "notes",
        title: "Notes from the rhizome",
      }),
    ).state;
    expect(next.doc.toString()).toBe(
      "See [[post/notes|Notes from the rhizome]]",
    );
    expect(next.selection.main.head).toBe(next.doc.length);
  });

  it("links a web address as an ordinary Markdown link", () => {
    const state = at("Read the field notes now.", 9, 20);
    const next = state.update(
      insertLink(state, { kind: "web", url: "https://example.org/notes" }),
    ).state;
    expect(next.doc.toString()).toBe(
      "Read the [field notes](https://example.org/notes) now.",
    );
  });
});
