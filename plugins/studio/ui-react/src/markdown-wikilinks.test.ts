import { describe, expect, it } from "bun:test";
import { linkWikiText, WIKI_LINK_MARKER } from "./markdown-wikilinks";

function paragraph(text: string): { type: string; children: unknown[] } {
  return { type: "paragraph", children: [{ type: "text", value: text }] };
}

describe("links to entries in rendered Markdown", () => {
  it("makes [[type/id|words]] a link to the entry's Studio page", () => {
    const tree = paragraph("See [[post/notes|the notes]] now.");
    linkWikiText(tree, "/studio");
    expect(tree.children).toEqual([
      { type: "text", value: "See " },
      {
        type: "link",
        url: "/studio/entities/post/notes",
        children: [{ type: "text", value: "the notes" }],
      },
      { type: "text", value: " now." },
    ]);
  });

  it("marks a short [[id]] to be found when it is followed", () => {
    const tree = paragraph("See [[notes]].");
    linkWikiText(tree, "/studio");
    expect(tree.children[1]).toEqual({
      type: "link",
      url: `${WIKI_LINK_MARKER}notes`,
      children: [{ type: "text", value: "notes" }],
    });
  });

  it("shows a link to another brain's entry as its words", () => {
    const tree = paragraph("See [[@yeehaa.io/post/scale|Scale]] now.");
    linkWikiText(tree, "/studio");
    expect(tree.children).toEqual([
      { type: "text", value: "See " },
      { type: "text", value: "Scale" },
      { type: "text", value: " now." },
    ]);
  });

  it("leaves code, image embeds and existing links alone", () => {
    const tree = {
      type: "root",
      children: [
        { type: "inlineCode", value: "[[post/a]]" },
        paragraph("![[wall.png]]"),
        {
          type: "link",
          url: "https://example.org",
          children: [{ type: "text", value: "[[post/a]]" }],
        },
      ],
    };
    const before = JSON.stringify(tree);
    linkWikiText(tree, "/studio");
    expect(JSON.stringify(tree)).toBe(before);
  });
});
