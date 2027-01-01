import {
  CENTRE,
  median,
  middleOf,
  type Line,
  type Page,
} from "./archive-ocr-scan";
import {
  NOTE_START,
  STAR_NOTE_START,
  MARKED_NOTE_START,
  isRule,
  isTableRow,
} from "./archive-ocr-text";
import type { Volume } from "./archive-ocr-volume";
import { NUMBERED_SUBSECTION } from "./archive-ocr-headings";

/** Footnotes are set smaller than the text, at most this share of its size. */
export const NOTE_SIZE = 0.8;
/** The notes below a rule are set smaller than the text, at most this share. */
const FOOT_TEXT_SIZE = 0.9;
/** A first line indented by more than this share of the page opens a paragraph. */
export const INDENT = 0.02;
/** A short heading line occupies less than this share of the text column. */
export const HEADING_WIDTH = 0.9;
/** A title the OCR misread is at most this share of the text column. */
export const TITLE_WIDTH = 0.75;
/** Space around a title, against the space the page's lines leave: more than it. */
const TITLE_LEADING = 1.5;
/** Space above a section's heading, against the page's line height: more than lines leave. */
export const SECTION_SPACE = 0.5;
/** A line the OCR measures this share of the text's size is set as large. */
export const SAME_SIZE = 0.95;
/** The lines either side of a line that tell where the margin runs near it. */
const NEAR_LINES = 8;
/** The lines of a page's upper half that tell the text's size, at least. */
const UPPER_LINES = 5;
/** No rule above the notes stands higher on the page than this share of it. */
const RULE_ZONE = 0.25;
/** A line ending this share of the page short of the right margin ends its paragraph. */
const SHORT_END = 0.1;
/** A line that ends further than this share of the page short of the measure stops short. */
const FULL_END = 0.025;
/** A sentence’s end or a colon, its quotation or bracket closed, specks the OCR read after it. */
const CLAUSE_END = /[.!?:][“”"»)]?[\s*'‘’`·]*$/u;
/** Lines starting further left than this share of the page stand in another column. */
const NEAR_COLUMN = 0.3;

/** The lines below the running head, measured before assigning each its role. */
export interface PageLayout {
  page: Page;
  volume: Volume;
  headless: Line[];
  bodySize: number;
  bodyHeight: number;
  middle: number;
  /** Index in headless where the notes start, or its length if there are none. */
  noteFrom: number;
  /** Lines above the notes. */
  textLines: Line[];
  margin: number;
  rightMargin: number;
  titleSpace: number;
  opensParagraph: (line: Line, index: number) => boolean;
  isBodyLine: (line: Line) => boolean;
  isNamedNote: (line: Line) => boolean;
}

/** Locate the text column, paragraphs and notes on a page below its running head. */
export function measurePage(
  page: Page,
  volume: Volume,
  headless: Line[],
): PageLayout {
  const bodySize = median(headless.map((line) => line.size));
  const bodyHeight = median(headless.map((line) => line.bottom - line.y));
  const middle = middleOf(page);
  // The footnotes open the page's foot: at the rule above them, or at a small
  // line that starts with a note marker. Everything below is notes; measured
  // sizes alone mistake a body line low on a curved page for one.
  // A rule above a line set as large as the text ends a section instead.
  // Notes set as large as the text, below a rule the OCR did not read, stand
  // apart by the space it leaves: full lines below a gap a line high, after
  // a line of text, not a heading's.
  const spacedFoot = (
    line: Line,
    above: Line | undefined,
    below: Line | undefined,
  ): boolean =>
    volume.spacedNotes === true &&
    above !== undefined &&
    line.y - above.bottom > bodyHeight &&
    line.width > volume.column / 2 &&
    !isCentredShort(above) &&
    // A heading below the gap opens a section, not the notes, as does a
    // title run on to a short line centred under it.
    !isCentredShort(line) &&
    !NUMBERED_SUBSECTION.test(line.text) &&
    !(
      below !== undefined &&
      below.x - line.x > page.width * INDENT &&
      Math.abs(below.x + below.width / 2 - (line.x + line.width / 2)) <
        (page.width * CENTRE) / 2 &&
      below.width < volume.column * TITLE_WIDTH
    );
  function isCentredShort(other: Line): boolean {
    return (
      Math.abs(other.x + other.width / 2 - middle) < page.width * CENTRE &&
      other.width < volume.column * HEADING_WIDTH
    );
  }
  // Notes filling most of a page would pass for its text: where the page's
  // lines are as a whole the notes' size against the text of its upper
  // half, the foot is measured against that text.
  const upper = headless.filter(
    (line) => line.y < page.height / 2 && /\p{L}{3}/u.test(line.text),
  );
  const upperSize = median(upper.map((line) => line.size));
  const footSize =
    upper.length >= UPPER_LINES && bodySize < upperSize * FOOT_TEXT_SIZE
      ? upperSize
      : bodySize;
  // Below a rule, notes are set smaller than the text. Long notes may fill
  // more than half the page below their rule, in lines across the text's
  // measure, where a figure's are short, and smaller than the text to the
  // page's foot, where a quotation set small gives way to the text again.
  const notesBelowRule = (rule: Line, index: number): boolean => {
    const rest = headless
      .slice(index + 1)
      .filter((other) => /\p{L}/u.test(other.text));
    const below = rest.find((other) => !isRule(other, footSize));
    return (
      below !== undefined &&
      below.size < footSize * FOOT_TEXT_SIZE &&
      (rule.y > page.height / 2 ||
        (below.width > volume.column / 2 &&
          rest.every((other) => other.size < footSize * SAME_SIZE)))
    );
  };
  // A table's row read from the scan, and a line the manifest names as
  // opening a paragraph, is the text's, never the notes'.
  const isBodyLine = (line: Line): boolean =>
    isTableRow(line) ||
    (volume.paragraphOpenings ?? []).some((opens) =>
      line.text.startsWith(opens),
    );
  const isNamedNote = (line: Line): boolean =>
    (volume.noteOpenings ?? []).some((opens) => line.text.startsWith(opens));
  const footAt = headless.findIndex(
    (line, index) =>
      isNamedNote(line) ||
      (volume.notesNamed !== true &&
        !isBodyLine(line) &&
        line.y > page.height * (isRule(line, footSize) ? RULE_ZONE : 0.5) &&
        (isRule(line, footSize)
          ? notesBelowRule(line, index)
          : // A numbered line set small opens the notes; one only a little
            // smaller than the text does below the space of a rule, more
            // than lines leave, where a list's item is spaced as the text,
            // and the notes run to the page's foot, smaller than the text. A
            // title numbered so is centred, a note nearly the text's size not.
            (NOTE_START.test(line.text) &&
              (line.size < footSize * NOTE_SIZE ||
                (index > 0 &&
                  line.y - (headless[index - 1]?.bottom ?? line.y) >
                    bodyHeight * SECTION_SPACE &&
                  headless
                    .slice(index + 1)
                    .filter((below) => /\p{L}/u.test(below.text))
                    .every((below) => below.size < footSize * SAME_SIZE) &&
                  (line.size < footSize * FOOT_TEXT_SIZE ||
                    (line.size < footSize * SAME_SIZE &&
                      !isCentredShort(line)))))) ||
            // No line of text opens with an asterisk's mark; a note may be
            // set, or measured, as large as the text.
            STAR_NOTE_START.test(line.text) ||
            // Below a line's height of space, a line that opens with a note's
            // mark is a note, though set nearly as large as the text; a title
            // numbered so is centred, and set as large as the text. A note set
            // in from the margin and short of the line may sit as centred.
            (MARKED_NOTE_START.test(line.text) &&
              (!isCentredShort(line) || line.size < footSize * SAME_SIZE) &&
              index > 0 &&
              line.y - (headless[index - 1]?.bottom ?? line.y) > bodyHeight) ||
            spacedFoot(line, headless[index - 1], headless[index + 1]))),
  );
  const noteFrom = footAt < 0 ? headless.length : footAt;
  const textLines = headless.slice(0, noteFrom);
  // Most full lines start at the margin; the lowest quarter of starts finds
  // it, which headings and verse set in from both sides would move.
  const full = textLines.filter((line) => line.width > volume.column / 2);
  const margin =
    [...full.map((line) => line.x)].sort((a, b) => a - b)[
      Math.floor(full.length / 4)
    ] ?? 0;
  // A page scanned askew or curved toward the spine drifts its lines'
  // starts across the page; a paragraph's first line is set in from the
  // lines of text about it, where most start at the margin, a paragraph's
  // last too, and from the page's margin, which a list's hanging lines keep;
  // lines far to its left stand in another column, as text beside a picture
  // does. Glosses in the margin are set smaller.
  const inText = textLines.filter(
    (other) =>
      /\p{L}{3}/u.test(other.text) &&
      !isCentredShort(other) &&
      other.size >= bodySize * NOTE_SIZE,
  );
  const marginNear = (line: Line): number => {
    const at = inText.findIndex((other) => other.y >= line.y);
    const from = Math.max(
      0,
      Math.min(
        (at < 0 ? inText.length : at) - NEAR_LINES,
        inText.length - (2 * NEAR_LINES + 1),
      ),
    );
    const near = inText
      .slice(from, from + 2 * NEAR_LINES + 1)
      .map((other) => other.x)
      .filter((x) => x > line.x - page.width * NEAR_COLUMN)
      .sort((a, b) => a - b);
    return near.length > NEAR_LINES / 2
      ? (near[Math.floor(near.length / 4)] ?? margin)
      : margin;
  };
  // Full lines end at the right margin, an indented first line too.
  const rightMargin = median(full.map((line) => line.x + line.width));
  // The space the page leaves between its lines of text, set close or wide.
  const leading = median(
    full
      .slice(1)
      .map((line, index) => line.y - (full[index]?.bottom ?? line.y))
      .filter((gap) => gap > 0 && gap < bodyHeight),
  );
  // A title stands apart by more space than lines leave, on a page set
  // with wide leading too.
  const titleSpace = Math.max(
    bodyHeight * SECTION_SPACE,
    leading * TITLE_LEADING,
  );
  const opensParagraph = (line: Line, index: number): boolean => {
    const named = volume.paragraphOpenings;
    if (named !== undefined) {
      return named.some((opens) => line.text.startsWith(opens));
    }
    // A stanza opens below more space than its lines leave, however set in.
    if (volume.verse === true) {
      const above = textLines[index - 1];
      return (
        above !== undefined &&
        line.y - above.bottom > bodyHeight * SECTION_SPACE
      );
    }
    // No paragraph opens in lower case but a list's lettered item: such a
    // line runs on the one above, a word it broke or a quotation set in. A
    // small umlaut opening a word may be a capital the Fraktur model read
    // so (über); alone, it is a speck.
    if (
      /^(?![äöü]\p{L})\p{Ll}/u.test(line.text) &&
      !/^\p{Ll}[).]\s/u.test(line.text)
    ) {
      return false;
    }
    // A line set out to the right margin stands in its column, as does one
    // among lines a column's width from the page's margin; verse ends short
    // of it, set in from the page's margin.
    const justified =
      Math.abs(line.x + line.width - rightMargin) < page.width * INDENT;
    const near = marginNear(line);
    const reference =
      justified || near - margin > page.width * NEAR_COLUMN
        ? Math.max(margin, near)
        : margin;
    const above = textLines[index - 1];
    // On a curved scan a paragraph ends with a sentence, or a colon before a
    // quotation, a speck the OCR read after it: below it, a line
    // opens one where the line above stops short or the line is set in.
    if (volume.curved === true && above !== undefined) {
      return (
        CLAUSE_END.test(above.text) &&
        (above.x + above.width < rightMargin - page.width * FULL_END ||
          line.x - reference > page.width * INDENT)
      );
    }
    if (line.x - reference > page.width * INDENT) return true;
    // A paragraph's last line starts at the margin and ends short of the
    // right one; below it, a line set in however little opens the next.
    return (
      justified &&
      above !== undefined &&
      /\p{L}{3}/u.test(above.text) &&
      Math.abs(above.x - reference) < (page.width * INDENT) / 2 &&
      above.x + above.width < rightMargin - page.width * SHORT_END &&
      line.x - above.x > (page.width * INDENT) / 2
    );
  };
  return {
    page,
    volume,
    headless,
    bodySize,
    bodyHeight,
    middle,
    noteFrom,
    textLines,
    margin,
    rightMargin,
    titleSpace,
    opensParagraph,
    isBodyLine,
    isNamedNote,
  };
}
