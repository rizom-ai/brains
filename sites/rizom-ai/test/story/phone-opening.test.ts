import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// On a phone the Ask field comes before the drawing. When chat opens,
// the drawing moves to a strip at the top of the conversation.
const css = readFileSync(join(import.meta.dir, "../../src/story.css"), "utf8");
const phone = css.split("@media (max-width: 60rem)").slice(1).join("\n");

describe("the story on a phone", () => {
  test("puts the map between the field and suggestions, keeping its slot when the chat borrows it", () => {
    expect(phone).toMatch(/\.story--room \.chapters \{[^}]*display: flex;/);
    expect(phone).toMatch(
      /\.chapters > :is\(\.net-layer, \[data-ask-slot\]\) \{[^}]*order: 1;[^}]*height: var\(--strip-h\);/,
    );
    expect(phone).toMatch(
      /\.ask-starters,\s*\.story--room \.asked \{[^}]*order: 2;/,
    );
    expect(phone).toMatch(
      /\[data-ask-sheet\] \[data-ask-dock\]:has\(\.net-layer\) \{[^}]*position: sticky;/,
    );
    expect(phone).toMatch(
      /\[data-ask-sheet\]:not\(\[data-ask-keyboard\]\):has\(\.net-layer\) \{[^}]*--ask-sheet-inset: var\(--dock-h, var\(--strip-h\)\);/,
    );
  });

  test("gives the drawing's strip about a third of the screen, from one variable", () => {
    expect(phone).toMatch(/\.story \{[^}]*--strip-h: 34svh;/);
    expect(phone).toMatch(
      /\.story--room \{[^}]*--strip-h: clamp\(15rem, 35svh, 18rem\);/,
    );
    expect(phone).toMatch(/\.figure \{[^}]*height: var\(--strip-h\);/);
    expect(phone).toMatch(
      /\.net-layer \{[^}]*height: var\(--dock-h, var\(--strip-h\)\);/,
    );
    expect(phone).toMatch(
      /:has\(\.net-toggle\[aria-expanded="false"\]\) \{[^}]*--dock-h: 4\.5rem;/,
    );
    expect(phone).toMatch(
      /\.net-art \{[^}]*max-width: calc\(\(var\(--strip-h\) - 3\.6rem\) \* 1\.51\);/,
    );
    expect(phone).toMatch(
      /\.chapter \{[^}]*scroll-margin-top: calc\(var\(--bar-height, 4\.6rem\) \+ var\(--strip-h\)\);/,
    );
    expect(phone).not.toContain("42svh");
  });

  test("sets the opening's headline and lede at phone sizes so the box follows on the first screen", () => {
    expect(phone).toMatch(
      /\.chapter--opening h1 \{[^}]*font-size: clamp\(2\.3rem, 9\.5vw, 3\.6rem\);/,
    );
    expect(phone).toMatch(
      /\.chapter--opening \.lede \{[^}]*font-size: 1\.05rem;[^}]*margin-top: 1rem;/,
    );
  });
});
