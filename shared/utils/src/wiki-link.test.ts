import { describe, expect, it } from "bun:test";
import {
  convertWikiLinks,
  findWikiLinks,
  parseWikiTarget,
  wikiLinkMarkdown,
} from "./wiki-link";

describe("links to entries", () => {
  it("reads what a link names", () => {
    expect(parseWikiTarget("post/notes")).toEqual({
      type: "post",
      id: "notes",
    });
    expect(parseWikiTarget("notes")).toEqual({ id: "notes" });
    expect(parseWikiTarget("post/notes.md#Steps")).toEqual({
      type: "post",
      id: "notes",
      heading: "Steps",
    });
    expect(parseWikiTarget(" notes#Steps ")).toEqual({
      id: "notes",
      heading: "Steps",
    });
  });

  it("reads a link to another brain's entry by its address", () => {
    expect(parseWikiTarget("@yeehaa.io/post/scale#Opening")).toEqual({
      brain: "yeehaa.io",
      type: "post",
      id: "scale",
      heading: "Opening",
    });
    expect(parseWikiTarget("@yeehaa.io/series/essays:part-1")).toEqual({
      brain: "yeehaa.io",
      type: "series",
      id: "essays:part-1",
    });
  });

  it("writes a link to another brain's entry with its brain", () => {
    expect(
      wikiLinkMarkdown({
        brain: "yeehaa.io",
        type: "post",
        id: "scale",
        words: "Scale",
      }),
    ).toBe("[[@yeehaa.io/post/scale|Scale]]");
  });

  it("writes the one full form, keeping a heading", () => {
    expect(
      wikiLinkMarkdown({ type: "post", id: "notes", words: "the notes" }),
    ).toBe("[[post/notes|the notes]]");
    expect(
      wikiLinkMarkdown({
        type: "post",
        id: "notes",
        heading: "Steps",
        words: "a | b ]] c",
      }),
    ).toBe("[[post/notes#Steps|a b c]]");
  });

  it("finds links, not embeds, and none in code", () => {
    const body = [
      "See [[notes]], [[post/notes|the notes]] and [[notes#Steps]].",
      "![[wall.png]] and `[[in-code]]`",
      "```",
      "[[in-a-fence]]",
      "```",
      "Last [[x|y]]",
    ].join("\n");
    expect(
      findWikiLinks(body).map(({ raw, target, words }) => ({
        raw,
        target,
        words,
      })),
    ).toEqual([
      { raw: "[[notes]]", target: "notes", words: undefined },
      {
        raw: "[[post/notes|the notes]]",
        target: "post/notes",
        words: "the notes",
      },
      { raw: "[[notes#Steps]]", target: "notes#Steps", words: undefined },
      { raw: "[[x|y]]", target: "x", words: "y" },
    ]);
    const [first] = findWikiLinks(body);
    expect(body.slice(first?.from, first?.to)).toBe("[[notes]]");
  });
});

describe("converting links to the one form", () => {
  const entries = [
    { type: "post", id: "notes", title: "Notes from the rhizome" },
    { type: "series", id: "trust", title: "Trust & Identity" },
    { type: "topic", id: "trust", title: "Trust" },
  ];
  const find = (id: string): typeof entries =>
    entries.filter((entry) => entry.id === id);

  it("writes short links and links without words in full, by the entry's title", () => {
    const result = convertWikiLinks(
      "See [[notes]], [[notes|my notes]], [[notes#Rules]] and [[post/notes]].",
      find,
    );
    expect(result.content).toBe(
      "See [[post/notes|Notes from the rhizome]], [[post/notes|my notes]], [[post/notes#Rules|Notes from the rhizome]] and [[post/notes|Notes from the rhizome]].",
    );
    expect(result.changes).toEqual([
      { from: "[[notes]]", to: "[[post/notes|Notes from the rhizome]]" },
      { from: "[[notes|my notes]]", to: "[[post/notes|my notes]]" },
      {
        from: "[[notes#Rules]]",
        to: "[[post/notes#Rules|Notes from the rhizome]]",
      },
      { from: "[[post/notes]]", to: "[[post/notes|Notes from the rhizome]]" },
    ]);
    expect(result.unresolved).toEqual([]);
  });

  it("leaves a link to another brain's entry as written, even where this brain has the same id", () => {
    const result = convertWikiLinks("See [[@yeehaa.io/post/notes]].", find);
    expect(result.content).toBe("See [[@yeehaa.io/post/notes]].");
    expect(result.changes).toEqual([]);
    expect(result.unresolved).toEqual([]);
  });

  it("leaves full links, and reports what it cannot place", () => {
    const body =
      "[[post/notes|the notes]] [[trust]] [[gone]] [[post/gone|words]] `[[notes]]`";
    const result = convertWikiLinks(body, find);
    expect(result.content).toBe(body);
    expect(result.changes).toEqual([]);
    expect(result.unresolved).toEqual([
      {
        link: "[[trust]]",
        reason: "names entries of several types: series, topic",
      },
      { link: "[[gone]]", reason: "names no entry" },
      { link: "[[post/gone|words]]", reason: "names no entry" },
    ]);
  });
});
