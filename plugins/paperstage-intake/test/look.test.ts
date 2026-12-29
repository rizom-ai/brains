import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { PASTE_FORM } from "../src";
import { PAPER_CSS } from "../src/paper";

const editor = (): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
  });

/** Every rule for something chosen or current, as the editor's styles write it. */
function selectedRules(html: string): string[] {
  return [
    ...html.matchAll(
      /[^{}]*(?:aria-pressed="true"|aria-checked="true"|aria-current="(?:true|page)")[^{}]*\{([^}]*)\}/g,
    ),
  ].map(([, body]) => body ?? "");
}

describe("Selected, in the editor", () => {
  it("is orange everywhere: never a dark fill", () => {
    const rules = selectedRules(editor());
    expect(rules.length).toBeGreaterThan(5);
    for (const body of rules)
      expect(body).not.toMatch(/background: var\(--color-text/);
  });

  it("shows no check circles", () => {
    expect(editor()).not.toContain("M6 12.5l4 4 8-9");
    expect(editor()).not.toContain('content: " ✓"');
  });

  it("marks the Write / Stage switch with the bar's orange underline", () => {
    expect(editor()).toMatch(
      /\.ps-modes button\[aria-checked="true"\] \{[^}]*inset 0 -2px var\(--ps-accent\)/,
    );
  });

  it("outlines chosen pills, cards and choices in orange with a soft halo", () => {
    for (const selector of [
      ".ps-menu__stage",
      ".ps-sets button",
      ".ps-details button",
      ".ps-screen__card",
      ".ps-insp__choice button",
    ])
      expect(editor()).toContain(
        `${selector}[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }`,
      );
    expect(editor()).toContain(
      '.ps-film button[aria-current="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }',
    );
  });
});

describe("Controls, in the editor", () => {
  it("draws its fields as the one field", () => {
    const html = editor();
    for (const field of [
      /<textarea class="ps-field" data-starter-ask/,
      /<textarea class="ps-field" rows="2"[^>]*Your talk in a sentence/,
      /<input class="ps-field" type="email"/,
      /<input class="ps-field" type="text"[^>]*Describe what to draw/,
    ])
      expect(html).toMatch(field);
  });

  it("uses the shared corners: 10px for controls, 14px for cards, 22px for sheets", () => {
    const html = editor();
    expect(html).toContain(
      "--ps-r-control: 10px; --ps-r-card: 14px; --ps-r-sheet: 22px;",
    );
    expect(html).toContain(
      "border-radius: var(--ps-r-sheet) var(--ps-r-sheet) 0 0;",
    );
    expect(html).not.toContain("border-radius: 1.15rem");
  });

  it("keeps mono for the outline and screen numbers only", () => {
    const mono = [
      ...editor().matchAll(/([^{}]*)\{[^}]*var\(--font-mono[^}]*\}/g),
    ]
      .map(([, selector]) => (selector ?? "").trim())
      .filter((selector) => selector !== ":root");
    for (const selector of mono)
      expect(selector).toMatch(
        /ps-num|ps-film__name b|ps-editor__write|ps-editor__mirror|ps-editor__how code|ps-editor__words|ps-words|ps-hl|textarea|ps-code|\.ps-poster|paperstage/,
      );
  });
});

describe("Targets, on a touch screen", () => {
  const coarse = (css: string): string =>
    /@media \(pointer: coarse\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";

  it("gives every button, icon and pill of the paper 44px", () => {
    const rules = coarse(PAPER_CSS);
    expect(rules).toContain(
      ".ps-btn, .ps-btn--sm, .ps-pill { height: 2.75rem; }",
    );
    expect(rules).toContain(".ps-icon { width: 2.75rem; height: 2.75rem; }");
  });

  it("gives the editor's own small controls 44px", () => {
    const rules = coarse(
      editor().slice(
        editor().indexOf("On a touch screen every control takes a finger"),
      ),
    );
    for (const control of [
      ".ps-step__go",
      ".ps-modes button",
      ".ps-menu__stage",
      ".ps-menu__paper",
      ".ps-where__toggle",
      ".ps-sets button",
    ])
      expect(rules).toContain(control);
  });
});

describe("Motion, in the editor", () => {
  it("lets a sheet stand still for a visitor who asks for less motion", () => {
    const html = editor();
    const reduced =
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(
        html,
      )?.[1] ?? "";
    expect(reduced).toContain(
      ".ps-editor__frame :is(.ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector) { animation: none; }",
    );
  });
});

describe("small things in the editor", () => {
  it("rings the outline's field when it has the focus", () => {
    expect(editor()).toMatch(
      /\.ps-editor__write textarea:focus-visible \{[^}]*outline: 2px solid/,
    );
  });

  it("brings a drawing's notice into view in the pictures sheet", () => {
    const note = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf("const note = (say) =>"),
    );
    expect(note.slice(0, 400)).toContain(
      'scrollIntoView({ block: "nearest" })',
    );
  });
});

describe("a popover on a wide screen", () => {
  it("ends above the bottom of the screen however much it grows, and scrolls", () => {
    expect(editor()).toContain(
      "max-height: calc(100% - var(--ps-pop-y, 5rem) - 1rem)",
    );
  });
});
