import { describe, expect, test } from "bun:test";
import {
  RefusedTextError,
  unkeptText,
  unkeptTextMessage,
} from "../src/unkept-text";

describe("unkeptText", () => {
  test("names the passage a stored text lacks, and where it stands", () => {
    expect(
      unkeptText(
        "## For\n\nReaders.\n\n## Material\n\nLoose words.\n\n### Notes\n\n- **Where:** here\n",
        "## For\n\nReaders.\n\n## Material\n\n### Notes\n\n- **Where:** here\n",
      ),
    ).toEqual([{ under: ["Material"], text: "Loose words." }]);
  });

  test("counts a word as often as it was written", () => {
    expect(
      unkeptText(
        "## A\n\nTwice.\n\n## B\n\nTwice.",
        "## A\n\nTwice.\n\n## B\n",
      ),
    ).toHaveLength(2);
  });

  test("finds nothing where only markup, spacing, case or order changed", () => {
    expect(
      unkeptText(
        "## for\nOne  two.\n\n1. first\n2. second\n\n\\# three",
        "## For\n\nOne two.\n\n- second\n- first\n\n# three\n",
      ),
    ).toEqual([]);
  });

  test("reads a number the same however it is written", () => {
    expect(unkeptText("- **Value:** 1.50", "- **Value:** 1.5")).toEqual([]);
  });

  test("keeps count of a number a line opens with out of turn", () => {
    expect(unkeptText("1986. A good year.", "- A good year.")).toEqual([
      { under: [], text: "1986. A good year." },
    ]);
  });

  test("names the list item that is missing, not the list", () => {
    expect(
      unkeptText("## To\n\n- one\n- two\n- three", "- one\n- three"),
    ).toEqual([
      { under: [], text: "## To" },
      { under: ["To"], text: "- two" },
    ]);
  });

  test("reads a heading in a code block as code", () => {
    expect(
      unkeptText("## Code\n\n```sh\n# install\n\nrun\n```\n", "## Code\n"),
    ).toEqual([{ under: ["Code"], text: "```sh\n# install\n\nrun\n```" }]);
  });

  test("misses no sign that is no letter", () => {
    expect(unkeptText("Party 🎉", "Party")).toHaveLength(1);
  });
});

describe("unkeptTextMessage", () => {
  test("names the heading and says what its section takes", () => {
    expect(
      unkeptTextMessage(
        { under: ["Material"], text: "Loose words." },
        "“Material” takes a list.",
      ),
    ).toBe(
      "“Loose words.” has no place under “Material”. “Material” takes a list.",
    );
  });

  test("shortens a long passage", () => {
    expect(unkeptTextMessage({ under: [], text: "word ".repeat(40) })).toMatch(
      /^“(word )+word…” has no place above the first heading\.$/u,
    );
  });

  test("says what closes a section, and that a comment is not kept", () => {
    expect(unkeptTextMessage({ under: [], text: "# Big" })).toContain(
      "single #",
    );
    expect(unkeptTextMessage({ under: [], text: "<!-- todo -->" })).toContain(
      "comment",
    );
  });
});

test("an error carries its messages as issues on the body", () => {
  const error = new RefusedTextError(["One.", "Two."]);
  expect(error.message).toBe("One. Two.");
  expect(error.issues.map(({ path, message }) => ({ path, message }))).toEqual([
    { path: ["body"], message: "One." },
    { path: ["body"], message: "Two." },
  ]);
});
