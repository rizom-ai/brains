import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { PLACING_LOGIC, placingHandles } from "../src/placing";

interface Logic {
  newPicture(text: string, at: number, actor: string): string;
  picturePivot(value?: string): number[];
  percent(value: number, min?: number): number;
  move(
    text: string,
    source: string,
    s: number,
    beat: number,
    face: number,
    fields: Record<string, string>,
  ): { text: string; actorStart: number; caret: number };
}

// Exercise the same Markdown transforms the editor ships to the browser.
const logic: Logic = new Function(
  `${OUTLINE_LOGIC}\n${PLACING_LOGIC}; return { picturePivot, percent, newPicture,
    move(text, source, s, beat, face, fields) {
      return placePose(text, actorAt(text, text.indexOf(source)), {s, beat, face}, fields);
    }
  };`,
)();

const star = `<!-- .actor: id="left" src="star" alt='A "bright" star' on="sky" pivot="21% 77%" width="15%" keep -->`;
const at = { at: "36.2% 77%" };

describe("placing a picture on the selected step", () => {
  it("edits the entrance without rewriting the other attributes", () => {
    const source = `# Stars\n${star}\n\n## Another\n`;
    expect(logic.move(source, star, 0, 0, 0, at).text).toBe(
      source.replace("keep -->", 'keep at="36.2% 77%" -->'),
    );
  });

  it("uses the actor's actual entrance beat, not the screen's first step", () => {
    const source = `# Stars\n${star.replace("keep", 'beat="2"')}`;
    expect(logic.move(source, ".actor", 0, 2, 0, at).text).not.toContain(
      ".change",
    );
    expect(logic.move(source, ".actor", 0, 3, 0, at).text).toContain(
      '<!-- .change: left beat="3" at="36.2% 77%" -->',
    );
  });

  it("merges a second gesture at the same step without losing a drawing change or later poses", () => {
    const cue = `<!-- .change: left beat="1" src="moon" alt='at="do not edit"' -->`;
    const text = `# Stars\n${star}\n\n## Later\n${cue}\n<!-- .change: left beat="2" width="66%" -->`;
    const moved = logic.move(text, star, 1, 1, 0, at);
    const resized = logic.move(moved.text, star, 1, 1, 0, { width: "14%" });
    const again = logic.move(resized.text, star, 1, 1, 0, { at: "26% 51%" });
    expect(again.text).toBe(
      text.replace(cue, cue.replace(" -->", ' at="26% 51%" width="14%" -->')),
    );
    expect(again.actorStart).toBe(text.indexOf(star));
    expect(again.text.slice(again.caret, again.caret + 3)).toBe("-->");
  });

  it("names an anonymous kept actor once, avoiding collisions", () => {
    const anonymous = '<!-- .actor: src="star" place="left" size="m" keep -->';
    const text = `# Sky\n<!-- .actor: id="star" src="cloud" -->\n${anonymous}\n\n## Next\n\nWords.`;
    const moved = logic.move(text, anonymous, 1, 0, 0, at);
    expect(moved.text).toContain('size="m" keep id="star-2" -->');
    expect(moved.text).toContain(
      '## Next\n<!-- .change: star-2 at="36.2% 77%" -->\n\nWords.',
    );
    expect(moved.text.indexOf("-->", moved.text.indexOf(".change"))).toBe(
      moved.caret,
    );
  });

  it("scopes a new cue to the counter back, skipping code, notes, detail and front", () => {
    const cue = '<!-- .change: left at="10% 12%" -->';
    const body = `# Title\n${star}\n\n## Counter\n${cue}\n\n\`<!-- .back -->\`\n\n<!-- .back -->`;
    const rest = `\n\n\`\`\`md\n${cue}\n\`\`\`\n> Note: ${cue}\n\n### Detail\n${cue}\n\n## Next\n${cue}`;
    const moved = logic.move(body + rest, star, 1, 0, 1, at);
    expect(moved.text).toBe(
      body + '\n<!-- .change: left at="36.2% 77%" -->\n' + rest,
    );
  });

  it("handles a nested pivot, edge pivots, and clamps only to percentage bounds", () => {
    expect(logic.picturePivot("21% 77%")).toEqual([21, 77]);
    expect(logic.picturePivot("bottom-left")).toEqual([0, 100]);
    expect(logic.picturePivot()).toEqual([50, 50]);
    expect(logic.percent(17.478)).toBe(17.5);
    expect(logic.percent(107)).toBe(100);
    expect(logic.percent(-1, 1)).toBe(1);
  });

  it("frames the picked picture as something to focus and move by key", () => {
    expect(placingHandles()).toMatch(
      /<div class="ps-handles" data-handles tabindex="0" role="group" aria-label="[^"]*arrow keys[^"]*"/,
    );
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});

describe("a new picture", () => {
  const outline =
    '# Title\n\n## Plain\n\nWords.\n\n## The scene\n\n<!-- .screen: role="context" -->\n\nMore words.';
  const tree =
    '<!-- .actor: src="org-tree" alt="A tree" place="bottom-left" size="m" enter="grow" keep -->';
  it("leaves with a Plain screen, whatever its set keeps", () => {
    expect(logic.newPicture(outline, outline.indexOf("Words."), tree)).toBe(
      tree.replace(" keep", ""),
    );
  });
  it("stays on from a screen that sets the scene", () => {
    expect(
      logic.newPicture(outline, outline.indexOf("More words."), tree),
    ).toBe(tree);
  });
  it("is placed so in the editor", () => {
    expect(EDITOR_SCRIPT).toContain("newPicture(text.value, here(), given)");
  });
});
