import { describe, expect, test } from "bun:test";
import {
  FRONTMATTER_BLOCK,
  addFrontmatterLine,
  generateMarkdown,
  markdownBody,
  mergeMarkdownFrontmatter,
  parseMarkdown,
  readMarkdownFrontmatter,
  rewordedFields,
  updateFrontmatterField,
} from "../src/markdown-frontmatter";
import { fromYaml } from "../src/yaml";

test("uncached frontmatter parsing rejects malformed YAML on every read", () => {
  const content = "---\ninvalid-uncached: [unfinished\n---\n";
  // Every read, including the default mode, must validate malformed data.
  expect(() => parseMarkdown(content)).toThrow();
  expect(() => parseMarkdown(content)).toThrow();
  expect(() => parseMarkdown(content, { cache: false })).toThrow();
  expect(() => parseMarkdown(content, { cache: false })).toThrow();
});

test("uncached parsing does not share nested objects with earlier reads", () => {
  const content = "---\nvalues: [First]\n---\n\nBody\n";
  const first = parseMarkdown(content, { cache: false });
  if (Array.isArray(first.frontmatter["values"]))
    first.frontmatter["values"].push("Changed");
  expect(parseMarkdown(content, { cache: false })).toEqual({
    frontmatter: { values: ["First"] },
    content: "Body",
  });
});

