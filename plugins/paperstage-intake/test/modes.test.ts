import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { OUTLINE_LOGIC } from "../src/inspector";
import { MODES_LOGIC } from "../src/modes";
import { PASTE_FORM } from "../src";

interface Logic {
  wordsAt(text: string, screen: number, words: string): number;
  screenHome(text: string, screen: number): number;
  screenNumber(screen: number): string;
}

// The logic as the page runs it: the same text, evaluated.
function loadLogic(): Logic {
  return new Function(
    `${OUTLINE_LOGIC}\n${MODES_LOGIC}; return { wordsAt, screenHome, screenNumber };`,
  )();
}
const logic = loadLogic();

const OUTLINE = [
  "---",
  "title: Own the brain",
  "---",
  "",
  "# Own the brain",
  "",
  "Why your notes should *work* for you.",
  "",
  "## The easy answer",
  "",
  '<!-- .actor: src="tree" alt="A tree" -->',
  "",
  "> note: Let this one sit.",
  "",
  "One more app will **fix** it.",
  "",
  "- A list item",
  "",
  "### Why it doesn't",
  "",
  "Each app is one more room to rent.",
  "",
  "## A brain of your own",
  "",
  "Keep it where you can reach it.",
  "",
].join("\n");

const lineAt = (offset: number): string => {
  const start = OUTLINE.lastIndexOf("\n", offset - 1) + 1;
  const end = OUTLINE.indexOf("\n", offset);
  return OUTLINE.slice(start, end === -1 ? undefined : end);
};

const editor = (): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
    draft: { markdown: OUTLINE },
  });

describe("words tapped on stage, found in the outline", () => {
  it("finds the line the words were written on, markdown and all", () => {
    expect(lineAt(logic.wordsAt(OUTLINE, 1, "One more app will fix it."))).toBe(
      "One more app will **fix** it.",
    );
    expect(lineAt(logic.wordsAt(OUTLINE, 1, "A list item"))).toBe(
      "- A list item",
    );
    expect(lineAt(logic.wordsAt(OUTLINE, 0, "Own the brain"))).toBe(
      "# Own the brain",
    );
    expect(
      lineAt(logic.wordsAt(OUTLINE, 0, "Why your notes should work for you.")),
    ).toBe("Why your notes should *work* for you.");
  });

  it("finds a detail's words behind their screen", () => {
    expect(
      lineAt(logic.wordsAt(OUTLINE, 1, "Each app is one more room to rent.")),
    ).toBe("Each app is one more room to rent.");
  });

  it("looks only in the screen that was tapped, else at its heading", () => {
    expect(lineAt(logic.wordsAt(OUTLINE, 2, "One more app will fix it."))).toBe(
      "## A brain of your own",
    );
    expect(lineAt(logic.wordsAt(OUTLINE, 1, ""))).toBe("## The easy answer");
  });
});

describe("a screen's place in the outline", () => {
  it("is the end of its heading, or the title's line for the opening", () => {
    const one = logic.screenHome(OUTLINE, 1);
    expect(OUTLINE.slice(0, one).endsWith("## The easy answer")).toBe(true);
    expect(lineAt(logic.screenHome(OUTLINE, 0))).toBe("# Own the brain");
  });

  it("is numbered as the outline counts its screens", () => {
    expect(logic.screenNumber(4)).toBe("04");
    expect(logic.screenNumber(12)).toBe("12");
  });
});

