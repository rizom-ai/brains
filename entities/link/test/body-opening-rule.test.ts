import { beforeAll, describe, expect, it } from "bun:test";
import type { BaseEntity, EntityAdapter } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createTestEntity } from "@brains/entity-service/test";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { linkMetadataSchema } from "../src/schemas/link";
import { linkMarkdown } from "../src/lib/link-markdown";
import { linkPlugin } from "./link-plugin";

/**
 * A link whose body opens with a horizontal rule: the body is written whole
 * under the link's own header, and read back as it was written.
 */

const HEADER = `---
title: Green Software Foundation
status: published
url: 'https://greensoftware.foundation'
description: A trusted ecosystem for green software
keywords:
  - sustainability
capturedAt: '2025-10-10T00:00:00.000Z'
sourceRef: 'cli:local'
sourceLabel: CLI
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
  "a link body that opens with a rule: %s",
  (name, body) => {
    let adapter: EntityAdapter<BaseEntity>;
    let plain: Partial<BaseEntity>;

    beforeAll(async () => {
      const harness = createPluginHarness();
      await harness.installPlugin(linkPlugin());
      adapter = harness.getEntityRegistry().getAdapter("link");
      plain = adapter.fromMarkdown(`${HEADER}Plain body.\n`);
    });

    function entity(content: string): BaseEntity {
      return createTestEntity("link", {
        content,
        metadata: plain.metadata ?? {},
      });
    }

    it("is encoded as given, under the fields an ordinary body is", () => {
      const metadata = linkMetadataSchema.parse(
        linkMarkdown.decode({
          content: "Plain body.",
          frontmatter: fields(`${HEADER}Plain body.\n`),
        }).metadata,
      );
      const encoded = linkMarkdown.encode?.({ content: body, metadata });
      const plainly = linkMarkdown.encode?.({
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
