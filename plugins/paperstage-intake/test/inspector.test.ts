import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { OUTLINE_LOGIC, inspectorPanel } from "../src/inspector";

interface Found {
  start: number;
  end: number;
  source: string;
}
interface Logic {
  actorAt(text: string, at: number): Found | null;
  readActor(source: string): Record<string, string | true>;
  writeActor(
    source: string,
    changes: Record<string, string | true | null>,
  ): string;
  screenAt(
    text: string,
    at: number,
  ): { screen: number; face: number; detail: number };
  actorInScreen(
    text: string,
    screen: number,
    src: string,
    nth: number,
  ): Found | null;
  removal(
    text: string,
    start: number,
    end: number,
  ): { start: number; end: number };
  pictureSpot(text: string, at: number): number;
  diff(
    before: string,
    after: string,
  ): { start: number; end: number; text: string };
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(
    `${OUTLINE_LOGIC}; return { actorAt, readActor, writeActor, screenAt, actorInScreen, removal, pictureSpot, diff };`,
  )();
}
const logic = loadLogic();

const OUTLINE = [
  "---",
  "stage: paper",
  "---",
  "",
  "# Title",
  "",
  "## One",
  "",
  '<!-- .screen: role="context" -->',
  "",
  '<!-- .actor: src="tree" alt="A tree" place="bottom-left" size="m" -->',
  "",
  "Words.",
  "",
  "### More",
  "",
  "Detail.",
  "",
  "## Two",
  "",
  "<!-- .actor: src='bird' top-right keep -->",
  "",
  "Front.",
  "",
  "<!-- .back -->",
  "",
  '<!-- .actor: src="tree" alt="A tree" -->',
  "",
  "Back.",
].join("\n");

describe("the picture inspector's outline logic", () => {
  it("finds the picture line the caret is on, and none elsewhere", () => {
    const at = OUTLINE.indexOf('src="tree"');
    const found = logic.actorAt(OUTLINE, at);
    expect(found?.source).toBe(
      '<!-- .actor: src="tree" alt="A tree" place="bottom-left" size="m" -->',
    );
    expect(logic.actorAt(OUTLINE, OUTLINE.indexOf("Words."))).toBeNull();
  });

  it("reads quoted values, single quotes, a bare place and a switch", () => {
    expect(
      logic.readActor("<!-- .actor: src='bird' top-right keep -->"),
    ).toEqual({ src: "bird", place: "top-right", keep: true });
  });

  it("rewrites one setting in place, adds one, and takes one out", () => {
    const line =
      '<!-- .actor: src="tree" alt="A tree" place="bottom-left" size="m" -->';
    expect(logic.writeActor(line, { place: "right" })).toBe(
      '<!-- .actor: src="tree" alt="A tree" place="right" size="m" -->',
    );
    expect(logic.writeActor(line, { beat: "1", keep: true })).toBe(
      '<!-- .actor: src="tree" alt="A tree" place="bottom-left" size="m" beat="1" keep -->',
    );
    expect(logic.writeActor(line, { size: null })).toBe(
      '<!-- .actor: src="tree" alt="A tree" place="bottom-left" -->',
    );
    // A bare place becomes a named one when it changes.
    expect(
      logic.writeActor("<!-- .actor: src='bird' top-right keep -->", {
        place: "left",
        keep: null,
      }),
    ).toBe('<!-- .actor: src="bird" place="left" -->');
  });

  it("knows the screen, the side and the detail the caret is in", () => {
    expect(logic.screenAt(OUTLINE, OUTLINE.indexOf("# Title"))).toEqual({
      screen: 0,
      face: 0,
      detail: -1,
    });
    expect(logic.screenAt(OUTLINE, OUTLINE.indexOf("Words."))).toEqual({
      screen: 1,
      face: 0,
      detail: -1,
    });
    expect(logic.screenAt(OUTLINE, OUTLINE.indexOf("Detail."))).toEqual({
      screen: 1,
      face: 0,
      detail: 0,
    });
    expect(logic.screenAt(OUTLINE, OUTLINE.indexOf("Back."))).toEqual({
      screen: 2,
      face: 1,
      detail: -1,
    });
  });

  it("counts screens as the stage does: a --- break starts one, code does not", () => {
    const text = [
      "---",
      "title: T",
      "---",
      "",
      "# T",
      "",
      "## One",
      "",
      "Words one.",
      "",
      "---",
      "",
      "Words two.",
      "",
      "```",
      "## Not a screen",
      "```",
      "",
      "Still two.",
      "",
      "## Three",
      "",
      "Words three.",
    ].join("\n");
    const screen = (words: string): number =>
      logic.screenAt(text, text.indexOf(words)).screen;
    expect(screen("Words one.")).toBe(1);
    expect(screen("Words two.")).toBe(2);
    expect(screen("Still two.")).toBe(2);
    expect(screen("Words three.")).toBe(3);
    // A --- right under words underlines them: it starts no screen.
    const rule = "## One\n\nWords.\n---\n\nMore.";
    expect(logic.screenAt(rule, rule.indexOf("More.")).screen).toBe(1);
  });

  it("finds a picture's line from the screen it plays in", () => {
    expect(logic.actorInScreen(OUTLINE, 2, "tree", 0)?.source).toBe(
      '<!-- .actor: src="tree" alt="A tree" -->',
    );
    expect(logic.actorInScreen(OUTLINE, 1, "tree", 0)?.start).toBe(
      OUTLINE.indexOf('<!-- .actor: src="tree" alt="A tree" place'),
    );
    expect(logic.actorInScreen(OUTLINE, 1, "bird", 0)).toBeNull();
  });

  it("takes a picture off with the blank line it leaves", () => {
    const start = OUTLINE.indexOf('<!-- .actor: src="tree" alt="A tree" place');
    const end = OUTLINE.indexOf("-->", start) + 3;
    const cut = logic.removal(OUTLINE, start, end);
    const after = OUTLINE.slice(0, cut.start) + OUTLINE.slice(cut.end);
    expect(after).toContain('<!-- .screen: role="context" -->\n\nWords.');
  });

  it("puts a new picture after the screen's own settings, not between them and the heading", () => {
    const at = OUTLINE.indexOf("## One") + 3;
    expect(logic.pictureSpot(OUTLINE, at)).toBe(
      OUTLINE.indexOf('<!-- .screen: role="context" -->') +
        '<!-- .screen: role="context" -->'.length,
    );
    const words = OUTLINE.indexOf("Words.") + 2;
    expect(logic.pictureSpot(OUTLINE, words)).toBe(
      OUTLINE.indexOf("Words.") + "Words.".length,
    );
  });

  it("never puts a picture in the front matter: it goes on the title", () => {
    for (const at of [0, OUTLINE.indexOf("stage: paper")])
      expect(logic.pictureSpot(OUTLINE, at)).toBe(
        OUTLINE.indexOf("# Title") + "# Title".length,
      );
  });

  it("changes only what differs, so the browser can undo it", () => {
    expect(logic.diff("abcXYZdef", "abc12def")).toEqual({
      start: 3,
      end: 6,
      text: "12",
    });
    expect(logic.diff("same", "same")).toEqual({ start: 4, end: 4, text: "" });
  });
});

