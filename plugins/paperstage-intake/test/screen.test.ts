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

  it("reads the opening as a screen named by its title", () => {
    const text =
      '---\nstage: paper\n---\n\n# My talk\n\n<!-- .screen: role="context" view="up" -->\n\nWhat it is.\n\n## One\n\n<!-- .screen: clear -->\n';
    expect(logic.screenSettings(text, at("What it is", text))).toEqual({
      screen: 0,
      label: "My talk",
      attrs: { role: "context", view: "up" },
      details: 0,
    });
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

  it("writes the opening's settings under its title", () => {
    const done = logic.setScreenAttrs(OUTLINE, at("Title"), {
      role: "context",
    });
    expect(done?.text).toStartWith(
      '# Title\n\n<!-- .screen: role="context" -->\n\n## One',
    );
    const again = logic.setScreenAttrs(done?.text ?? "", 0, { view: "up" });
    expect(again?.text).toStartWith(
      '# Title\n\n<!-- .screen: role="context" view="up" -->\n\n## One',
    );
    expect(again?.text.match(/\.screen:/g)?.length).toBe(2);
  });

  it("writes them at the opening's top when it has no title, after the front matter", () => {
    const text = "---\nstage: paper\n---\n\nA line to open on.\n\n## One\n";
    const done = logic.setScreenAttrs(text, at("open on", text), {
      view: "down",
    });
    expect(done?.text).toBe(
      '---\nstage: paper\n---\n\n<!-- .screen: view="down" -->\n\nA line to open on.\n\n## One\n',
    );
    expect(done?.text.slice(done.caret)).toStartWith("open on");
  });

  it("keeps the caret off a picture's line as settings come and go", () => {
    const text = '# T\n\n## One\n\n<!-- .actor: src="tree" -->\n\nWords.\n';
    const home = text.indexOf("## One") + "## One".length;
    const on = logic.setScreenAttrs(text, home, { role: "context" });
    expect(on?.caret).toBe(home);
    const end = (on?.text ?? "").indexOf("-->") + 3;
    const off = logic.setScreenAttrs(on?.text ?? "", end, { role: null });
    expect(off?.text).toBe(text);
    expect(text.slice(off?.caret ?? 0)).not.toStartWith("<!--");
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

  it("says nothing beside its settings: the stage shows what each does", () => {
    const panel = screenPanel();
    expect(panel).not.toContain("data-screen-say");
    expect(panel).not.toContain("data-screen-look-note");
    expect(panel).not.toContain("<small>");
    expect(EDITOR_SCRIPT).not.toContain("add one first");
    expect(EDITOR_SCRIPT).not.toContain("No screen after this one yet");
  });

  it("shows each setting on the stage as it is tapped", () => {
    for (const piece of ["screenSet.push(", "playStep(", "setView(was, false)"])
      expect(EDITOR_SCRIPT).toContain(piece);
  });

  it("gives the opening only what it can do", () => {
    expect(EDITOR_SCRIPT).toContain(
      'button.hidden = opening && (kind === "counter"',
    );
  });

  it("plays a change once, so nothing cuts what the stage shows short", () => {
    expect(EDITOR_SCRIPT).toMatch(
      /edited = true;\s+\/\/[^\n]*\n\s+clearTimeout\(timer\);\s+play\(\);/,
    );
  });

  it("is run by the editor's script", () => {
    expect(EDITOR_SCRIPT).toContain("setScreenAttrs(text.value");
    expect(EDITOR_SCRIPT).not.toContain('data-effect="move"');
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
