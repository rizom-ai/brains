import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";

/** A line that is only a horizontal rule: a break between text, not text. */
export const HORIZONTAL_RULE: RegExp = /^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/;

/**
 * A memory's first line of text. A memory is read as its body, so nothing
 * it opens with is cut as a header: its rules and headings are passed over,
 * and every line of text between them is kept.
 */
export function buildFallbackExcerpt(entity: BaseEntity): string {
  return (
    entity.content
      .split("\n")
      .map((line) => line.trim())
      .find(
        (line) =>
          line.length > 0 &&
          !line.startsWith("#") &&
          !HORIZONTAL_RULE.test(line),
      ) ?? ""
  );
}
