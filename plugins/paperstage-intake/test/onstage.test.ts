import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { onStageStrip } from "../src/onstage";

interface Standing {
  src: string;
  alt: string;
  start: number;
  end: number;
  from: number | null;
}
interface Logic {
  standing(text: string, at: number): Standing[];
  takeOff(
    text: string,
    at: number,
    item: Standing,
  ): { text: string; caret: number };
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(`${OUTLINE_LOGIC}; return { standing, takeOff };`)();
}
const logic = loadLogic();

const OUTLINE = [
  "# Title",
  "",
  "## One",
  "",
  '<!-- .screen: role="context" -->',
  "",
  '<!-- .actor: src="tree" alt="A tree" -->',
  "",
  "Words.",
  "",
  "### More",
  "",
  '<!-- .actor: src="moon" -->',
  "",
  "## Two",
  "",
  '<!-- .actor: src="bird" alt="A bird" keep -->',
  "",
  '<!-- .actor: src="rock" -->',
  "",
  "Text two.",
  "",
  "## Three",
  "",
  '<!-- .actor: src="cloud" leave="2" keep -->',
  "",
  "Text three.",
  "",
  "## Four",
  "",
  "<!-- .screen: clear -->",
  "",
  '<!-- .actor: src="sun" -->',
  "",
  "Text four.",
  "",
].join("\n");

const at = (word: string, text = OUTLINE): number => text.indexOf(word);
const names = (list: Standing[]): string[] =>
  list.map((item) => item.src + (item.from === null ? "" : `<${item.from}`));

describe("what stands on the caret's screen", () => {
  it("lists a screen's own pictures, not its detail's", () => {
    expect(names(logic.standing(OUTLINE, at("Words.")))).toEqual(["tree"]);
  });

  it("lists a detail's own pictures when the caret is in it", () => {
    expect(
      names(logic.standing(OUTLINE, at('<!-- .actor: src="moon"'))),
    ).toEqual(["moon"]);
  });

  it("carries kept pictures and a setting screen's pictures on", () => {
    expect(names(logic.standing(OUTLINE, at("Text two.")))).toEqual([
      "tree<1",
      "bird",
      "rock",
    ]);
    // A kept picture that leaves on a press goes with its own screen.
    expect(names(logic.standing(OUTLINE, at("Text three.")))).toEqual([
      "tree<1",
      "bird<2",
      "cloud",
    ]);
  });

  it("starts clean where a screen says so", () => {
    expect(names(logic.standing(OUTLINE, at("Text four.")))).toEqual(["sun"]);
  });

  it("gives each picture its own line", () => {
    const [tree] = logic.standing(OUTLINE, at("Text two."));
    expect(OUTLINE.slice(tree?.start, tree?.end)).toBe(
      '<!-- .actor: src="tree" alt="A tree" -->',
    );
  });
});

describe("taking a picture off from the strip", () => {
  it("takes a screen's own picture out of the outline", () => {
    const rock = logic
      .standing(OUTLINE, at("Text two."))
      .find((item) => item.src === "rock");
    if (!rock) throw new Error("no rock");
    const done = logic.takeOff(OUTLINE, at("Text two."), rock);
    expect(done.text).not.toContain('src="rock"');
    expect(done.text).toContain(
      '<!-- .actor: src="bird" alt="A bird" keep -->\n\nText two.',
    );
  });

  it("names a kept picture and removes it on this screen", () => {
    const bird = logic
      .standing(OUTLINE, at("Text three."))
      .find((item) => item.src === "bird");
    if (!bird) throw new Error("no bird");
    const done = logic.takeOff(OUTLINE, at("Text three."), bird);
    expect(done.text).toContain(
      '<!-- .actor: src="bird" alt="A bird" keep id="bird" -->',
    );
    expect(done.text).toContain("## Three\n\n<!-- .remove: bird -->\n\n");
    expect(
      names(logic.standing(done.text, at("Text three.", done.text))),
    ).toEqual(["tree<1", "cloud"]);
    // The screen before still has it.
    expect(
      names(logic.standing(done.text, at("Text two.", done.text))),
    ).toEqual(["tree<1", "bird", "rock"]);
  });

  it("keeps a name already given, and puts the removal after the settings", () => {
    const text = OUTLINE.replace(
      '<!-- .actor: src="tree" alt="A tree" -->',
      '<!-- .actor: src="tree" alt="A tree" id="oak" -->',
    ).replace("## Three\n", '## Three\n\n<!-- .screen: view="up" -->\n');
    const tree = logic
      .standing(text, at("Text three.", text))
      .find((item) => item.src === "tree");
    if (!tree) throw new Error("no tree");
    const done = logic.takeOff(text, at("Text three.", text), tree);
    expect(done.text).toContain('id="oak" -->');
    expect(done.text).toContain(
      '<!-- .screen: view="up" -->\n\n<!-- .remove: oak -->\n\n',
    );
  });

  it("names a kept picture apart from another of the same piece", () => {
    const text = OUTLINE.replace(
      '<!-- .actor: src="rock" -->',
      '<!-- .actor: src="rock" id="bird" -->',
    );
    const bird = logic
      .standing(text, at("Text three.", text))
      .find((item) => item.src === "bird");
    if (!bird) throw new Error("no bird");
    expect(logic.takeOff(text, at("Text three.", text), bird).text).toContain(
      "<!-- .remove: bird-2 -->",
    );
  });
});

describe("the strip on the page", () => {
  it("sits under the stage, empty until the script fills it", () => {
    expect(onStageStrip()).toContain("data-onstage");
    expect(onStageStrip()).toContain("On this screen");
    expect(onStageStrip()).toContain("hidden");
  });

  it("is run by the editor's script", () => {
    expect(EDITOR_SCRIPT).toContain("data-onstage");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
