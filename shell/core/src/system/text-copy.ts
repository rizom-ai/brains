import { markdownBody } from "@brains/utils/markdown-frontmatter";

/** Letters in a row that are compared: enough that two texts seldom share them. */
const RUN_LENGTH = 5;
/** The share of a copy's runs that its original must hold. */
const COPIED_SHARE = 2 / 3;

/** A body's letters and digits: a copy differs in quotes, spacing and markup. */
function letters(markdown: string): string[] {
  return Array.from(
    markdownBody(markdown)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ""),
  );
}

function runs(text: readonly string[]): Set<string> {
  const count = Math.max(1, text.length - RUN_LENGTH + 1);
  return new Set(
    Array.from({ length: count }, (_, start) =>
      text.slice(start, start + RUN_LENGTH).join(""),
    ),
  );
}

/**
 * Whether a text is the original written out again, in full or shortened: a
 * few changed words leave it a copy, and most of a text of its own does not
 * occur in the original.
 */
export function isCopyOf(text: string, original: string): boolean {
  const copied = runs(letters(text));
  const source = runs(letters(original));
  const shared = [...copied].filter((run) => source.has(run)).length;
  return shared >= copied.size * COPIED_SHARE;
}
