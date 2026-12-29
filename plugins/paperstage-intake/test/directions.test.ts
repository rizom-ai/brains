import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { DIRECTIONS_LOGIC } from "../src/directions";
import { formDefinitionSchema } from "@brains/forms";
import { PASTE_FORM } from "../src";

interface Logic {
  wordsOf(text: string): string;
  toWords(text: string, at: number): number;
  toFull(text: string, at: number): number;
  editWords(text: string, after: string, caret: number): string | null;
  directionsHidden(stored: string | null): boolean;
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(
    `${OUTLINE_LOGIC}\n${DIRECTIONS_LOGIC}; return { wordsOf, toWords, toFull, editWords, directionsHidden };`,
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

// The frontmatter is a stage direction too: hidden with the rest.
const WORDS = [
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

describe("the outline with its stage directions hidden", () => {
  it("leaves only the words: no directive, note or back lines", () => {
    expect(logic.wordsOf(OUTLINE)).toBe(WORDS);
  });

  it("keeps an outline without directions as it is", () => {
    const plain = "# T\n\n## One\n\nWords.\n";
    expect(logic.wordsOf(plain)).toBe(plain);
  });

  it("hides directions before the first words too", () => {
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

describe("writing with the stage directions hidden", () => {
  const typed = (text: string, at: string, words: string): string => {
    const shown = logic.wordsOf(text);
    const p = shown.indexOf(at);
    return shown.slice(0, p) + words + shown.slice(p);
  };
  const caretAfter = (after: string, words: string): number =>
    after.indexOf(words) + words.length;

  it("writes into the outline, every direction kept", () => {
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

// Each stage direction in an outline, whole, in order: a directive with
// its lines, or a note with its quoted lines. Read on its own here, so the
// tests do not lean on the logic they check.
function directionsIn(text: string): string[] {
  const lines = text.split("\n");
  const front = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const found: string[] = [];
  let fenced = false;
  for (let n = front + 1; n < lines.length; n += 1) {
    const line = lines[n] ?? "";
    if (/^ {0,3}(`{3,}|~{3,})/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (/^ {0,3}>\s*note:/i.test(line)) {
      const note = [line];
      while (lines[n + 1]?.startsWith(">")) note.push(lines[++n] ?? "");
      found.push(note.join("\n"));
      continue;
    }
    if (!/^\s*<!--\s*\.[A-Za-z]/.test(line)) continue;
    const last = lines.findIndex((l, k) => k >= n && l.includes("-->"));
    if (last < 0) continue;
    found.push(lines.slice(n, last + 1).join("\n"));
    n = last;
  }
  return found;
}

// Whether every one of "before" is still there, whole and in order.
const kept = (before: string[], after: string[]): boolean => {
  let at = 0;
  for (const one of after) if (one === before[at]) at += 1;
  return at === before.length;
};

describe("hidden stage directions stay whole", () => {
  const BUSY = [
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
    "> note: Let it sit.",
    "> A second line.",
    "Words one.",
    "",
    "<!-- .back -->",
    "The other side.",
    "",
    "## Two",
    "",
    "Words two.",
    "",
    '<!-- .actor: src="last" -->',
  ].join("\n");
  const DIRECTIONS = directionsIn(BUSY);

  it("keeps a direction when the words around it are deleted", () => {
    // From "One" to the "T" of "The": two hidden runs go with them.
    const shown = logic.wordsOf(BUSY);
    const from = shown.indexOf("One");
    const after = shown.slice(0, from) + shown.slice(shown.indexOf("he other"));
    const next = logic.editWords(BUSY, after, from) ?? "";
    expect(directionsIn(next)).toEqual(DIRECTIONS);
    expect(logic.wordsOf(next)).toBe(after);
  });

  it("keeps a direction when words typed over a selection replace it", () => {
    const shown = logic.wordsOf(BUSY);
    const from = shown.indexOf("about.") + "about.".length;
    const after =
      shown.slice(0, from) + "\nx y" + shown.slice(shown.indexOf("e other"));
    const next = logic.editWords(BUSY, after, from + 4) ?? "";
    expect(directionsIn(next)).toEqual(DIRECTIONS);
    expect(logic.wordsOf(next)).toBe(after);
  });

  it("keeps a note its own when a quoted line is typed after it", () => {
    const shown = logic.wordsOf(BUSY);
    const at = shown.indexOf("Words one.");
    const after = shown.slice(0, at) + ">" + shown.slice(at);
    const next = logic.editWords(BUSY, after, at + 1) ?? "";
    expect(directionsIn(next)).toEqual(DIRECTIONS);
    expect(logic.wordsOf(next)).toBe(after);
  });

  it("keeps the words after an unfinished direction being typed in sight", () => {
    const shown = logic.wordsOf(BUSY);
    const at = shown.indexOf("Words one.");
    const after =
      shown.slice(0, at) + "<!-- .actor: src=x\n\n" + shown.slice(at);
    const next = logic.editWords(BUSY, after, at + 20) ?? "";
    expect(next).toContain("\n<!-- .back -->\n");
    expect(logic.wordsOf(next)).toContain("Words one.");
    expect(logic.wordsOf(next)).not.toContain(".back");
  });

  it("survives any typing, deleting or pasting in the words", () => {
    let seed = 7;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = (from: string[]): string =>
      from[Math.floor(random() * from.length)] ?? "";
    const typing = [
      "a",
      " ",
      "\n",
      "\n\n",
      ">",
      "> ",
      "x y",
      "#",
      "## ",
      "-",
      "words\n\nmore",
    ];
    // Four edits in a row, three thousand times over, each checked.
    const edit = (text: string): string => {
      const shown = logic.wordsOf(text);
      const from = Math.floor(random() * (shown.length + 1));
      const to = Math.min(
        shown.length,
        from + Math.floor(random() * 3) * Math.floor(random() * 15),
      );
      const typed =
        random() < 0.4
          ? ""
          : pick(typing) + (random() < 0.3 ? pick(typing) : "");
      const after = shown.slice(0, from) + typed + shown.slice(to);
      const next = logic.editWords(text, after, from + typed.length) ?? "";
      expect({
        kept: kept(DIRECTIONS, directionsIn(next)),
        words: logic.wordsOf(next),
      }).toEqual({ kept: true, words: after });
      return next;
    };
    Array.from({ length: 3000 }).forEach(() =>
      Array.from({ length: 4 }).reduce<string>((text) => edit(text), BUSY),
    );
  });
});

describe("the stage directions toggle", () => {
  it("hides them unless this browser chose to show them", () => {
    expect(logic.directionsHidden(null)).toBe(true);
    expect(logic.directionsHidden("hidden")).toBe(true);
    expect(logic.directionsHidden("shown")).toBe(false);
  });

  const editor = (): string =>
    renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
      token: "t",
      draft: { markdown: "# T\n" },
    });

  it("sits in the strip above the outline, in plain words", () => {
    const html = editor();
    const strip = /<div class="ps-where"[\s\S]*?<\/div>/.exec(html)?.[0];
    expect(strip).toContain("data-directions-toggle");
    expect(strip).toContain("Hide stage directions");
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
    expect(EDITOR_SCRIPT).toContain("paperstage-stage-directions");
    expect(EDITOR_SCRIPT).toContain("showWords(directionsHidden(chosen))");
    expect(EDITOR_SCRIPT).toContain("Show stage directions");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
