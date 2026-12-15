import { describe, expect, it } from "bun:test";
import { parsePaperstage } from "@brains/paperstage-format";
import { OUTLINE_LOGIC } from "../src/inspector";
import { MODES_LOGIC } from "../src/modes";
import { PLACING_LOGIC } from "../src/placing";
import { SCENE_EDITS } from "../src/scene-edits";
import { STARTS } from "../src/starters";

interface Step {
  s: number;
  face: number;
  beat: number;
}
interface SceneEdits {
  caption(
    source: string,
    screen: number,
    face: number,
    detail: number,
    words: string,
  ): string | null;
  add(
    source: string,
    step: Step,
    kind: string,
    words: string,
    nextBeat: number,
  ): { text: string; caret: number };
  connect(
    source: string,
    step: Step,
    a: string,
    b: string,
    keep: boolean,
  ): { text: string; caret: number } | null;
  through(source: string, start: string, last: number): string;
}
const logic: SceneEdits = new Function(`
${OUTLINE_LOGIC}\n${MODES_LOGIC}\n${PLACING_LOGIC}\n${SCENE_EDITS}
return {
 caption(source,screen,face,detail,words){
 const span=captionSpan(source,{screen,face,detail},words);
 return span && source.slice(span.start,span.end);
 },
 add: extraWords,
 connect(source,step,a,b,keep){return connectPictures(source,step,actorAt(source,source.indexOf(a)),actorAt(source,source.indexOf(b)),keep)},
 through(source,start,last){return throughScreen(source,actorAt(source,source.indexOf(start)),last)}
};`)();
const front = { s: 1, face: 0, beat: 0 };
const scene = `# Story

## A point

A **first** point.

### The evidence

The longer answer.

## Another

Stay here.\n`;
const actor = '<!-- .actor: src="star" alt="A star" at="20% 40%" keep -->';

describe("Directing a talk", () => {
  it("opens each illustrated structure as ordinary, playable Markdown", () => {
    expect(STARTS).toHaveLength(5);
    for (const { outline } of STARTS) {
      const model = parsePaperstage(
        outline.replace(/^---\n[\s\S]*?\n---\n/, ""),
      );
      expect(model.screens.length).toBeGreaterThanOrEqual(3);
      expect(model.warnings).toEqual([]);
    }
  });
  it("edits a whole Markdown line without its heading, list or fence", () => {
    const source = scene.replace(
      "A **first** point.",
      "```md\nA first point.\n```\n\n- A **first** point.",
    );
    expect(logic.caption(source, 1, 0, -1, "A first point.")).toBe(
      "A **first** point.",
    );
    expect(logic.caption(source, 1, 0, -1, "A point")).toBe("A point");
    expect(logic.caption(scene, 1, 0, -1, "The longer answer.")).toBeNull();
    expect(logic.caption(scene, 1, 0, 0, "The longer answer.")).toBe(
      "The longer answer.",
    );
    expect(
      logic.caption(
        scene.replace("## A point", "## A point\n\nA first point."),
        1,
        0,
        -1,
        "A first point.",
      ),
    ).toBeNull();
  });
  it("turns a screen before its existing details and adds a reveal on its back", () => {
    const turned = logic.add(scene, front, "counter", "What if not?", 1);
    expect(turned.text).toContain('<!-- .screen: role="counter" -->');
    expect(turned.text).toContain(
      "<!-- .back -->\n\nWhat if not?\n\n### The evidence",
    );
    const more = logic.add(
      turned.text,
      { ...front, face: 1 },
      "reveal",
      "Surprise",
      1,
    );
    expect(more.text).toContain(
      'What if not?\n\n<!-- .place: bottom beat="1" -->\n\nSurprise',
    );
    expect(logic.caption(more.text, 1, 1, -1, "Surprise")).toBe("Surprise");
    expect(logic.caption(more.text, 1, 0, -1, "Surprise")).toBeNull();
    expect(parsePaperstage(more.text).warnings).toEqual([]);
  });
  it("inserts new screens and details after existing details without overwriting the next screen", () => {
    for (const kind of ["idea", "detail"]) {
      const next = logic.add(scene, front, kind, "Afterwards", 1);
      expect(next.text).toContain(
        "The longer answer.\n\n" +
          (kind === "idea" ? "##" : "###") +
          " Afterwards\n\n## Another",
      );
      expect(next.text.slice(next.caret)).toBe(
        "\n\n## Another\n\nStay here.\n",
      );
    }
  });
  it("connects two unnamed layers in either order, avoiding names already in use", () => {
    const source = `# Title\n${actor}\n\n## A point\n<!-- .actor: id="picture" src="moon" -->\n<!-- .actor: src="sun" beat="1" -->\n\n### Detail\n\nBehind.`;
    const step = { ...front, beat: 1 };
    const done = logic.connect(source, step, 'src="sun"', 'src="star"', false);
    expect(done?.text).toContain('src="sun" beat="1" id="picture-2"');
    expect(done?.text).toContain('at="20% 40%" keep id="picture-3"');
    expect(done?.text).toContain(
      '.thread: from="picture-2" to="picture-3" straight beat="1" -->\n\n###',
    );
    expect(parsePaperstage(done?.text ?? "").warnings).toEqual([]);
    const reverse = logic.connect(
      source,
      step,
      'src="star"',
      'src="sun"',
      true,
    );
    expect(reverse?.text).toContain(
      'src="star" alt="A star" at="20% 40%" keep id="picture-2"',
    );
    expect(reverse?.text).toContain(
      'from="picture-2" to="picture-3" straight beat="1" keep',
    );
    expect(
      logic.connect(source, step, 'src="sun"', 'src="sun"', false),
    ).toBeNull();
  });
  it("names a kept picture, removes it only after the chosen screen and can extend it again", () => {
    const source = `# Title\n${actor}\n\n## One\n\nHello.\n\n## Two\n\nGoodbye.\n`;
    const brief = logic.through(source, 'src="star"', 1);
    expect(brief).toContain("## Two\n<!-- .remove: picture -->");
    const longer = logic.through(brief, 'src="star"', 2);
    expect(longer).not.toContain(".remove:");
    expect(longer).toContain("## Two\n\nGoodbye.");
    expect(parsePaperstage(brief).warnings).toEqual([]);
  });
  it("preserves examples, notes, timed exits and later uses of the same name", () => {
    const drop = "<!-- .remove: star -->";
    const named = actor.replace("src=", 'id="star" src=');
    const source = `# First\n${named}\n\n## Second\n\n\`\`\`md\n${drop}\n\`\`\`\n\n> Note: ${drop}\n\n<!-- .remove: star beat="1" -->\n\n## Third\n${drop}\n${named}\n\n## Fourth\n${drop}\n`;
    expect(logic.through(source, 'src="star"', 1)).toBe(source);
  });
});
