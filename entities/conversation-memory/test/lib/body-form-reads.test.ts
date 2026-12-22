import { describe, expect, it } from "bun:test";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";
import { buildFallbackExcerpt } from "../../src/lib/excerpt";
import { listItemOf } from "../../src/lib/widgets/list-item";

/**
 * A memory record is read in the body form: its content is its body,
 * whatever it opens with, so no part of it is cut as a header, and a pair
 * of horizontal rules in the middle of the text keeps what lies between.
 * A rule is a break between lines of text, never text itself.
 */
const record = (
  content: string,
): Parameters<typeof buildFallbackExcerpt>[0] => ({
  id: "m1",
  entityType: "decision",
  content,
  contentHash: "hash",
  visibility: "public",
  created: "2026-01-01T00:00:00.000Z",
  updated: "2026-01-01T00:00:00.000Z",
  metadata: {},
});

const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

describe("a memory body with two horizontal rules mid-text", () => {
  it("is excerpted from the text between its rules", () => {
    const body =
      "# Ship on Friday\n\n---\n\nWe agreed to ship.\n\n---\n\nThe end.";
    expect(buildFallbackExcerpt(record(body))).toBe("We agreed to ship.");
  });

  it("is described with the text between its rules", () => {
    const body =
      "# Ship on Friday\n\nWe agreed to ship on Friday\n\n---\n\nwith the release notes\n\n---\n\nand a post.";
    expect(listItemOf({ id: "d1", content: body }, []).description).toBe(
      "We agreed to ship on Friday with the release notes and a post.",
    );
  });
});

describe.each(BODY_OPENING_BLOCK_CASES)(
  "a memory body that opens with %s",
  (_name, body) => {
    const textLines = body
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !RULE.test(line));

    it("is excerpted from its first line of text, none of it cut", () => {
      expect(buildFallbackExcerpt(record(body))).toBe(textLines[0] ?? "");
    });

    it("is described from its first line of text, none of it cut", () => {
      expect(
        listItemOf({ id: "d1", content: body }, []).description,
      ).toStartWith(textLines[0] ?? "");
    });
  },
);