describe("Write and Stage on a phone", () => {
  it("switches between the two modes at the bottom", () => {
    const html = editor();
    const nav = /<div class="ps-modes__track"[^>]*>([\s\S]*?)<\/div>/.exec(
      html,
    )?.[1];
    expect(html).toContain('data-draft-state role="status"');
    expect(nav).toContain('data-mode-to="write"');
    expect(nav).toContain('data-mode-to="stage"');
    expect(nav).toContain(">Write<");
    expect(nav).toContain(">Stage<");
    expect(html).toContain('data-mode="write"');
  });

  it("is one choice of two to a screen reader, moved along with the arrow keys", () => {
    const html = editor();
    expect(html).toMatch(
      /<div class="ps-modes__track" role="radiogroup" aria-label="Write or stage">/,
    );
    expect(html).toMatch(
      /<button type="button" role="radio" data-mode-to="write" aria-checked="true" tabindex="0">/,
    );
    expect(html).toMatch(
      /<button type="button" role="radio" data-mode-to="stage" aria-checked="false" tabindex="-1">/,
    );
    expect(html).not.toMatch(/data-mode-to="[a-z]+" aria-pressed/);
    expect(EDITOR_SCRIPT).toMatch(/ArrowRight[\s\S]*data-mode-to/);
  });

  it("names the screen being written, with its stage directions to hide", () => {
    const html = editor();
    expect(html).toMatch(/data-where[\s\S]*?Hide stage directions/);
    expect(html).not.toContain("See it on stage");
  });

  it("heads the stage with the screen's name, which opens what it does", () => {
    const html = editor();
    expect(html).toMatch(/<button[^>]*data-stage-screen[^>]*>/);
    expect(html).toContain('data-expand aria-pressed="false"');
    expect(html).toContain('data-pan aria-pressed="false"');
    expect(html).toContain('data-fit-stage title="Fit stage"');
  });

  it("steps through the screen's presses, with the + beside them", () => {
    const html = editor();
    const step = /<div class="ps-step"[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1];
    expect(step).toContain("data-step-label");
    expect(step).toContain("data-step-go");
    expect(step).toContain('aria-controls="ps-cues" aria-haspopup="dialog"');
    const dialog = /<dialog[^>]+id="ps-cues"[\s\S]*?<\/dialog>/.exec(html)?.[0];
    expect(dialog).toContain('aria-labelledby="ps-cues-title"');
    for (const id of [
      "idea",
      "reveal",
      "picture",
      "connect",
      "counter",
      "detail",
    ]) {
      expect(dialog).toContain(`data-action="${id}"`);
    }
    expect(dialog).toContain("<label>From<select");
    expect(dialog).toContain("<label>To<select");
    // The + stands beside the steps, never on the stage's corner.
    const watch = /<section class="ps-editor__watch"[\s\S]*?<\/section>/.exec(
      html,
    )?.[0];
    expect(watch).toBeDefined();
    expect(watch).not.toContain("data-add-picture");
  });

  it("shows what is on the screen, its note and every screen to go to", () => {
    const html = editor();
    const info = html.slice(
      html.indexOf('<section class="ps-editor__info"'),
      html.indexOf('<div class="ps-modes"'),
    );
    expect(info).toContain("data-onstage");
    expect(info).toContain("data-stage-note");
    expect(info).toContain("data-lifetime><summary>Layers");
    expect(info).toContain("<summary>Screens</summary>");
    expect(info).toContain("data-film");
  });

  it("keeps how it looks, Write it, presenting, PDF and making it behind ⋯", () => {
    const html = editor();
    expect(html).toMatch(/<button[^>]*data-menu-toggle[^>]*aria-label="More"/);
    const menu =
      /<section class="ps-editor__menu"[^>]*data-menu[\s\S]*?<\/section>/.exec(
        html,
      )?.[0];
    for (const stage of ["paper", "riso", "theatre", "night"])
      expect(menu).toContain(`data-stage-tile="${stage}"`);
    for (const paper of ["", "cream", "white", "kraft", "black", "indigo"])
      expect(menu).toContain(`data-paper-swatch="${paper}"`);
    expect(menu).toContain("Write it");
    expect(menu).toContain("Presenter view");
    expect(menu).toContain("Anyone with the link can view your talk.");
    expect(menu).toContain("It expires in 30 days unless you keep it.");
    expect(menu).toContain("Save as PDF");
    expect(menu).toMatch(/<button[^>]*type="submit"[^>]*>Create share link</);
  });

  it("groups the stages by how their pictures are drawn, a row of pills per family", () => {
    const menu =
      /<section class="ps-editor__menu"[^>]*data-menu[\s\S]*?<\/section>/.exec(
        editor(),
      )?.[0] ?? "";
    const rows = [
      ...menu.matchAll(
        /<span class="ps-menu__family">([^<]+)<\/span><div class="ps-menu__pills">([\s\S]*?)<\/div>/g,
      ),
    ].map(([, family, pills]) => [
      family,
      [...(pills ?? "").matchAll(/data-stage-tile="([a-z-]+)"/g)].map(
        ([, stage]) => stage,
      ),
    ]);
    expect(rows).toEqual([
      ["Cut paper", ["paper", "night", "dusk", "theatre"]],
      ["Print", ["riso", "grocer"]],
      ["One ink", ["noir", "cyanotype"]],
      ["Flat", ["flat", "site"]],
    ]);
    expect(menu).toMatch(
      /data-stage-tile="flat"[^>]*>[\s\S]*?<span>Flat<\/span>/,
    );
    expect(menu).toMatch(
      /data-stage-tile="site"[^>]*>[\s\S]*?<span>Your site's colors<\/span>/,
    );
    expect(editor()).toContain(
      `<option value="site">Your site's colors</option>`,
    );
  });

  it("gives each sheet a way to close it", () => {
    const html = editor();
    for (const panel of ["data-pictures", "data-effects", "data-writer"]) {
      const opened = new RegExp(`<div[^>]*${panel}[^>]*>([\\s\\S]*?)</div>`);
      expect(html).toMatch(opened);
    }
    expect(html.match(/data-sheet-close/g)?.length ?? 0).toBeGreaterThanOrEqual(
      4,
    );
  });

  it("is run by the editor's script: modes, typing, swipes and steps", () => {
    for (const piece of [
      "data-mode-to",
      "is-typing",
      "visualViewport",
      "wordsAt(",
      "openPresenter",
      "savePdf",
      "data-step-go",
    ])
      expect(EDITOR_SCRIPT).toContain(piece);
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });

  it("lays a phone out on its own: the old narrow layout is gone", () => {
    const html = editor();
    expect(html).toContain("@media (max-width: 700px)");
    expect(html).not.toContain("@media (max-width: 760px)");
  });
});