describe("frontmatter data languages", () => {
  test("retains approved numeric semantics, without changing ordinary YAML", () => {
    const result = parseMarkdown(
      "---\noctal: 012\nmodern: 0o12\nclock: 12:34\nfraction: 1:20.5\nleading: 08\nsigned: -.2\nquoted: '012'\n---\nBody",
    );
    expect(result.frontmatter).toEqual({
      octal: 10,
      modern: "0o12",
      clock: 754,
      fraction: 80.5,
      leading: "08",
      signed: "-.2",
      quoted: "012",
    });
    expect(fromYaml("octal: 012")).toEqual({ octal: 12 });
    expect(
      parseMarkdown(generateMarkdown(result.frontmatter, result.content)),
    ).toEqual(result);
  });

  test("retains explicit numeric tags and rejects invalid numeric scalars", () => {
    expect(
      parseMarkdown("---\nv: !!int 012\nf: !!float 1:20.5\n---").frontmatter,
    ).toEqual({ v: 10, f: 80.5 });
    expect(() => parseMarkdown("---\nv: !!int 0o12\n---")).toThrow();
    expect(() => parseMarkdown("---\nv: !!int 08\n---")).toThrow();
  });

  test("supports JSON and YAML aliases while preserving untrimmed reader bodies", () => {
    const content = "  Body\r\n\r\n";
    for (const label of ["json", "yaml", "YAML", "yml"]) {
      expect(
        readMarkdownFrontmatter(
          `---${label}\r\n{"title":"Test"}\r\n---\r\n${content}`,
        ),
      ).toMatchObject({ data: { title: "Test" }, content });
    }
    expect(
      parseMarkdown('---json\n{"title":"Test"}\n---\n Body ').content,
    ).toBe("Body");
  });

  test("rejects executable/unknown headers even for empty blocks", () => {
    for (const label of ["js", "javascript", "JAVASCRIPT", "toml", "json5"]) {
      // Do not invoke or evaluate the removed executable engine.
      expect(() => readMarkdownFrontmatter(`---${label}\n---\nBody`)).toThrow(
        "Unsupported frontmatter language",
      );
      expect(() =>
        mergeMarkdownFrontmatter({ title: "Test" }, `---${label}\n---`),
      ).toThrow("Unsupported frontmatter language");
      // A body is written as text, whatever it opens with.
      expect(generateMarkdown({ title: "Test" }, `---${label}\n---`)).toBe(
        `---\ntitle: Test\n---\n---${label}\n---\n`,
      );
    }
    expect(() =>
      parseMarkdown("---\nv: !!js/function 'not executable data'\n---"),
    ).toThrow();
  });

  test("preserves dates, binary buffers, aliases and explicit null", () => {
    const source =
      "---\ndate: 2026-01-01\nbytes: !!binary SGk=\na: &a [first]\nb: *a\nnothing: null\n---\nBody";
    const parsed = parseMarkdown(source);
    expect(parsed.frontmatter["date"]).toEqual(
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(parsed.frontmatter["bytes"]).toEqual(Buffer.from("Hi"));
    expect(parsed.frontmatter["a"]).toBe(parsed.frontmatter["b"]);
    expect(parsed.frontmatter["nothing"]).toBeNull();
    expect(
      parseMarkdown(generateMarkdown(parsed.frontmatter, parsed.content)),
    ).toEqual(parsed);
  });

  test("default reads do not share nested objects", () => {
    const source = "---\nvalues: [First]\n---\nBody";
    const first = parseMarkdown(source);
    if (Array.isArray(first.frontmatter["values"]))
      first.frontmatter["values"].push("Changed");
    expect(parseMarkdown(source).frontmatter).toEqual({ values: ["First"] });
  });

  test("retains delimiter, BOM, comment and end-of-file behavior", () => {
    expect(
      readMarkdownFrontmatter("\uFEFF---\r\ntitle: Test\r\n---\r\nBody\r\n"),
    ).toMatchObject({ data: { title: "Test" }, content: "Body\r\n" });
    expect(readMarkdownFrontmatter("---\n# comment\n---\nBody").data).toEqual(
      {},
    );
    // A rule nothing closes opens a body.
    expect(readMarkdownFrontmatter("---\ntitle: Test")).toMatchObject({
      data: {},
      content: "---\ntitle: Test",
    });
    expect(readMarkdownFrontmatter("----\nBody").content).toBe("----\nBody");
    expect(
      readMarkdownFrontmatter("before\n---\ntitle: Test\n---").data,
    ).toEqual({});
    expect(readMarkdownFrontmatter("---\ntitle: Test\n---suffix").content).toBe(
      "suffix",
    );
  });

  test("reads a block that states no field as body text", () => {
    expect(readMarkdownFrontmatter("---\nnull\n---")).toMatchObject({
      data: {},
      content: "",
    });
    for (const text of [
      "---\n42\n---",
      "---\nfalse\n---",
      "---\n0\n---",
      "---\n''\n---",
      "---\n.nan\n---",
      "---\n[one, two]\n---",
    ]) {
      expect(readMarkdownFrontmatter(text)).toMatchObject({
        data: {},
        content: text,
      });
      expect(parseMarkdown(text)).toEqual({ frontmatter: {}, content: text });
    }
  });

  test("retains colon-string quoting required by publishing consumers", () => {
    expect(
      generateMarkdown({ platformPostId: "urn:li:share:123" }, "Body"),
    ).toBe("---\nplatformPostId: 'urn:li:share:123'\n---\nBody\n");
    expect(
      parseMarkdown(generateMarkdown({ url: "https://example.com/a" }, "Body"))
        .frontmatter,
    ).toEqual({ url: "https://example.com/a" });
  });

  test("a merge lays fields over a document's own and preserves the body/newline", () => {
    expect(
      mergeMarkdownFrontmatter(
        { title: "New" },
        "---\ntitle: Old\ncustom: kept\n---\n  Body  ",
      ),
    ).toBe("---\ntitle: New\ncustom: kept\n---\n  Body  \n");
    expect(generateMarkdown({}, "")).toBe("\n");
    expect(generateMarkdown({}, "Body\n")).toBe("Body\n");
    expect(
      mergeMarkdownFrontmatter(
        { title: "New" },
        '---json\n{"custom":1}\n---\nBody',
      ),
    ).toBe('---\n{\n  "custom": 1,\n  "title": "New"\n}\n---\nBody\n');
  });

  test("field edits retain unknown data and protected-key own properties", () => {
    const source =
      "---\ntitle: Old\ncustom: {nested: [one]}\n__proto__: {saved: true}\n---\nBody";
    const result = parseMarkdown(
      updateFrontmatterField(source, "title", "New"),
    );
    expect(result.frontmatter["custom"]).toEqual({ nested: ["one"] });
    expect(Object.hasOwn(result.frontmatter, "__proto__")).toBe(true);
    expect(result.frontmatter["__proto__"]).toEqual({ saved: true });
    expect(Object.getPrototypeOf(result.frontmatter)).toBe(Object.prototype);
    expect(result.content).toBe("Body");
  });
});

describe("a header its author wrote", () => {
  const written =
    '---\ntitle: Plan\n\n# The office\nphone: 0612345678\ncode: 01234\nversion: 1.10\nday: 2026-03-04\nquote: "It\'s on"\ntags: [a, b]\nnotes: |\n  one\n\n  # two\n# closing\n---\nBody\n';

  test("keeps the text of every field an edit leaves at its value", () => {
    expect(updateFrontmatterField(written, "title", "Other")).toBe(
      written.replace("title: Plan", "title: Other"),
    );
    expect(mergeMarkdownFrontmatter({ tags: ["a"] }, written)).toBe(
      written.replace("tags: [a, b]", "tags:\n  - a"),
    );
    expect(updateFrontmatterField(written, "code", null)).toBe(
      written.replace("code: 01234\n", ""),
    );
    expect(updateFrontmatterField(written, "added", "01")).toBe(
      written.replace("# closing", "added: '01'\n# closing"),
    );
  });

  test("writes only the fields that keep their text in their author's words", () => {
    expect(
      generateMarkdown({ code: 668, version: 1.1 }, "Body", {
        document: "---\ncode: 01234\nversion: 1.10\n---\n",
        keepsText: (key) => key === "version",
      }),
    ).toBe("---\ncode: 668\nversion: 1.10\n---\nBody\n");
  });

  test("names the fields YAML would write in other words", () => {
    expect([
      ...rewordedFields(
        "---\ncode: 01234\nversion: 1.10\nday: 2026-03-04\nempty:\nbig: 12345678901234567890\n" +
          'url: https://example.org\nquote: "It\'s on"\ntags: [a, 3]\nat: 2026-03-04T10:00:00.000Z\ndone: true\n---\n',
      ),
    ]).toEqual(["code", "version", "day", "empty", "big"]);
    expect(rewordedFields("No header").size).toBe(0);
  });

  test("says what its fields say where its text cannot stand alone", () => {
    const shared = "---\nbase: &b [one]\nsame: *b\ntitle: Plan\n---\nBody\n";
    expect(
      parseMarkdown(updateFrontmatterField(shared, "title", "Other"))
        .frontmatter,
    ).toEqual({ base: ["one"], same: ["one"], title: "Other" });
    expect(
      parseMarkdown(updateFrontmatterField(shared, "base", null)).frontmatter,
    ).toEqual({ same: ["one"], title: "Plan" });
    expect(
      updateFrontmatterField('---\n{"title":"Plan"}\n---\nBody\n', "to", "us"),
    ).toBe("---\ntitle: Plan\nto: us\n---\nBody\n");
  });

  test("is read under blank lines, and the first line of a body keeps its indentation", () => {
    expect(
      readMarkdownFrontmatter("\n  \n---\nvisibility: restricted\n---\nBody"),
    ).toMatchObject({ data: { visibility: "restricted" }, content: "Body" });
    expect(updateFrontmatterField("---\na: 1\n---\n\n    code\n", "a", 2)).toBe(
      "---\na: 2\n---\n    code\n",
    );
    // A body that opens that way is stored under a header of its own.
    const body = "\n---\na: 1\n---\nRest\n";
    expect(readMarkdownFrontmatter(generateMarkdown({}, body))).toMatchObject({
      data: {},
      content: body,
    });
  });
});

describe("markdownBody", () => {
  // [input, body as system_get and system_search read it, body as excerpts,
  // citations, create sources and upload titles read it]
  const cases: [string, string, string][] = [
    ["---\ntitle: A\n---\nThe text.\n", "The text.\n", "The text."],
    ["Just text.", "Just text.", "Just text."],
    ["---\n---\nThe text.\n", "The text.\n", "---\n---\nThe text."],
    ["---\r\n---\r\nThe text.", "The text.", "---\r\n---\r\nThe text."],
    ["---\r\ntitle: A\r\n---\r\nThe text.\r\n", "The text.\r\n", "The text."],
    [
      "  \n---\ntitle: A\n---\nThe text.",
      "  \n---\ntitle: A\n---\nThe text.",
      "---\ntitle: A\n---\nThe text.",
    ],
    [
      "---\ntitle: A\n---\n\n  The text.  \n\n",
      "\n  The text.  \n\n",
      "The text.",
    ],
    ["---\ntitle: A\n--- \t\nThe text.", "The text.", "The text."],
    [
      "---\ntitle: A\nThe text.",
      "---\ntitle: A\nThe text.",
      "---\ntitle: A\nThe text.",
    ],
    ["---\ntitle: A\n---", "", ""],
    ["---\n---\ntitle: A\n---\nThe text.", "The text.", "The text."],
  ];

  test.each(cases)("reads the body of %j", (input, body) => {
    expect(markdownBody(input)).toBe(body);
  });

  test.each(cases)("finds the block of %j", (input, body) => {
    const block = FRONTMATTER_BLOCK.exec(input)?.[0];
    expect(block === undefined ? input : input.slice(block.length)).toBe(body);
  });

  test.each(cases)("reads the trimmed body of %j", (input, _body, trimmed) => {
    expect(markdownBody(input, { trim: true, keepEmptyBlock: true })).toBe(
      trimmed,
    );
  });

  test("group 1 is the text inside the block, undefined for an empty one", () => {
    expect(FRONTMATTER_BLOCK.exec("---\ntitle: A\n---\n")?.[1]).toBe(
      "title: A",
    );
    expect(FRONTMATTER_BLOCK.exec("---\n---\n")?.[1]).toBeUndefined();
  });
});

describe("a field added as one line", () => {
  const add = (markdown: string): string | undefined =>
    addFrontmatterLine(markdown, "visibility", "public");

  test.each([
    [
      "under the last field, every other byte as written",
      '---\ntitle: "Walk"\n\n# when\nstart: 2030-05-07T14:00:00+02:00\n---\n\nBody.',
      '---\ntitle: "Walk"\n\n# when\nstart: 2030-05-07T14:00:00+02:00\nvisibility: public\n---\n\nBody.',
    ],
    [
      "above the comments and blank lines that close the header",
      "---\ntags:\n  - a\n  - b\n\n# the end\n---\nBody.\n",
      "---\ntags:\n  - a\n  - b\nvisibility: public\n\n# the end\n---\nBody.\n",
    ],
    [
      "with the line ending the header has",
      "---\r\ntitle: Walk\r\n---\r\nBody.\n",
      "---\r\ntitle: Walk\r\nvisibility: public\r\n---\r\nBody.\n",
    ],
    [
      "under a byte order mark and blank lines",
      "\uFEFF\n---\ntitle: Walk\n---\nBody.\n",
      "\uFEFF\n---\ntitle: Walk\nvisibility: public\n---\nBody.\n",
    ],
    [
      "in a header that states nothing",
      "---\n---\nBody.\n",
      "---\nvisibility: public\n---\nBody.\n",
    ],
    [
      "under text that only looks like a comment or a rule",
      "---\ntext: |\n  # one\n  ---\n---\nBody.\n",
      "---\ntext: |\n  # one\n  ---\nvisibility: public\n---\nBody.\n",
    ],
    [
      "in a header of its own, for a document without one",
      "\uFEFF# Walk\r\n\r\nBody.",
      "\uFEFF---\r\nvisibility: public\r\n---\r\n# Walk\r\n\r\nBody.",
    ],
    [
      "above a document that opens with a rule",
      "---\nBody.\n---\nMore.\n",
      "---\nvisibility: public\n---\n---\nBody.\n---\nMore.\n",
    ],
  ])("goes %s", (_, before, after) => {
    expect(add(before)).toBe(after);
  });

  test.each([
    ["in braces", "---\n{ title: Walk }\n---\nBody.\n"],
    ["in JSON", '---json\n{ "title": "Walk" }\n---\nBody.\n'],
    ["that states the field", "---\nvisibility:\n---\nBody.\n"],
    ["that ends in kept blank lines", "---\ntext: |+\n  one\n\n\n---\nBody.\n"],
    ["that does not read", "---\ntitle: [\n---\nBody.\n"],
  ])("is refused by a header %s", (_, before) => {
    expect(add(before)).toBeUndefined();
  });
});
