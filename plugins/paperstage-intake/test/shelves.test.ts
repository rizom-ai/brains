import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { CUTOUT_SHELVES, SHELF_LOGIC, SHELF_NAMES } from "../src/shelves";
import { PASTE_FORM } from "../src";

interface Piece {
  id: string;
  alt: string;
  shelf: string;
  stages?: string[];
}

interface Logic {
  findPieces(pieces: Piece[], query: string): Piece[];
  suggestPieces(
    pieces: Piece[],
    words: string,
    count: number,
    look: string,
  ): Piece[];
  screenWords(text: string, screen: number): string;
}

// The logic as the page runs it: the same text, evaluated.
const logic: Logic = new Function(
  `${OUTLINE_LOGIC}\n${SHELF_LOGIC}; return { findPieces, suggestPieces, screenWords };`,
)();

const PIECES: Piece[] = [
  { id: "tree", alt: "A broad tree in full leaf", shelf: "nature" },
  { id: "wood", alt: "A tree line of many kinds of tree", shelf: "nature" },
  { id: "trees", alt: "Street trees along the pavement", shelf: "city" },
  { id: "person", alt: "A person in profile, about to speak", shelf: "people" },
  { id: "phone", alt: "A smartphone, listening", shelf: "objects" },
  { id: "seed", alt: "A seed, sprouting", shelf: "nature", stages: ["riso"] },
  { id: "moon", alt: "The moon", shelf: "sky", stages: ["paper"] },
  { id: "kite", alt: "A kite flying high", shelf: "sky" },
];
const ids = (list: Piece[]): string[] => list.map((piece) => piece.id);

describe("finding a picture", () => {
  it("finds every piece whose words say it, across the shelves", () => {
    expect(ids(logic.findPieces(PIECES, "tree"))).toEqual([
      "tree",
      "wood",
      "trees",
    ]);
    expect(ids(logic.findPieces(PIECES, "Trees"))).toEqual([
      "tree",
      "wood",
      "trees",
    ]);
  });

  it("finds a word inside another, and every word asked for", () => {
    expect(ids(logic.findPieces(PIECES, "phone"))).toEqual(["phone"]);
    expect(ids(logic.findPieces(PIECES, "street tree"))).toEqual(["trees"]);
  });

  it("finds a shelf's pieces by its name", () => {
    expect(ids(logic.findPieces(PIECES, "sky"))).toEqual(["moon", "kite"]);
  });

  it("finds nothing for nothing, or for words no piece has", () => {
    expect(logic.findPieces(PIECES, "  ")).toEqual([]);
    expect(logic.findPieces(PIECES, "lighthouse")).toEqual([]);
  });
});

describe("pictures for this screen", () => {
  it("picks pieces the screen's own words name, most named first", () => {
    const words =
      "Notes that grow. Every note is a seed, and seeds grow into trees.";
    const list = logic.suggestPieces(PIECES, words, 4, "paper");
    expect(ids(list).slice(0, 4)).toEqual(["seed", "tree", "wood", "trees"]);
  });

  it("fills the rest with pieces that suit the stage", () => {
    const list = logic.suggestPieces(PIECES, "A person speaks", 3, "paper");
    expect(ids(list)).toEqual(["person", "tree", "wood"]);
    const onRiso = logic.suggestPieces(PIECES, "Nothing here", 2, "riso");
    expect(ids(onRiso)).toEqual(["tree", "wood"]);
    const moonFirst = logic.suggestPieces(
      PIECES.filter((piece) => piece.stages !== undefined).reverse(),
      "",
      1,
      "paper",
    );
    expect(ids(moonFirst)).toEqual(["moon"]);
  });

  it("reads a screen's words without its directions", () => {
    const text = [
      "---",
      "stage: paper",
      "---",
      "",
      "# A talk",
      "",
      "## Notes that grow",
      "",
      '<!-- .actor: src="moon" alt="The moon" -->',
      "",
      "Every note is a **seed**.",
      "",
      "## The next one",
      "",
      "Kites.",
    ].join("\n");
    const words = logic.screenWords(text, 1);
    expect(words).toContain("Notes that grow");
    expect(words).toContain("Every note is a seed.");
    expect(words).not.toContain("moon");
    expect(words).not.toContain("Kites");
  });
});

describe("the add sheet", () => {
  const html = renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
  });

  it("asks what to find first, then this screen's pictures, the shelves and Draw it", () => {
    const find = html.indexOf("data-find");
    const suggest = html.indexOf("data-suggest");
    const shelves = html.indexOf("data-shelves");
    const draw = html.indexOf("data-draw-open");
    expect(find).toBeGreaterThan(0);
    expect(find).toBeLessThan(suggest);
    expect(suggest).toBeLessThan(shelves);
    expect(shelves).toBeLessThan(draw);
    expect(html).toContain("Find a picture: tree, person, phone…");
    expect(html).toContain("For this screen");
    for (const name of ["People", "Nature", "City", "Work", "Objects", "Sky"])
      expect(html).toContain(`>${name}</button>`);
    expect(html).not.toContain("data-set-pick");
    expect(html).not.toContain("Your own picture");
  });

  it("names the shelves in order", () => {
    expect(Object.values(SHELF_NAMES)).toEqual([
      "People",
      "Nature",
      "City",
      "Work",
      "Objects",
      "Sky",
    ]);
  });

  it("shelves the drawn landscape that comes with the format", () => {
    expect(CUTOUT_SHELVES["landscape-moon"]).toBe("sky");
    expect(CUTOUT_SHELVES["landscape-pines"]).toBe("nature");
  });

  it("runs as a script", () => {
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
    expect(EDITOR_SCRIPT).toContain("findPieces");
    expect(EDITOR_SCRIPT).toContain("suggestPieces");
  });
});
