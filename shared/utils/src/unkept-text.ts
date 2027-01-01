import type { z } from "./zod";

/**
 * What a person wrote and a stored document does not hold, word for word:
 * how every write learns that it would drop something, whatever the type
 * does with its text, and how a refusal says so.
 */

/** A passage of a text, and the headings it stands under, outermost first. */
export interface UnkeptText {
  readonly under: readonly string[];
  readonly text: string;
}

/** What a type says of its body, for a write that would drop some of one. */
export interface BodyShape {
  /** What the section under these headings takes, as a sentence. */
  accepts?(under: readonly string[]): string | undefined;
  /**
   * Whether the type's own layout states a passage, as it numbers the
   * headings of a list: it may state it otherwise, and nothing is lost.
   */
  isLayout?(passage: UnkeptText): boolean;
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:[.,]\p{N}+)*|\p{Extended_Pictographic}/gu;
const PLAIN_NUMBER = /^\d+(?:\.\d+)?$/u;
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/u;
const FENCE = /^\s*(?:```|~~~)/u;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/u;
const COMMENT = /^\s*<!--/u;
const COMMENT_END = "-->";
/** What stands before an ordered list's number, and the number. */
const LIST_NUMBER = /^((?:[ \t>]|[-*+](?=[ \t]))*)(\d{1,9})[.)](?=[ \t]|$)/u;

/**
 * A text whose numbered lists are bulleted: a list keeps its order, not its
 * numbers. A number out of turn, such as the year a line
 * opens with, is the author's.
 */
function withoutListNumbers(text: string): string {
  let last = 0;
  return text
    .split("\n")
    .map((line) => {
      const [marker, before = "", digits] = LIST_NUMBER.exec(line) ?? [];
      const number = Number(digits);
      if (
        marker === undefined ||
        (number > 1 && number !== last && number !== last + 1)
      )
        return line;
      last = number;
      return `${before}-${line.slice(marker.length)}`;
    })
    .join("\n");
}

/** A text's words, without case; a number reads the same however written. */
function wordsOf(text: string): string[] {
  const words = text.normalize("NFC").toLowerCase().match(WORD) ?? [];
  return words.map((word) =>
    PLAIN_NUMBER.test(word) ? String(Number(word)) : word,
  );
}

const timesOf = (words: readonly string[]): Map<string, number> =>
  words.reduce(
    (times, word) => times.set(word, (times.get(word) ?? 0) + 1),
    new Map<string, number>(),
  );

/** A text's headings, paragraphs, list items and comments, each where it stands. */
function passagesOf(text: string): UnkeptText[] {
  const passages: { under: string[]; lines: string[] }[] = [];
  let headings: { depth: number; text: string }[] = [];
  let fenced = false;
  /** Whether the line is in a comment an earlier one opened. */
  let commented = false;
  /** Whether the next line goes on with the last passage. */
  let open = false;
  text.split("\n").forEach((line) => {
    if (commented) {
      passages.at(-1)?.lines.push(line);
      commented = !line.includes(COMMENT_END);
      return;
    }
    if (!fenced && COMMENT.test(line)) {
      passages.push({
        under: headings.map((above) => above.text),
        lines: [line],
      });
      commented = !line.includes(COMMENT_END);
      open = false;
      return;
    }
    const fence = FENCE.test(line);
    const heading = fenced || fence ? null : HEADING.exec(line);
    if (heading) {
      const [, marks = "", title = ""] = heading;
      headings = headings.filter(({ depth }) => depth < marks.length);
      passages.push({
        under: headings.map((above) => above.text),
        lines: [line],
      });
      headings = [...headings, { depth: marks.length, text: title }];
      open = false;
      return;
    }
    if (!fenced && line.trim() === "") {
      open = false;
      return;
    }
    const last = passages.at(-1);
    if (last && open && (fenced || (!fence && !LIST_ITEM.test(line))))
      last.lines.push(line);
    else
      passages.push({
        under: headings.map((above) => above.text),
        lines: [line],
      });
    open = !(fenced && fence);
    if (fence) fenced = !fenced;
  });
  return passages.map(({ under, lines }) => ({
    under,
    text: lines.join("\n"),
  }));
}

/**
 * The passages of a written text whose words a stored text does not hold,
 * each word as often as it was written. Every word counts, wherever the
 * stored text keeps it; markup, spacing, the numbers of a list and what
 * `isLayout` names do not.
 */
export function unkeptText(
  written: string,
  stored: string,
  isLayout: (passage: UnkeptText) => boolean = (): boolean => false,
): UnkeptText[] {
  if (stored.includes(written.trim())) return [];
  const authored = (text: string): UnkeptText[] =>
    passagesOf(withoutListNumbers(text)).filter(
      (passage) => !isLayout(passage),
    );
  const said = authored(written);
  const kept = authored(stored).flatMap(({ text }) => wordsOf(text));
  const held = timesOf(kept);
  const lost = new Set(
    [...timesOf(said.flatMap(({ text }) => wordsOf(text)))].flatMap(
      ([word, times]) => (times > (held.get(word) ?? 0) ? [word] : []),
    ),
  );
  const lacking = said.filter(({ text }) =>
    wordsOf(text).some((word) => lost.has(word)),
  );
  // The same word may stand in a passage that was kept: one whose words are
  // all in the stored text together is not where it was lost.
  const together = ` ${kept.join(" ")} `;
  const absent = lacking.filter(
    ({ text }) => !together.includes(` ${wordsOf(text).join(" ")} `),
  );
  const found = absent.length > 0 ? absent : lacking;
  const whole = found.filter(({ text }) =>
    wordsOf(text).every((word) => lost.has(word)),
  );
  return whole.length > 0 ? whole : found;
}

const isComment = ({ text }: UnkeptText): boolean =>
  text.replace(/<!--[\s\S]*?-->/gu, "").trim() === "";

/** A text without the comments on lines of their own. */
export function withoutComments(text: string): string {
  return passagesOf(text)
    .filter(isComment)
    .reduce((rest, comment) => rest.replace(comment.text, ""), text)
    .trim();
}

/**
 * What a file holds beside its text, for whoever keeps it: its comments, and
 * a title above everything else. Editors and people put them there, and no
 * type of fixed sections has a place for them.
 */
export function asidesOf(text: string): (passage: UnkeptText) => boolean {
  const opening = passagesOf(text).find((passage) => !isComment(passage));
  const title = /^ {0,3}#[ \t]/u.test(opening?.text ?? "")
    ? opening?.text
    : undefined;
  return (passage) =>
    isComment(passage) ||
    (passage.under.length === 0 && passage.text === title);
}

const MAX_EXCERPT = 60;

/** A passage in quotes, short enough to find it by. */
export function excerpt(text: string): string {
  const line = text.replace(/\s+/gu, " ").trim();
  return line.length > MAX_EXCERPT
    ? `“${line.slice(0, MAX_EXCERPT).trimEnd()}…”`
    : `“${line}”`;
}

/** What else a person has to know of a passage that has no place. */
function hintFor(text: string): string {
  if (/^ {0,3}#[ \t]/u.test(text))
    return " A heading with a single # closes the section above it; use ### or smaller.";
  return text.trimStart().startsWith("<!--")
    ? " A comment is not kept here."
    : "";
}

/**
 * Why a passage cannot be saved, for the person who wrote it: the text, the
 * heading it stands under, and `accepts`, what that section takes.
 */
export function unkeptTextMessage(
  { under, text }: UnkeptText,
  accepts?: string,
): string {
  const heading = under.at(-1);
  const where =
    heading === undefined ? "above the first heading" : `under “${heading}”`;
  return `${excerpt(text)} has no place ${where}.${accepts === undefined ? "" : ` ${accepts}`}${hintFor(text)}`;
}

/**
 * A text refused as it is written: it does not read as its type's fields, or
 * saving it would drop some of it. Its issues are on the body, where an
 * editor shows them beside the writing.
 */
export class RefusedTextError extends Error {
  public readonly issues: readonly z.core.$ZodIssue[];

  constructor(messages: readonly string[], options?: ErrorOptions) {
    super(messages.join(" "), options);
    this.name = "RefusedTextError";
    this.issues = messages.map((message) => ({
      code: "custom",
      path: ["body"],
      message,
      input: undefined,
    }));
  }
}

/**
 * A record without a field its type needs, because of a text that keeps the
 * field from being read: an invalid record, and what its author can mend.
 */
export class UnreadFieldError extends RefusedTextError {
  constructor(unread: RefusedTextError, missing: unknown) {
    super(
      unread.issues.map(({ message }) => message),
      { cause: missing },
    );
    this.name = "UnreadFieldError";
  }
}
