import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { INSTRUCTIONS_LOGIC } from "../src/instructions";
import { formDefinitionSchema } from "@brains/forms";
import { PASTE_FORM } from "../src";

interface Logic {
  wordsOf(text: string): string;
  toWords(text: string, at: number): number;
  toFull(text: string, at: number): number;
  editWords(text: string, after: string, caret: number): string | null;
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(
    `${OUTLINE_LOGIC}\n${INSTRUCTIONS_LOGIC}; return { wordsOf, toWords, toFull, editWords };`,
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
  '<!-- .screen: role="context" -->',
  "",
  "What it is about.",
  "",
  "## One",
  "",
  '<!-- .actor: src="tree"',
  '  alt="A tree" -->',
  "",
  "> note: Let it sit.",
  "> A second line.",
  "",
  "Words one.",
  "",
  "<!-- .back -->",
  "",
  "The other side.",
  "",
  "```",
  "<!-- .actor: src=code -->",
  "```",
  "",
  "## Two",
  "",
  "Words two. <!-- .actor: src=inline -->",
  "",
  '<!-- .actor: src="last" -->',
].join("\n");

const WORDS = [
  "---",
  "stage: paper",
  "---",
  "",
  "# Title",
  "",
  "What it is about.",
  "",
  "## One",
  "",
  "Words one.",
  "",
  "The other side.",
  "",
  "```",
  "<!-- .actor: src=code -->",
  "```",
  "",
  "## Two",
  "",
  "Words two. <!-- .actor: src=inline -->",
  "",
  "",
].join("\n");

describe("the outline with its stage instructions hidden", () => {
  it("leaves only the words: no directive, note or back lines", () => {
    expect(logic.wordsOf(OUTLINE)).toBe(WORDS);
  });

  it("keeps an outline without instructions as it is", () => {
    const plain = "# T\n\n## One\n\nWords.\n";
    expect(logic.wordsOf(plain)).toBe(plain);
  });

  it("hides instructions before the first words too", () => {
    expect(logic.wordsOf("<!-- .screen: clear -->\n\n# T\n")).toBe("# T\n");
  });

  it("maps a place in the words to the same place in the outline", () => {
    for (const word of ["What it", "Words one.", "other side", "Words two."]) {
      const p = WORDS.indexOf(word);
      expect(OUTLINE.slice(logic.toFull(OUTLINE, p))).toStartWith(word);
      expect(logic.toWords(OUTLINE, OUTLINE.indexOf(word))).toBe(p);
    }
  });

  it("puts the end of the words after a hidden last line", () => {
    const end = logic.toFull(OUTLINE, WORDS.length);
    expect(OUTLINE.slice(0, end)).toEndWith('<!-- .actor: src="last" -->');
    // Inside a hidden line, the words' place is where the line was.
    const inside = OUTLINE.indexOf("note: Let");
    expect(WORDS.slice(logic.toWords(OUTLINE, inside))).toStartWith(
      "Words one.",
    );
  });
});

describe("writing with the stage instructions hidden", () => {
  const typed = (text: string, at: string, words: string): string => {
    const shown = logic.wordsOf(text);
    const p = shown.indexOf(at);
    return shown.slice(0, p) + words + shown.slice(p);
  };
  const caretAfter = (after: string, words: string): number =>
    after.indexOf(words) + words.length;

  it("writes into the outline, every instruction kept", () => {
    const after = typed(OUTLINE, "Words one.", "New words. ");
    const next = logic.editWords(
      OUTLINE,
      after,
      caretAfter(after, "New words. "),
    );
    expect(next).toBe(OUTLINE.replace("Words one.", "New words. Words one."));
  });

  it("starts a new paragraph after the words, before the next hidden line", () => {
    const text = "## One\n\nWords.\n\n<!-- .actor: src=a -->\n\nMore.\n";
    const shown = logic.wordsOf(text);
    const at = shown.indexOf("Words.") + "Words.".length;
    const after = shown.slice(0, at) + "\n\nNew." + shown.slice(at);
    const next = logic.editWords(text, after, at + "\n\nNew.".length);
    expect(next).toBe(
      "## One\n\nWords.\n\nNew.\n\n<!-- .actor: src=a -->\n\nMore.\n",
    );
    expect(logic.wordsOf(next ?? "")).toBe(after);
  });

  it("pushes the words after a hidden line down with a new line", () => {
    const text = "## One\n\n<!-- .actor: src=a -->\n\nMore.\n";
    const after = "## One\n\n\nMore.\n";
    const next = logic.editWords(text, after, "## One\n\n\n".length);
    expect(logic.wordsOf(next ?? "")).toBe(after);
    expect(next).toContain("<!-- .actor: src=a -->");
  });

  it("types after a hidden line at the very end on a line of its own", () => {
    const text = "## One\n\nWords.\n\n<!-- .actor: src=a -->";
    const shown = logic.wordsOf(text);
    const next = logic.editWords(text, shown + "New.", shown.length + 4);
    expect(next).toBe("## One\n\nWords.\n\n<!-- .actor: src=a -->\n\nNew.");
    expect(logic.wordsOf(next ?? "")).toBe(shown + "New.");
  });

  it("joins two lines across a hidden one, keeping it whole", () => {
    const text = "## One\n\nWords.\n\n<!-- .actor: src=a -->\n\nMore.\n";
    const after = "## One\n\nWords.More.\n";
    const next = logic.editWords(text, after, "## One\n\nWords.".length);
    expect(next).toContain("<!-- .actor: src=a -->\n\n");
    expect(next).not.toMatch(/\S<!--|-->[^\n]/);
    expect(logic.wordsOf(next ?? "")).toBe(after);
  });

  it("deleting across a hidden line keeps the line", () => {
    const text = "## One\n\nWords.\n\n<!-- .actor: src=a -->\n\nMore.\n";
    const after = "## One\n\nWore.\n";
    const next = logic.editWords(text, after, "## One\n\nWor".length);
    expect(next).toContain("<!-- .actor: src=a -->");
    expect(logic.wordsOf(next ?? "")).toBe(after);
  });
});

describe("the stage instructions toggle", () => {
  const editor = (): string =>
    renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
      token: "t",
      draft: { markdown: "# T\n" },
    });

  it("sits in the strip above the outline, in plain words", () => {
    const html = editor();
    const strip = /<div class="ps-where"[\s\S]*?<\/div>/.exec(html)?.[0];
    expect(strip).toContain("data-instructions-toggle");
    expect(strip).toContain("Hide stage instructions");
    expect(strip).not.toContain("See it on stage");
  });

  it("shows the words in a second field; the outline field keeps all of it", () => {
    const html = editor();
    expect(html).toContain('<textarea name="markdown"');
    expect(html).toMatch(/<textarea[^>]*data-words[^>]*>/);
    expect(html).not.toMatch(/<textarea[^>]*data-words[^>]*name=/);
  });

  it("is run by the editor's script, kept per browser", () => {
    expect(EDITOR_SCRIPT).toContain("editWords(text.value");
    expect(EDITOR_SCRIPT).toContain("paperstage-stage-instructions");
    expect(EDITOR_SCRIPT).toContain("Show stage instructions");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
