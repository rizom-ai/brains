import { beforeAll, describe, expect, it } from "bun:test";
import type { BaseEntity, EntityAdapter } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createTestEntity } from "@brains/entity-service/test";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { caseStudyMetadataSchema } from "../src/schemas/case-study";
import { caseStudyMarkdown } from "../src/lib/case-study-markdown";
import { portfolioPlugin } from "./portfolio-plugin";

/**
 * A project whose body opens with a horizontal rule: the body is written whole
 * under the project's own header, and read back as it was written.
 */

const HEADER = `---
title: Test Project
slug: test-project
status: draft
description: A test project description
year: 2024
---
`;

const bodies: [string, string][] = [
  ["text between two rules", "---\nSome intro\n---\n\n# Title\n\nRest."],
  [
    "fields between two rules",
    "---\nstatus: draft\nvisibility: private\n---\nRest.",
  ],
  ["a lone opening rule", "---\nSome intro\n\n# Title: one\n\nRest."],
  ["only a rule", "---"],
];

describe.each(bodies)(
  "a project body that opens with a rule: %s",
  (name, body) => {
    let adapter: EntityAdapter<BaseEntity>;
    let plain: Partial<BaseEntity>;

    beforeAll(async () => {
      const harness = createPluginHarness();
      await harness.installPlugin(portfolioPlugin());
      adapter = harness.getEntityRegistry().getAdapter("case-study");
      plain = adapter.fromMarkdown(`${HEADER}Plain body.\n`);
    });

    function entity(content: string): BaseEntity {
      return createTestEntity("case-study", {
        content,
        metadata: plain.metadata ?? {},
      });
    }

    it("is encoded as given, under the fields an ordinary body is", () => {
      const metadata = caseStudyMetadataSchema.parse(
        caseStudyMarkdown.decode({
          content: "Plain body.",
          frontmatter: fields(`${HEADER}Plain body.\n`),
        }).metadata,
      );
      const encoded = caseStudyMarkdown.encode?.({ content: body, metadata });
      const plainly = caseStudyMarkdown.encode?.({
        content: "Plain body.",
        metadata,
      });
      expect(encoded?.content).toBe(body);
      expect(encoded?.frontmatter).toEqual(plainly?.frontmatter);
      expect(plainly?.frontmatter).toBeDefined();
    });

    it("is read back whole from the document it is stored as", () => {
      const stored = `${HEADER}${body}\n`;
      const decoded = adapter.fromMarkdown(stored);
      expect(decoded.content).toBe(body);
      expect(decoded.metadata).toEqual(plain.metadata);
      // The stored document written back, as an import or an editor writes it.
      const written = adapter.toMarkdown(entity(stored));
      expect(readMarkdownFrontmatter(written).content).toBe(`${body}\n`);
      expect(fields(written)).toEqual(
        fields(adapter.toMarkdown(entity("Plain body."))),
      );
      expect(adapter.fromMarkdown(written)).toEqual(decoded);
    });

    // Handed in bare, a block of fields between two rules is a document's
    // header, as an import or an editor writes one.
    it.if(name !== "fields between two rules")(
      "is written whole when handed in as the body alone",
      () => {
        const written = adapter.toMarkdown(entity(body));
        expect(readMarkdownFrontmatter(written).content).toBe(`${body}\n`);
        expect(fields(written)).toEqual(
          fields(adapter.toMarkdown(entity("Plain body."))),
        );
        const decoded = adapter.fromMarkdown(written);
        expect(decoded.content).toBe(body);
        expect(decoded.metadata).toEqual(plain.metadata);
      },
    );
  },
);

function fields(markdown: string): Record<string, unknown> {
  const { data } = readMarkdownFrontmatter(markdown);
  return typeof data === "object" && data !== null ? { ...data } : {};
}
