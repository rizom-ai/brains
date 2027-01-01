import { HEAD_ZONE, romanValue, type Page } from "./archive-ocr-scan";
import { NUMBERED_SUBSECTION } from "./archive-ocr-headings";

/** A head carrying its page's number may stand this low, where the scan sets the page lower. */
const LOW_HEAD_ZONE = 0.12;
/** The first few lines can include scan noise above the running head. */
const HEAD_LINES = 3;

/**
 * A page number opening or closing the line, past a scrap of OCR noise, or
 * standing alone, between dashes at most.
 */
const RUNNING_HEAD =
  /^(?:\S{1,2}\s+)?(\d+)\s+\S.*$|^.*\S\s+(\d+)(?:\s+\S{1,2})?$|^[—–-]?\s*(\d+)\s*[—–-]?$/;

/** The page number a line carries as a running head, if it reads as one. */
function headNumber(text: string): number | null {
  // The OCR reads a 1 in a page number as a dotless i, and may set a digit
  // of it in superscript.
  const match = RUNNING_HEAD.exec(
    text
      .replace(/(?<=\d)ı|ı(?=\d)/g, "1")
      .replace(/(?<=\d)[⁰¹²³⁴⁵⁶⁷⁸⁹]/gu, (digit) =>
        String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(digit)),
      ),
  );
  const number = match?.[1] ?? match?.[2] ?? match?.[3];
  return number === undefined ? null : Number(number);
}

/** A line as wide as this share of the page is the text's, not a head. */
const TEXT_LINE_WIDTH = 0.6;

/**
 * The page's running head that carries its page number, and where it stands.
 * On a page whose number the scan states, a line of text as wide as the page
 * that opens with another number is the text's: Um 7 Uhr wurde …
 */
export function numberedHead(
  page: Page,
): { index: number; number: number } | null {
  return page.lines.reduce<{ index: number; number: number } | null>(
    (found, line, index) => {
      if (found || index >= HEAD_LINES || line.y > page.height * HEAD_ZONE) {
        return found;
      }
      const number = headNumber(line.text);
      const text =
        page.pageno !== null &&
        number !== page.pageno &&
        line.width > page.width * TEXT_LINE_WIDTH;
      return number === null || text ? null : { index, number };
    },
    null,
  );
}

/**
 * Where a running head stands that the scan set below the head zone, or -1:
 * a first line carrying the page's own number, which the text's never does.
 */
export function lowHeadIndex(page: Page, number: number | null): number {
  if (number === null) return -1;
  return page.lines.findIndex(
    (line, index) =>
      index < HEAD_LINES &&
      line.y <= page.height * LOW_HEAD_ZONE &&
      headNumber(line.text) === number,
  );
}

/** A front-matter head: a roman page number at its start or end. */
const ROMAN_HEAD = /^([IVXL]+)\s+\S.*$|^.*\S\s+([IVXL]+)$/;
/** A body page's head, its arabic number misread as roman at its end: der Starre nach Little. I */
const ROMAN_TAIL = /^.*\S\s+([IVXL]+)$/;
/** A roman page number alone, which only the front matter's head is. */
const LONE_ROMAN_HEAD = /^[—–-]?\s*([IVXL]+)\s*[—–-]?$/;

/**
 * The roman page number of a front-matter page's running head. A body page
 * shows one only where the OCR misread its number, at the end of its first
 * line; a line there that opens with I is text: I wish to expound.
 */
export function romanHead(
  page: Page,
  front = false,
): { index: number; number: number } | null {
  return page.lines.reduce<{ index: number; number: number } | null>(
    (found, line, index) => {
      if (found || index >= HEAD_LINES || line.y > page.height * HEAD_ZONE) {
        return found;
      }
      if (!front && index > 0) return null;
      const match = front
        ? (ROMAN_HEAD.exec(line.text) ?? LONE_ROMAN_HEAD.exec(line.text))
        : ROMAN_TAIL.exec(line.text);
      const numeral = match?.[1] ?? match?.[2];
      return numeral === undefined
        ? null
        : { index, number: romanValue(numeral) };
    },
    null,
  );
}

/**
 * The offset from scan leaf to roman page in the front matter, the one most
 * of its roman heads agree on, or null where there are none.
 */
