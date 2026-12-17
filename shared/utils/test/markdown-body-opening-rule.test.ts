import { describe, expect, test } from "bun:test";
import {
  generateMarkdown,
  markdownBody,
  mergeMarkdownFrontmatter,
  parseMarkdown,
  readMarkdownFrontmatter,
} from "../src/markdown-frontmatter";

/** Bodies that open with a horizontal rule: a body is a body. */
const bodies: [string, string][] = [
  ["text between two rules", "---\nSome intro\n---\n\n# Title\n\nRest."],
  [
    "fields between two rules",
    "---\nstatus: published\nvisibility: private\n---\nRest.",
  ],
  ["a lone opening rule", "---\nSome intro\n\n# Title: one\n\nRest."],
  ["only a rule", "---"],
  ["two rules in a row", "---\n---\nRest."],
  ["a rule with a word after it", "---js\nRest.\n---\nMore."],
];

describe.each(bodies)("a body that opens with a rule: %s", (_, body) => {
  test("is written whole under the header, which states only its own fields", () => {
    const written = generateMarkdown({ title: "T" }, body);
    expect(written).toBe(`---\ntitle: T\n---\n${body}\n`);
    expect(readMarkdownFrontmatter(written)).toEqual({
      data: { title: "T" },
      content: `${body}\n`,
      language: "yaml",
    });
    expect(parseMarkdown(written)).toEqual({
      frontmatter: { title: "T" },
      content: body,
    });
  });

  test("is written under an empty header when the document states no field", () => {
    const written = generateMarkdown({}, body);
    expect(written).toBe(`---\n{}\n---\n${body}\n`);
    expect(parseMarkdown(written)).toEqual({ frontmatter: {}, content: body });
  });

  test("is the body every reader of the document finds", () => {
    for (const fields of [{ title: "T" }, {}]) {
      const written = generateMarkdown(fields, body);
      expect(markdownBody(written)).toBe(`${body}\n`);
      expect(markdownBody(written, { trim: true, keepEmptyBlock: true })).toBe(
        body,
      );
    }
  });

  test("is written again from what was read, byte for byte", () => {
    const written = generateMarkdown({ title: "T" }, body);
    const read = readMarkdownFrontmatter(written);
    expect(generateMarkdown({ title: "T" }, read.content)).toBe(written);
  });
});

describe("text handed in as either a body or a whole document", () => {
  test("a block that states no fields is body text, not a header", () => {
    for (const text of [
      "---\nSome intro\n---\n\n# Title",
      "---\n- one\n- two\n---\nRest.",
      "---\n42\n---\nRest.",
      "---\nSome intro\n\n# Title: one",
      "---\ntitle: Unclosed",
      "---",
      "---\n",
    ]) {
      expect(readMarkdownFrontmatter(text)).toEqual({
        data: {},
        content: text,
        language: "yaml",
      });
      expect(parseMarkdown(text)).toEqual({
        frontmatter: {},
        content: text.trim(),
      });
    }
  });

  test("a stored document keeps the body under its header whole", () => {
    expect(
      readMarkdownFrontmatter("---\ntitle: x\n---\n---\nintro\n---\nrest"),
    ).toEqual({
      data: { title: "x" },
      content: "---\nintro\n---\nrest",
      language: "yaml",
    });
    expect(
      readMarkdownFrontmatter("---\n{}\n---\n---\nkey: value\n---\nrest"),
    ).toEqual({
      data: {},
      content: "---\nkey: value\n---\nrest",
      language: "yaml",
    });
  });

  test("fields are laid over a whole document's own header", () => {
    expect(
      mergeMarkdownFrontmatter(
        { title: "New" },
        "---\ntitle: Old\ncustom: kept\n---\n---\nintro\n---\nBody",
      ),
    ).toBe("---\ntitle: New\ncustom: kept\n---\n---\nintro\n---\nBody\n");
    expect(
      mergeMarkdownFrontmatter({ title: "New" }, "---\nintro\n---\nBody"),
    ).toBe("---\ntitle: New\n---\n---\nintro\n---\nBody\n");
  });
});
