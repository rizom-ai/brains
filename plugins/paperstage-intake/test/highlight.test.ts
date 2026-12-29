import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { HIGHLIGHT_LOGIC } from "../src/highlight";
import { formDefinitionSchema } from "@brains/forms";
import { PASTE_FORM } from "../src/paste";

// The highlighter as the page runs it: the same text, evaluated.
function loadHighlight(): (value: string) => string {
  return new Function(`${HIGHLIGHT_LOGIC}; return highlight;`)();
}
const highlight = loadHighlight();

/** What the mirror shows as text: its markup taken away. */
function shown(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

/** The classes the text `part` is wrapped in, innermost last. */
function classesOf(html: string, part: string): string[] {
  const at = html.indexOf(part);
  if (at < 0) throw new Error(`${part} not in ${html}`);
  const before = html.slice(0, at);
  const open: string[] = [];
  for (const tag of before.matchAll(/<span class="([^"]+)">|<\/span>/g)) {
    if (tag[1] === undefined) open.pop();
    else open.push(tag[1]);
  }
  return open;
}

const OUTLINE = [
  "---",
  "title: Own the brain",
  "stage: riso",
  "---",
  "",
  "# Own the brain",
  "",
  "## The uneasy trade",
  "",
  '<!-- .actor: src="tree" alt="A tree" keep -->',
  "",
  "> note: Pause here.",
  "> Ask who has lost a file.",
  "",
  "Words, with `<!-- .remove: x -->` in code.",
  "",
  "---",
  "",
  "### The figures",
  "",
  "```md",
  "## Not a screen",
  "<!-- .place: left -->",
  "```",
  "",
].join("\n");

describe("the outline's highlighting", () => {
  it("shows exactly the outline's text, so the caret stands where the words are", () => {
    expect(shown(highlight(OUTLINE))).toBe(OUTLINE + " ");
    expect(shown(highlight(""))).toBe(" ");
  });

  it("escapes everything the visitor writes", () => {
    const html = highlight(
      '</pre><script>alert(1)</script>\n<!-- .actor: src="<img onerror=x>" -->\n## <b>&amp;',
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("</pre>");
    expect(html).toContain("&amp;amp;");
    // Only the highlighter's own spans are markup.
    expect(html.replace(/<span class="[a-z -]+">|<\/span>/g, "")).not.toMatch(
      /[<>]/,
    );
  });

  it("marks screens and breaks strongest, then the title, then details", () => {
    const html = highlight(OUTLINE);
    expect(classesOf(html, "The uneasy trade")).toEqual(["hl-screen"]);
    expect(classesOf(html, "##")).toEqual(["hl-screen", "hl-mark"]);
    expect(classesOf(html, " Own the brain\n")).toEqual(["hl-title"]);
    expect(classesOf(html, "The figures")).toEqual(["hl-detail"]);
    expect(html).toContain('<span class="hl-break">---\n</span>');
  });

  it("starts a screen at --- only with a blank line above it", () => {
    expect(highlight("Words\n---\n")).not.toContain("hl-break");
    expect(highlight("Words\n\n---\n")).toContain("hl-break");
  });

  it("fades the frontmatter", () => {
    const html = highlight(OUTLINE);
    expect(classesOf(html, "stage: riso")).toEqual(["hl-front"]);
    // Its closing line is not a screen break.
    expect(html.match(/hl-break/g)).toHaveLength(1);
  });

  it("dims directives, with their name, attributes and values told apart", () => {
    const html = highlight('<!-- .actor: src="tree" alt="A tree" keep -->');
    expect(classesOf(html, "&lt;!--")).toEqual(["hl-comment"]);
    expect(classesOf(html, ".actor")).toEqual(["hl-directive"]);
    expect(classesOf(html, "src")).toEqual(["hl-key"]);
    expect(classesOf(html, "&quot;tree&quot;")).toEqual(["hl-value"]);
    expect(classesOf(html, "keep")).toEqual(["hl-key"]);
    expect(classesOf(html, "--&gt;")).toEqual(["hl-comment"]);
  });

  it("follows a directive over several lines", () => {
    const html = highlight('<!-- .screen:\n  role="context"\n-->\nWords');
    expect(classesOf(html, "role")).toEqual(["hl-key"]);
    expect(classesOf(html, "--&gt;")).toEqual(["hl-comment"]);
    expect(classesOf(html, "Words")).toEqual([]);
  });

  it("colors a speaker note and the quoted lines that belong to it", () => {
    const html = highlight(OUTLINE);
    expect(classesOf(html, "&gt; note: Pause here.")).toEqual(["hl-note"]);
    expect(classesOf(html, "&gt; Ask who")).toEqual(["hl-note"]);
    expect(highlight("> A plain quote")).not.toContain("hl-note");
  });

  it("leaves code as text", () => {
    const html = highlight(OUTLINE);
    expect(classesOf(html, "## Not a screen")).toEqual([]);
    expect(classesOf(html, "&lt;!-- .place")).toEqual([]);
    expect(classesOf(html, "&lt;!-- .remove")).toEqual([]);
  });

  it("highlights a long outline quickly", () => {
    const long = OUTLINE.repeat(200);
    const started = performance.now();
    highlight(long);
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe("the editor's mirror", () => {
  it("stands behind the outline, hidden from assistive technology", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t", draft: { markdown: "## One\n" } },
    );
    expect(html).toMatch(
      /<div class="ps-editor__code"><pre class="ps-editor__mirror" data-mirror aria-hidden="true"><\/pre><textarea name="markdown"/,
    );
  });

  it("is painted a frame after input and whenever the outline is played", () => {
    expect(EDITOR_SCRIPT).toContain(HIGHLIGHT_LOGIC.slice(0, 80));
    expect(EDITOR_SCRIPT).toContain(
      'text.addEventListener("input", paintSoon)',
    );
    expect(EDITOR_SCRIPT).toMatch(/const play = \(\) => \{\n\s*paint\(\);/);
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