export function romanOffset(pages: Page[]): number | null {
  const counts = pages.reduce<Map<number, number>>((tally, page) => {
    const head = romanHead(page, true);
    if (!head) return tally;
    const offset = head.number - page.leaf;
    return tally.set(offset, (tally.get(offset) ?? 0) + 1);
  }, new Map());
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function runningHeadNumber(page: Page): number | null {
  return page.pageno ?? numberedHead(page)?.number ?? null;
}

/** Words of a running head, by which a head that lost its number is known. */
export function headWords(text: string): string[] {
  return (text.match(/\p{L}{4,}/gu) ?? []).map((word) => word.toLowerCase());
}

/** A head shares this share of its words with a numbered head. */
const HEAD_LIKENESS = 0.6;

/**
 * Where the running head stands on a page, or -1: the line with the page
 * number, or else a line in the head zone worded like a numbered head of the
 * volume, whose number the OCR lost.
 */
export function runningHeadIndex(
  page: Page,
  heads: Array<Set<string>>,
  front = false,
): number {
  const numbered = numberedHead(page) ?? romanHead(page, front);
  // The OCR may read a head as two lines, its number above its title; the
  // head ends with the later of them. A numbered section's heading below the
  // numbered head shares the head's words, not its place.
  const titled = titledHeadIndex(page, heads);
  const sectionBelow =
    numbered !== null &&
    titled > numbered.index &&
    NUMBERED_SUBSECTION.test(page.lines[titled]?.text ?? "");
  return Math.max(numbered?.index ?? -1, sectionBelow ? -1 : titled);
}

/** The line that reads as one of the volume's running titles, if any. */
function titledHeadIndex(page: Page, heads: Array<Set<string>>): number {
  return page.lines.findIndex((line, index) => {
    if (index >= HEAD_LINES || line.y > page.height * HEAD_ZONE) return false;
    const words = headWords(line.text);
    return (
      words.length >= 2 &&
      heads.some(
        (head) =>
          words.filter((word) => head.has(word)).length / words.length >=
          HEAD_LIKENESS,
      )
    );
  });
}

/** What numbering a scan leaf needs: its running head's number, if any, and how much it reads. */
export interface LeafReading {
  leaf: number;
  head: number | null;
  /** The scan states the page's number, which needs no other head to agree. */
  stated?: boolean;
  /** Words of running text; a plate's picture reads as next to none. */
  words: number;
  /** Scanned across: a folded table's part or a plate set sideways, no page. */
  across?: boolean;
}

const CONFIRM_LEAVES = 4;
const MISSING_LEAVES = 2;
const PLATE_LEAVES = 8;
const PLATE_WORDS = 10;

interface Anchor {
  leaf: number;
  offset: number;
  confirmed: boolean;
}

/** Confirm nearby pairs by distance in scan leaves, not array positions: a rescan can be omitted. */
function confirmedHeads(readings: readonly LeafReading[]): Anchor[] {
  const heads: Anchor[] = [];
  for (const { leaf, head, stated } of readings) {
    if (head !== null)
      heads.push({ leaf, offset: head - leaf, confirmed: stated === true });
  }
  // Only adjacent heads of the same offset need comparing. Keep the original
  // reading order for the runs, even if a scan's leaf IDs are out of order.
  const previous = new Map<number, Anchor>();
  const byLeaf = heads
    .filter((head) => Number.isFinite(head.leaf))
    .sort((a, b) => a.leaf - b.leaf);
  for (const head of byLeaf) {
    const other = previous.get(head.offset);
    if (other && head.leaf - other.leaf <= CONFIRM_LEAVES) {
      other.confirmed = true;
      head.confirmed = true;
    }
    previous.set(head.offset, head);
  }
  return heads.filter((head) => head.confirmed);
}

/** Consecutive heads with the same page-to-leaf offset. */
interface Run {
  first: Anchor;
  last: Anchor;
  length: number;
  minimumLeaf: number;
}

function runsOf(anchors: Anchor[]): Run[] {
  const runs: Run[] = [];
  for (const anchor of anchors) {
    const run = runs.at(-1);
    if (run?.first.offset === anchor.offset) {
      run.last = anchor;
      run.length++;
      run.minimumLeaf = Math.min(run.minimumLeaf, anchor.leaf);
    } else {
      runs.push({
        first: anchor,
        last: anchor,
        length: 1,
        minimumLeaf: anchor.leaf,
      });
    }
  }
  return runs;
}

/** Missing leaves raise the offset. A large drop needs evidence of plates or folded tables. */
function follows(before: Run, after: Run, plates: LeafReading[]): boolean {
  const drop = before.last.offset - after.first.offset;
  if (drop < -MISSING_LEAVES) return false;
  if (drop <= PLATE_LEAVES) return true;
  let count = 0;
  for (const plate of plates) {
    if (plate.leaf > before.last.leaf && plate.leaf < after.first.leaf) {
      count++;
      if (count >= drop) return true;
    }
  }
  return false;
}

interface Chain {
  run: Run;
  weight: number;
  before?: Chain;
}

/** Keep the most heads consistent with missing leaves and plates. Break ties in reading order. */
function withoutMisreadRuns(readings: readonly LeafReading[]): Run[] {
  const plates = readings.filter(
    (reading) => reading.across === true || reading.words < PLATE_WORDS,
  );
  const chains: Chain[] = [];
  let longest: Chain | undefined;
  for (const run of runsOf(confirmedHeads(readings))) {
    let best: Chain = { run, weight: run.length };
    for (const before of chains) {
      const weight = before.weight + run.length;
      if (weight > best.weight && follows(before.run, run, plates)) {
        best = { run, weight, before };
      }
    }
    chains.push(best);
    if (!longest || best.weight > longest.weight) longest = best;
  }
  const kept: Run[] = [];
  for (let chain = longest; chain; chain = chain.before) kept.push(chain.run);
  return kept.reverse();
}

/**
 * Between offsets, plates take the leaves scanned across, then those that
 * read least. Ties go to later leaves: a page's blank back stays beside it.
 */
function numberGap(
  from: Anchor,
  to: Anchor,
  readings: readonly LeafReading[],
): Array<[number, number | null]> {
  const gap = readings.filter(
    (reading) => reading.leaf > from.leaf && reading.leaf < to.leaf,
  );
  const pages = to.leaf + to.offset - (from.leaf + from.offset) - 1;
  // A leaf left out as a rescan of a page holds no plate.
  const plateCount = Math.max(0, gap.length - pages);
  const plates = new Set(
    [...gap]
      .sort(
        (a, b) =>
          Number(b.across === true) - Number(a.across === true) ||
          a.words - b.words ||
          b.leaf - a.leaf,
      )
      .slice(0, plateCount)
      .map((reading) => reading.leaf),
  );
  let next = from.leaf + from.offset + 1;
  return gap.map(({ leaf }) => [leaf, plates.has(leaf) ? null : next++]);
}

/** Printed page numbers by scan leaf. A stated page number always wins, even across different issues. */
export function printedPageNumbers(
  readings: readonly LeafReading[],
): Map<number, number | null> {
  const runs = withoutMisreadRuns(readings);
  const first = runs[0];
  if (!first) return new Map(readings.map(({ leaf }) => [leaf, null]));

  const gaps = new Map<number, number | null>();
  for (const [index, run] of runs.entries()) {
    const before = runs[index - 1];
    if (!before || before.last.offset === run.first.offset) continue;
    for (const [leaf, page] of numberGap(before.last, run.first, readings))
      gaps.set(leaf, page);
  }
  // Find the last applicable offset once per leaf, not the last matching
  // head among potentially thousands of heads with the same offset.
  const latestFirst = runs.reverse();
  return new Map(
    readings.map(({ leaf, head, stated }): [number, number | null] => {
      if (stated && head !== null) return [leaf, head];
      const gapPage = gaps.get(leaf);
      if (gapPage !== undefined) return [leaf, gapPage];
      const run =
        latestFirst.find((candidate) => candidate.minimumLeaf <= leaf) ?? first;
      return [leaf, leaf + run.first.offset];
    }),
  );
}

/** A running head numbering both columns of its page: 723 HYPNOSE. 724. */
const COLUMN_HEAD = /^(?:\S{1,2}\s+)?(\d+)\s+\S.*\S\s+(\d+)(?:\s+\S{1,2})?$/u;

/**
 * Printed numbers by leaf, in a volume that numbers its columns, two to a
 * page, as a lexicon does: a page is numbered by its first column. Where
 * most numbered heads number two columns, the pages are numbered in pairs
 * of columns and each named by the first; else as their heads number them.
 */
export function numberedColumns(
  pages: Page[],
  readings: LeafReading[],
): Map<number, number | null> {
  // The OCR may read the head as one line or as its numbers and its title
  // apart.
  const firsts = pages.flatMap((page) => {
    const numbers = page.lines
      .slice(0, HEAD_LINES)
      .filter((line) => line.y <= page.height * HEAD_ZONE)
      .flatMap((line) => {
        const both = COLUMN_HEAD.exec(line.text);
        if (both) return [Number(both[1]), Number(both[2])];
        const number = headNumber(line.text);
        return number === null ? [] : [number];
      });
    const first = numbers.find((number) => numbers.includes(number + 1));
    return first === undefined ? [] : [first];
  });
  const numbered = readings.filter((reading) => reading.head !== null);
  if (firsts.length < COLUMN_HEADS || firsts.length * 2 < numbered.length) {
    return printedPageNumbers(readings);
  }
  // The first column's number is odd, or even, throughout.
  const parity =
    firsts.filter((first) => first % 2 === 1).length * 2 >= firsts.length
      ? 1
      : 0;
  const pairs = printedPageNumbers(
    readings.map((reading) => ({
      ...reading,
      head:
        reading.head === null ? null : Math.floor((reading.head - parity) / 2),
    })),
  );
  return new Map(
    [...pairs].map(([leaf, pair]) => [
      leaf,
      pair === null ? null : pair * 2 + parity,
    ]),
  );
}

/** So many heads numbering two columns tell a volume that numbers its columns. */
const COLUMN_HEADS = 3;

/** Words of four or more small letters: running text, not a picture's noise. */
const WORD = /\p{Ll}{4,}/gu;

export function readingOf(page: Page): LeafReading {
  return {
    leaf: page.leaf,
    head: runningHeadNumber(page),
    stated: page.pageno !== null,
    words: page.lines.reduce(
      (sum, line) => sum + (line.text.match(WORD)?.length ?? 0),
      0,
    ),
    across: page.width > page.height,
  };
}
