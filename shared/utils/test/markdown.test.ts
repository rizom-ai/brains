import { describe, it, expect } from "bun:test";
import {
  parseMarkdown,
  firstMarkdownHeading,
  markdownSections,
  rewriteMarkdownLinks,
  generateMarkdown,
  updateFrontmatterField,
} from "../src/markdown";

describe("Markdown Utilities", () => {
  it("rewrites literal link destinations without editing examples, labels or titles", () => {
    const old = "https://example.org/old";
    const page = "https://example.org/new#section";
    const example = `\`${old}\`\n\n\`\`\`md\n[label](${old})\n\`\`\``;
    const text = (url: string): string =>
      `- [**${old}**](${url} "${old}") and <${url}>\n\n[other](${old}#keep) [ref][a]\n\n[a]: <${url}>\n\n${example}`;
    expect(
      rewriteMarkdownLinks(text(old), (url) =>
        url === old ? page : undefined,
      ),
    ).toBe(text(page));
  });

  it("indexes visible heading labels and bounded prose, not code or link targets", () => {
    expect(
      markdownSections(
        '# Heading\n\n## <a name="intro"></a>First `step`\n\n[Source](https://example.org)\n\n```\n## Fake\n```\n\n### Next\n\n' +
          "x".repeat(200),
      ),
    ).toEqual([
      ["First step", "Source"],
      ["Next", "x".repeat(180)],
    ]);
  });
  it("derives a plain title from ATX and Setext headings, not code or HTML", () => {
    expect(
      firstMarkdownHeading(
        "```md\n# Not a title\n```\n\n## My **real** [title](https://example.com)",
      ),
    ).toBe("My real title");
    expect(
      firstMarkdownHeading(
        "<!-- # Hidden -->\n\nA document title\n================",
      ),
    ).toBe("A document title");
    expect(firstMarkdownHeading("A paragraph with no heading")).toBeUndefined();
    expect(firstMarkdownHeading("# First\n\n# Second")).toBe("First");
  });

  it("limits the derived title to headings of one depth when asked", () => {
    expect(
      firstMarkdownHeading("## Section\n\n# The Title", { depth: 1 }),
    ).toBe("The Title");
    expect(
      firstMarkdownHeading("## Only a section", { depth: 1 }),
    ).toBeUndefined();
  });

  describe("parseMarkdown", () => {
    it("should parse markdown with frontmatter", () => {
      const markdown = `---
title: Test Note
tags: [test, example]
---

# Test Note

This is the content.`;

      const result = parseMarkdown(markdown);

      expect(result.frontmatter).toEqual({
        title: "Test Note",
        tags: ["test", "example"],
      });
      expect(result.content).toBe("# Test Note\n\nThis is the content.");
    });

    it("should handle markdown without frontmatter", () => {
      const markdown = `# Just Content

No frontmatter here.`;

      const result = parseMarkdown(markdown);

      expect(result.frontmatter).toEqual({});
      expect(result.content).toBe("# Just Content\n\nNo frontmatter here.");
    });

    it("should handle empty markdown", () => {
      const result = parseMarkdown("");

      expect(result.frontmatter).toEqual({});
      expect(result.content).toBe("");
    });
  });

  describe("generateMarkdown", () => {
    it("should generate markdown with frontmatter", () => {
      const frontmatter = {
        title: "Generated Note",
        tags: ["test"],
        created: "2024-01-01T00:00:00Z",
      };
      const content = "This is the content.";

      const markdown = generateMarkdown(frontmatter, content);

      expect(markdown).toContain("---");
      expect(markdown).toContain("title: Generated Note");
      expect(markdown).toContain("tags:");
      expect(markdown).toContain("  - test");
      expect(markdown).toContain("This is the content.");
    });

    it("should handle empty frontmatter", () => {
      const markdown = generateMarkdown({}, "Just content");

      expect(markdown.trim()).toBe("Just content");
    });
  });

  describe("updateFrontmatterField", () => {
    it("should add a new field to frontmatter", () => {
      const markdown = `---
title: Test
---

Content here`;

      const result = updateFrontmatterField(
        markdown,
        "coverImageId",
        "my-image",
      );
      const parsed = parseMarkdown(result);

      expect(parsed.frontmatter["coverImageId"]).toBe("my-image");
      expect(parsed.frontmatter["title"]).toBe("Test");
      expect(parsed.content).toBe("Content here");
    });

    it("should update an existing field", () => {
      const markdown = `---
title: Test
coverImageId: old-image
---

Content here`;

      const result = updateFrontmatterField(
        markdown,
        "coverImageId",
        "new-image",
      );
      const parsed = parseMarkdown(result);

      expect(parsed.frontmatter["coverImageId"]).toBe("new-image");
    });

    it("should remove field when value is null", () => {
      const markdown = `---
title: Test
coverImageId: some-image
---

Content here`;

      const result = updateFrontmatterField(markdown, "coverImageId", null);
      const parsed = parseMarkdown(result);

      expect(parsed.frontmatter["coverImageId"]).toBeUndefined();
      expect(parsed.frontmatter["title"]).toBe("Test");
    });

    it("should remove field when value is undefined", () => {
      const markdown = `---
title: Test
coverImageId: some-image
---

Content here`;

      const result = updateFrontmatterField(
        markdown,
        "coverImageId",
        undefined,
      );
      const parsed = parseMarkdown(result);

      expect(parsed.frontmatter["coverImageId"]).toBeUndefined();
    });

    it("should handle markdown without frontmatter", () => {
      const markdown = "Just content, no frontmatter";

      const result = updateFrontmatterField(
        markdown,
        "coverImageId",
        "my-image",
      );
      const parsed = parseMarkdown(result);

      expect(parsed.frontmatter["coverImageId"]).toBe("my-image");
      expect(parsed.content).toBe("Just content, no frontmatter");
    });
  });
});
