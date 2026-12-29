import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const templates = join(import.meta.dir, "..", "src", "templates");
const css = (name: string): string =>
  readFileSync(join(templates, name), "utf8");

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(source: string, selector: string): string {
  const at = source.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no rule ${selector}`);
  return source.slice(at, source.indexOf("}", at));
}

describe("the accent as small words on guide pages", () => {
  test("follows the docs' accent text", () => {
    expect(rule(css("guide-base.css"), ".guide-page")).toContain(
      "--guide-text: var(--docs-accent-text);",
    );
  });

  test.each([
    ["guide-base.css", ".guide-label"],
    ["guide-page.css", "  .guide-source__becomes"],
    ["guide-page.css", ".guide-door b"],
    ["guide-page.css", ".guide-prose a"],
    ["guide-page.css", ".guide-chip__kicker"],
  ])("%s %s sets its words in it", (file, selector) => {
    expect(rule(css(file), selector)).toContain("color: var(--guide-text);");
  });

  test("the persona on the docs home takes the docs' accent text", () => {
    expect(
      rule(css("guide-sections.css"), ".guide-sections__persona"),
    ).toContain("color: var(--docs-accent-text);");
  });

  // Display headings' accent words and the large stage numerals are large
  // type; bullets and rules are not words. They keep the accent itself.
  test.each([
    ["guide-base.css", ".guide-accent"],
    ["guide-page.css", ".guide-stage__num"],
    ["guide-page.css", ".guide-start li::before"],
  ])("%s %s keeps the accent", (file, selector) => {
    expect(rule(css(file), selector)).toContain("color: var(--guide-light);");
  });
});