describe("Write and Stage side by side on a wide screen", () => {
  it("has its own layout beside the phone's", () => {
    expect(editor()).toContain("@media (min-width: 701px)");
  });

  it("puts Play, ⋯ and Make in the bar", () => {
    const bar = /<header class="ps-bar">([\s\S]*?)<\/header>/.exec(
      editor(),
    )?.[1];
    expect(bar).toBeDefined();
    const play = bar?.indexOf("data-play-open") ?? -1;
    const more = bar?.indexOf("data-menu-toggle") ?? -1;
    const make = bar?.indexOf("ps-bar__primary") ?? -1;
    expect(play).toBeGreaterThan(-1);
    expect(play).toBeLessThan(more);
    expect(more).toBeLessThan(make);
  });

  it("opens each sheet as a popover beside what opened it", () => {
    for (const piece of ["--ps-pop-x", "--ps-pop-y", "placePopover"])
      expect(EDITOR_SCRIPT + editor()).toContain(piece);
  });

  it("closes the other panels when a picture is picked, at any width", () => {
    expect(EDITOR_SCRIPT).not.toContain(
      'found && !picked && window.matchMedia?.("(max-width: 700px)")',
    );
  });
});

describe("what the modes leave to tidy", () => {
  it("names the opening in the Screen panel, with what it can do", () => {
    expect(EDITOR_SCRIPT).not.toContain("Put the caret under a ## heading");
    expect(EDITOR_SCRIPT).not.toContain("The opening has none of these");
    expect(EDITOR_SCRIPT).toContain("The opening");
  });

  it("shows a screen with a detail as having one, and goes to it", () => {
    expect(EDITOR_SCRIPT).toContain(
      'hasAttribute("data-screen-detail") ? settings.details > 0',
    );
  });

  it("follows the stage when its keys or presenting move it", () => {
    expect(EDITOR_SCRIPT).toContain("const followPlayer");
    expect(EDITOR_SCRIPT).toMatch(/fullscreenchange[\s\S]*followPlayer\(\)/);
  });

  it("lists the details behind a screen under the stage, to open there", () => {
    const html = editor();
    const info = html.indexOf('class="ps-editor__info"');
    const details = html.indexOf("data-stage-details");
    expect(details).toBeGreaterThan(info);
    expect(details).toBeLessThan(html.indexOf("data-film", info));
    expect(EDITOR_SCRIPT).toContain("openDetail(");
  });
});
