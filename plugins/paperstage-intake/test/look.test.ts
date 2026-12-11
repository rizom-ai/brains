import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { renderEditor } from "../src/editor";
import { PASTE_FORM } from "../src";

const editor = (): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
  });

/** Every rule for something chosen or current, as the editor's styles write it. */
function selectedRules(html: string): string[] {
  return [
    ...html.matchAll(
      /[^{}]*(?:aria-pressed="true"|aria-current="(?:true|page)")[^{}]*\{([^}]*)\}/g,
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
      /\.ps-modes button\[aria-pressed="true"\] \{[^}]*inset 0 -2px var\(--ps-accent\)/,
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
