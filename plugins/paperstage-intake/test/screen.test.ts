import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { screenPanel } from "../src/screen";

interface Settings {
  screen: number;
  label: string;
  attrs: Record<string, string | true>;
  details: number;
}
interface Logic {
  screenSettings(text: string, at: number): Settings;
  setScreenAttrs(
    text: string,
    at: number,
    changes: Record<string, string | true | null>,
  ): { text: string; caret: number } | null;
  detailSpot(text: string, at: number): number;
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(
    `${OUTLINE_LOGIC}; return { screenSettings, setScreenAttrs, detailSpot };`,
  )();
}
const logic = loadLogic();

const OUTLINE = [
  "# Title",
  "",
  "## One",
  "",
  '<!-- .actor: src="tree" -->',
  "",
  '<!-- .screen: role="context" view="down" -->',
  "",
  "Words one.",
  "",
  "### More",
  "",
  "Detail.",
  "",
  "## Two",
  "",
  "Words two.",
  "",
].join("\n");

const at = (word: string, text = OUTLINE): number => text.indexOf(word);

describe("the caret's screen, as its settings say", () => {
  it("finds a screen's settings anywhere before its first detail", () => {
    expect(logic.screenSettings(OUTLINE, at("Words one."))).toEqual({
      screen: 1,
      label: "One",
      attrs: { role: "context", view: "down" },
      details: 1,
    });
  });

  it("reads a detail's screen as the screen it is behind", () => {
    expect(logic.screenSettings(OUTLINE, at("Detail.")).label).toBe("One");
  });

  it("knows a screen without settings, and the title", () => {
    expect(logic.screenSettings(OUTLINE, at("Words two."))).toEqual({
      screen: 2,
      label: "Two",
      attrs: {},
      details: 0,
    });
    expect(logic.screenSettings(OUTLINE, at("Title")).screen).toBe(0);
  });

  it("names a screen begun by --- after its first words", () => {
    const text =
      "# T\n\n## One\n\nWords.\n\n---\n\n<!-- .screen: clear -->\n\n**Its** first words.\n";
    expect(logic.screenSettings(text, at("first words", text))).toEqual({
      screen: 2,
      label: "Its first words.",
      attrs: { clear: true },
      details: 0,
    });
  });
});

describe("setting the caret's screen", () => {
  it("changes the settings where they are, never adding a second", () => {
    const done = logic.setScreenAttrs(OUTLINE, at("Words one."), {
      role: "counter",
    });
    expect(done?.text).toContain(
      '<!-- .actor: src="tree" -->\n\n<!-- .screen: role="counter" view="down" -->',
    );
    expect(done?.text.match(/\.screen:/g)?.length).toBe(1);
  });

  it("drops the settings when nothing is left in them", () => {
    const done = logic.setScreenAttrs(OUTLINE, at("Words one."), {
      role: null,
      view: null,
    });
    expect(done?.text).toContain('<!-- .actor: src="tree" -->\n\nWords one.');
  });

  it("writes new settings under the heading, keeping the caret on its words", () => {
    const done = logic.setScreenAttrs(OUTLINE, at("Words two."), {
      clear: true,
    });
    expect(done?.text).toContain(
      "## Two\n\n<!-- .screen: clear -->\n\nWords two.",
    );
    expect(done?.text.slice(done.caret)).toStartWith("Words two.");
  });

  it("leaves the title alone", () => {
    expect(logic.setScreenAttrs(OUTLINE, at("Title"), { clear: true })).toBe(
      null,
    );
  });

  it("puts a new detail after the screen's last one", () => {
    expect(OUTLINE.slice(logic.detailSpot(OUTLINE, at("Words one.")))).toBe(
      "\n\n## Two\n\nWords two.\n",
    );
    expect(logic.detailSpot(OUTLINE, at("Words two."))).toBe(
      OUTLINE.length - 1,
    );
  });
});

describe("the Screen panel", () => {
  it("names what a screen does in plain words, with no moves that play as open", () => {
    const panel = screenPanel();
    for (const words of [
      "Plain",
      "Sets the scene",
      "Two sides",
      "Detail behind it",
      "Start clean",
      "Look down",
      "Look level",
      "Look up",
    ])
      expect(panel).toContain(words);
    expect(panel).not.toContain("Arrives by");
    expect(panel).not.toContain("Keep in view");
    expect(panel).toContain("data-screen-name");
  });

  it("is run by the editor's script", () => {
    expect(EDITOR_SCRIPT).toContain("setScreenAttrs(text.value");
    expect(EDITOR_SCRIPT).not.toContain('data-effect="move"');
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
