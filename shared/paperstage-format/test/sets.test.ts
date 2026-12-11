import { describe, expect, it } from "bun:test";
import {
  PAPERSTAGE_SHELVES,
  paperstageSetMetadataSchema,
  paperstageShelfSchema,
  servedPieceUrl,
  setPieces,
} from "../src";

describe("a set of pieces", () => {
  it("lists the images its body names, in order, with their alt text", () => {
    const pieces = setPieces(
      [
        "# Night landscape",
        "",
        "![A far range of mountains](entity://image/land-mountains)",
        "![The moon](entity://image/land-moon)",
        "Some prose, and a link to [elsewhere](https://example.com).",
        "![Not ours](https://tracker.example/pixel.png)",
      ].join("\n"),
    );
    expect(pieces.map((piece) => piece.id)).toEqual([
      "land-mountains",
      "land-moon",
    ]);
    expect(pieces[1]?.alt).toBe("The moon");
  });

  it("places a piece as its title says, and at a middle size rising when it says nothing", () => {
    const [placed, plain] = setPieces(
      [
        '![Mountains](entity://image/m "place=bottom size=full depth=back keep")',
        "![Moon](entity://image/moon)",
      ].join("\n"),
    );
    expect(placed?.actor).toBe(
      '<!-- .actor: src="m" alt="Mountains" place="bottom" size="full" depth="back" keep -->',
    );
    expect(plain?.actor).toBe(
      '<!-- .actor: src="moon" alt="Moon" size="m" enter="rise" -->',
    );
  });

  it("keeps an alt or a title from breaking out of the actor comment", () => {
    const [piece] = setPieces(
      '![A "quoted" --> end](entity://image/x "place=bottom onload=x() size=\\"l\\"")',
    );
    expect(piece?.actor).toBe(
      '<!-- .actor: src="x" alt="A quoted  end" place="bottom" -->',
    );
  });

  it("puts a piece on the shelf its title names, and keeps the shelf out of its actor", () => {
    const [tree, comet, moon] = setPieces(
      [
        '![A tree](entity://image/tree "place=bottom-left size=m shelf=nature")',
        '![A comet](entity://image/comet "shelf=space size=s")',
        "![Moon](entity://image/moon)",
      ].join("\n"),
    );
    expect(tree?.shelf).toBe("nature");
    expect(tree?.actor).toBe(
      '<!-- .actor: src="tree" alt="A tree" place="bottom-left" size="m" -->',
    );
    // A shelf that is not one of the shelves is no shelf: the piece stays off them.
    expect(comet && Object.hasOwn(comet, "shelf")).toBe(false);
    expect(comet?.actor).toBe(
      '<!-- .actor: src="comet" alt="A comet" size="s" -->',
    );
    expect(moon && Object.hasOwn(moon, "shelf")).toBe(false);
  });

  it("has six shelves, named for what they hold", () => {
    expect([...PAPERSTAGE_SHELVES]).toEqual([
      "people",
      "nature",
      "city",
      "work",
      "objects",
      "sky",
    ]);
    expect(paperstageShelfSchema.safeParse("sky").success).toBe(true);
    expect(paperstageShelfSchema.safeParse("space").success).toBe(false);
  });

  it("names each piece once", () => {
    const pieces = setPieces(
      "![One](entity://image/a)\n![Again](entity://image/a)",
    );
    expect(pieces).toHaveLength(1);
  });

  it("is a draft for every stage unless it says otherwise", () => {
    expect(paperstageSetMetadataSchema.parse({ title: "Night" })).toEqual({
      title: "Night",
      status: "draft",
      stages: [],
    });
    expect(
      paperstageSetMetadataSchema.safeParse({
        title: "Night",
        stages: ["Not A Stage"],
      }).success,
    ).toBe(false);
  });
});

describe("a served piece's address", () => {
  it("is the file the site build writes for it, by its format", () => {
    expect(servedPieceUrl("moon", { format: "webp" })).toBe(
      "/images/moon.webp",
    );
    expect(servedPieceUrl("moon", {})).toBe("/images/moon.png");
    expect(servedPieceUrl("moon", { format: "../x" })).toBe("/images/moon.png");
  });
});
