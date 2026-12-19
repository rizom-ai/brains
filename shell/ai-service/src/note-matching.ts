/**
 * Matching vocabulary shared by local reminder selection and answer-source
 * narrowing. These compare a question or an answer with saved notes; they
 * never rank, filter or rewrite tool output.
 */

/** Verbs that introduce where or when an activity begins, in any supported language. */
export const START_VERBS = "starts?|begins?|begint";

const startVerb = new RegExp(`^(?:${START_VERBS})$`, "u");

/** Whether a single word is one of the {@link START_VERBS}. */
export function isStartVerb(word: string): boolean {
  return startVerb.test(word);
}

function normalized(text: string, separators: RegExp): string {
  return text.toLowerCase().replace(separators, " ").trim();
}

/** Lowercase words and numbers, padded so ` word ` matches whole words only. */
export function comparable(text: string): string {
  return ` ${normalized(text, /[^\p{L}\p{N}]+/gu)} `;
}

/** Like {@link comparable}, unpadded, keeping currency signs: a $5 price is
 * not a match for a 5:20 opening. */
export function literal(text: string): string {
  return normalized(text, /[^\p{L}\p{N}\p{Sc}]+/gu);
}

/** A tiny score difference is weak evidence for preferring a different topic. */
export function closeScores(a: unknown, b: unknown): boolean {
  return (
    typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.01
  );
}

/** Shorter words only identify an activity when they are the subject of
 * its start statement. A passing mention is not enough to break a tie. */
export function distinctive(word: string, next: string | undefined): boolean {
  return word.length >= 8 || (word.length >= 6 && isStartVerb(next ?? ""));
}

/** The original position, not a new ranking. Fall back to the first hit
 * unless exactly one near-tied note names a distinctive subject. */
export function namedNoteIndex(
  hits: readonly {
    entity: { entityType: string | undefined; content?: string | undefined };
    score?: unknown;
  }[],
  question: string,
): number {
  const first = hits[0];
  if (first?.entity.entityType !== "note" || !question) return 0;
  const terms = new Set(
    comparable(question)
      .split(" ")
      .filter((word) => word.length >= 6),
  );
  if (!terms.size) return 0;
  const named = hits.filter(({ entity, score }) => {
    if (
      entity.entityType !== "note" ||
      !entity.content ||
      !closeScores(first.score, score)
    )
      return false;
    const words = comparable(entity.content).split(" ");
    return words.some(
      (word, i) => terms.has(word) && distinctive(word, words[i + 1]),
    );
  });
  const match = named.length === 1 ? named[0] : undefined;
  return match ? hits.indexOf(match) : 0;
}