describe("the picture inspector", () => {
  it("asks up front when a picture leaves, and keeps how far back and how it comes in behind More", () => {
    const panel = inspectorPanel();
    expect(panel).toContain("data-inspector");
    expect(panel).toContain("hidden");
    for (const word of [
      "It leaves",
      "With this screen",
      "On a press",
      "Stays on",
      "More",
      "Swap picture",
      "Take it off",
      "How far back",
      "It comes in",
      "Fades",
      "Grows",
      "Slides",
      "On press",
    ])
      expect(panel).toContain(word);
    expect(panel.indexOf("It leaves")).toBeLessThan(
      panel.indexOf("data-insp-more-view"),
    );
    expect(panel.indexOf("How far back")).toBeGreaterThan(
      panel.indexOf("data-insp-more-view"),
    );
    expect(panel.match(/data-insp-depth="/g)?.length).toBe(4);
    expect(panel.match(/data-insp-enter="/g)?.length).toBe(3);
  });

  it("leaves where and how big to the stage, and says nothing it does not need to", () => {
    const panel = inspectorPanel();
    expect(panel).not.toContain("data-insp-place");
    expect(panel).not.toContain("data-insp-size");
    expect(panel).not.toContain("ps-insp__hint");
    expect(panel).not.toContain("Press 0 comes with the screen");
  });

  it("is part of the editor: the preview follows the caret and a picture can be picked on stage", () => {
    expect(EDITOR_SCRIPT).toContain(OUTLINE_LOGIC.slice(0, 80));
    expect(EDITOR_SCRIPT).toContain("data-inspector");
    expect(EDITOR_SCRIPT).toContain("selectionchange");
    expect(EDITOR_SCRIPT).toContain('execCommand("insertText"');
    // The script the page runs is one whole, valid program.
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
