import { describe, expect, it } from "bun:test";
import {
  drawnPieceLine,
  paperstageSetMetadataSchema,
  servedPieceUrl,
  setPieces,
  withPieceLine,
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

describe("a drawn piece on a set", () => {
  const id = "drawn-a1b2c3d4e5f6a1b2c3d4";

  it("is named by its piece entity and listed with the images", () => {
    const pieces = setPieces(
      [
        "![The moon](entity://image/land-moon)",
        `![A lighthouse](entity://paperstage-piece/${id})`,
        "![Not drawn](entity://paperstage-piece/lighthouse)",
      ].join("\n"),
    );
    expect(pieces.map((piece) => [piece.entityType, piece.id])).toEqual([
      ["image", "land-moon"],
      ["paperstage-piece", id],
    ]);
  });

  it("gets a line of its own: a piece rises at a middle size, a strip lies at its depth", () => {
    expect(
      drawnPieceLine({ id, prompt: "A lighthouse [tall]\non a rock" }),
    ).toBe(`![A lighthouse tall on a rock](entity://paperstage-piece/${id})`);
    const strip = drawnPieceLine({
      id,
      prompt: "Rolling hills",
      kind: "strip",
      depth: "back",
    });
    expect(setPieces(strip)[0]?.actor).toBe(
      `<!-- .actor: src="${id}" alt="Rolling hills" place="bottom" size="full" depth="back" enter="rise" keep -->`,
    );
  });

  it("joins a set at the end of its body, once", () => {
    const body = "# People\n\n![A cook](entity://image/cook)\n";
    const line = drawnPieceLine({ id, prompt: "A lighthouse" });
    const added = withPieceLine(body, line);
    expect(added).toBe(`# People\n\n![A cook](entity://image/cook)\n${line}\n`);
    expect(withPieceLine(added, line)).toBe(added);
    expect(withPieceLine("", line)).toBe(`${line}\n`);
  });
});
