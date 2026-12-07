import { describe, expect, test } from "bun:test";
import { rizomAiSite } from "../src/site";
import { FOUNDATION_STYLESHEET_PATH } from "../src/foundation/styles";

const asset = (path: string): string => {
  const css = rizomAiSite.staticAssets?.[path];
  if (typeof css !== "string") throw new Error(`no ${path}`);
  return css;
};

/** The selectors of every rule that sets its words in the given color. */
function wordsIn(css: string, color: string): string[] {
  const rules = css.matchAll(/([^{}]+)\{([^{}]*)\}/g);
  return [...rules]
    .filter(([, , body = ""]) =>
      body
        .split(";")
        .some((declaration) => declaration.trim() === `color: ${color}`),
    )
    .map(([, selector = ""]) =>
      selector.replace(/\/\*[\s\S]*?\*\//g, "").trim(),
    );
}

// In light mode the brass reads at about 3.3:1, too faint for small words;
// those take the accent text. Large type keeps the brass itself.
describe("rizom.ai's small brass words", () => {
  test.each([
    [
      "/styles/story.css",
      [".chapter h1 em,\n.chapter h2 em,\n.chapter .pull em"],
    ],
    ["/styles/writing.css", [".piece a:hover b"]],
    [
      FOUNDATION_STYLESHEET_PATH,
      [".reading__assumptions li::before", ".figures dt"],
    ],
  ])("%s keeps the plain accent only for large type", (path, large) => {
    expect(wordsIn(asset(path), "var(--color-accent)")).toEqual(large);
  });

  test("the story's labels, links and notes take the accent text", () => {
    const small = wordsIn(
      asset("/styles/story.css"),
      "var(--color-accent-text)",
    );
    for (const selector of [
      ".chapter .eyebrow",
      ".chapter .doors-in a",
      ".status",
      ".onward a",
      ".aside a",
      ".asked .asked__by",
    ])
      expect(small).toContain(selector);
  });

  test("a door's words take the accent text unless the door names its own", () => {
    expect(asset("/styles/story.css")).toContain(
      "color: var(--door, var(--color-accent-text));",
    );
    expect(asset("/styles/story.css")).not.toContain(
      "color: var(--door, var(--color-accent));",
    );
  });
});
