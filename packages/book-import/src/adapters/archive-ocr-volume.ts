import { z } from "@brains/utils/zod";
import {
  createSpelling,
  type Spelling,
  type HeadingLevel,
} from "./archive-ocr-headings";
import {
  HEAD_ZONE,
  CENTRE,
  roman,
  romanValue,
  readPages,
  median,
  middleOf,
  type Line,
  type Page,
} from "./archive-ocr-scan";
import {
  numberedHead,
  lowHeadIndex,
  romanHead,
  romanOffset,
  headWords,
  runningHeadIndex,
  numberedColumns,
  readingOf,
} from "./archive-ocr-numbering";
import { normalised } from "./archive-ocr-text";

/** What the manifest says of a heading set in the text's type. */
export interface HeadingOpening {
  /** The numeral the scan lost above the line. */
  numeral?: string | undefined;
  /** Its level: 0 a part, 1 a chapter, 2 its sections, 3 and 4 below them. */
  level?: HeadingLevel | undefined;
  /** Its label as printed, without the stop after it; none where it prints none. */
  label?: string | undefined;
  /** A dictionary article's headword run into its first line, which titles the article; the line stays its text. */
  title?: string | undefined;
}

/** A word the text uses this often is one of its common words. */
const COMMON_USES = 3;

/** A page scanned at another size than the volume's: by half again or more. */
const OTHER_SCALE = 1.5;

/**
 * The volume's pages at one scale: a leaf scanned at another size than most
 * is measured as if scanned at theirs.
 */
function atOneScale(pages: Page[]): Page[] {
  const width = median(pages.map((page) => page.width));
  return pages.map((page) => {
    const factor = width / page.width;
    if (factor < OTHER_SCALE && 1 / factor < OTHER_SCALE) return page;
    const scaled = (value: number): number => Math.round(value * factor);
    return {
      ...page,
      width: scaled(page.width),
      height: scaled(page.height),
      lines: page.lines.map((line) => ({
        ...line,
        x: scaled(line.x),
        y: scaled(line.y),
        bottom: scaled(line.bottom),
        width: scaled(line.width),
        size: line.size * factor,
        ...(line.starts ? { starts: line.starts.map(scaled) } : {}),
        ...(line.wordEnds ? { wordEnds: line.wordEnds.map(scaled) } : {}),
      })),
    };
  });
}

/**
 * The volume's pages without the margin a scan keeps above the type, where
 * even its pages set highest have nothing in their head zone: measured from
 * the top of their lines, their running heads stand where a page's do. A
 * chapter's opening page sets its first line lower; the lowest quarter of
 * the pages' tops passes over them.
 */
function withoutTopMargin(pages: Page[]): Page[] {
  const tops = pages
    .flatMap((page) =>
      page.lines.length > 0
        ? [Math.min(...page.lines.map((line) => line.y)) / page.height]
        : [],
    )
    .sort((a, b) => a - b);
  const top = tops[Math.floor(tops.length / 4)] ?? 0;
  if (top <= HEAD_ZONE) return pages;
  const margin = top - HEAD_ZONE / 2;
  return pages.map((page) => {
    const cut = Math.round(margin * page.height);
    return {
      ...page,
      height: page.height - cut,
      lines: page.lines.map((line) => ({
        ...line,
        y: line.y - cut,
        bottom: line.bottom - cut,
      })),
    };
  });
}

/** What reading a page needs to know about its volume. */
export interface Volume {
  /** Notes set as large as the text, below a rule the OCR leaves unread. */
  spacedNotes?: boolean;
  /** Lines that curve, their starts no sign of an indent. */
  curved?: boolean;
  /** Newspaper articles, each titled above its dateline. */
  datelined?: boolean;
  /** Verse, its stanzas set apart by space. */
  verse?: boolean;
  /** The page's lines that open a heading set in the text's type, by their opening words. */
  headingOpenings?: Array<{ opens: string } & HeadingOpening>;
  /** The lines that open the page's paragraphs, by their opening words, where the manifest names them. */
  paragraphOpenings?: string[];
  /** The lines that open the page's notes, by their opening words, where the manifest names them. */
  noteOpenings?: string[];
  /** The manifest names every note: no line but a named one opens a page's notes. */
  notesNamed?: boolean;
  /** Of the named notes' lines, those that run on the note before rather than open one. */
  noteRunsOn?: string[];
  /** Words of the numbered running heads, which know a head without its number. */
  heads: Array<Set<string>>;
  /** Width of the text column, from the volume's full lines. */
  column: number;
  /** Type size of the text, from the volume's full lines. */
  textSize: number;
  /** The volume's own spelling of its words. */
  spelling: Spelling;
  /** The spelling of its running text alone, without the running heads. */
  textSpelling: Spelling;
  /** The page number printed on each leaf, as the running heads number them. */
  printed: Map<number, number | null>;
  /** The words its text uses often, in small letters. */
  common: Set<string>;
  /** The leaves before its first page: front matter, numbered in roman. */
  frontLeaves: Set<number>;
  /** Whether it sets a chapter's numeral and title on one line, never a numeral alone. */
  numberedTitles: boolean;
}

/** The manifest's word on a heading that opens with this line, if it names one there. */
export function headingOpeningOf(
  line: Line,
  volume: Volume,
): ({ opens: string } & HeadingOpening) | undefined {
  return (volume.headingOpenings ?? []).find(
    (opening) =>
      // Read as the corrections read it, without the scan's stray marks.
      opening.numeral === undefined &&
      normalised(line.text).startsWith(opening.opens),
  );
}

/**
 * Where the page's running head stands, or -1: the scan's noise above it
 * goes with it. A heading the manifest names is no running head, however
 * high the page sets it, nor is any line below it; the head that carries
 * the page's number is one, whatever words it repeats.
 */
function headIndex(page: Page, volume: Volume): number {
  const front = volume.frontLeaves.has(page.leaf);
  const low = lowHeadIndex(page, volume.printed.get(page.leaf) ?? null);
  const head = Math.max(runningHeadIndex(page, volume.heads, front), low);
  const numbered = Math.max(
    numberedHead(page)?.index ?? -1,
    romanHead(page, front)?.index ?? -1,
    low,
  );
  const named = page.lines.findIndex(
    (line, index) =>
      index > numbered && headingOpeningOf(line, volume) !== undefined,
  );
  return named >= 0 ? Math.min(head, named - 1) : head;
}

/** Lines below the running head and the scan's noise above it. */
export function bodyLines(page: Page, volume: Volume): Line[] {
  return page.lines.slice(headIndex(page, volume) + 1);
}

/** A page's running head as the work's titles may read it: its words, and whether a correction set them. */
export interface RunningHead {
  name: string;
  corrected: boolean;
}

/** The running head of a page as read with its corrections, if it has one. */
export function runningHeadOf(page: Page, volume: Volume): RunningHead | null {
  const line = page.lines[headIndex(page, volume)];
  return line === undefined
    ? null
    : {
        name: headName(normalised(line.text)),
        corrected: line.corrected === true,
      };
}

/** The scan leaf a printed page is on. */
export function pageLeaf(hocr: string, printedPage: number | string): number {
  const read = volumeOf(hocr);
  const number = printedNumber(read, printedPage);
  const page = read.pages.find(
    (each) => number !== null && read.printed.get(each.leaf) === number,
  );
  if (!page) throw new Error(`No page ${printedPage}`);
  return page.leaf;
}

/** A page's number as the volume counts it, a roman page of the front matter below 1. */
function printedNumber(read: ReadVolume, page: number | string): number | null {
  if (typeof page === "number") return page;
  return read.front === null
    ? null
    : (read.printed.get(romanValue(page) - read.front) ?? null);
}

/** A page as cited: the front matter's by its roman number. */
function labelOf(read: ReadVolume, number: number, leaf: number): string {
  return number < 1 && read.front !== null
    ? roman(leaf + read.front)
    : String(number);
}

/** The bounds of a work in its volume, and the pages it leaves out. */
interface WorkRange {
  firstPage: number | string;
  lastPage: number | string;
  skipPages?: number[];
}

/** The pages a work spans in its volume, in reading order, each with its number and label. */
export function pagesOfWork(
  read: ReadVolume,
  work: WorkRange,
): Array<{ page: Page; number: number; label: string }> {
  const numberOf = (page: number | string): number => {
    const number = printedNumber(read, page);
    if (number === null) throw new Error(`No page ${page}`);
    return number;
  };
  const first = numberOf(work.firstPage);
  const last = numberOf(work.lastPage);
  return read.pages.flatMap((page) => {
    const number = read.printed.get(page.leaf) ?? null;
    return number !== null &&
      number >= first &&
      number <= last &&
      !(work.skipPages ?? []).includes(number)
      ? [{ page, number, label: labelOf(read, number, page.leaf) }]
      : [];
  });
}

/** A work's printed pages in reading order: the front matter's by their roman numbers. */
export function workPages(
  hocr: string,
  work: WorkRange,
): Array<number | string> {
  return pagesOfWork(volumeOf(hocr), work).map(({ number, label }) =>
    number < 1 ? label : number,
  );
}

/** A chapter's numeral alone is narrower than this share of the page. */
const NUMERAL_WIDTH = 0.1;
/** A numeral set on a line of its own. */
const LONE_NUMERAL = /^[IVXL]+\.?$/u;

/** A running head's words: its page number, scraps and numeral taken off. */
function headName(text: string): string {
  return (
    text
      .replace(/^(?:\S{1,2}\s+)?[\dı]+[.,]?\s+/u, "")
      .replace(/\s+[\dı]+\S{0,2}$/u, "")
      // A roman page number in the front matter, at either end.
      .replace(/^[IVXL]+\s+|\s+[IVXL]+$/u, "")
      .replace(/^[IVXLvxlı1]+[.,]\s*/u, "")
      .replace(/^[A-H][.)]\s+/u, "")
      .trim()
  );
}

/** A volume as read once for all the works it holds. */
interface ReadVolume {
  pages: Page[];
  printed: Map<number, number | null>;
  volume: Volume;
  /** The front matter's roman offset, if it has roman heads. */
  front: number | null;
}

/** A word with a small e set above a letter, as Fraktur models read an umlaut or a speck over it. */
const SMALL_E = /\p{L}+\u0364[\p{L}\u0364]*/gu;
const UMLAUTS: Record<string, string> = {
  a: "ä",
  o: "ö",
  u: "ü",
  A: "Ä",
  O: "Ö",
  U: "Ü",
};

/**
 * The volume's words with a small e above a letter read as the volume spells
 * them elsewhere: an umlaut (naͤmlich), a speck (Gebraͤuchswerth, säͤchsische),
 * or an umlaut the model read as the mark alone (wͤre); a word it spells no
 * such way stays as read.
 */
function withUmlauts(pages: Page[]): Page[] {
  const uses = pages
    .flatMap((page) =>
      page.lines.flatMap(
        (line) => line.text.toLowerCase().match(/\p{L}+/gu) ?? [],
      ),
    )
    .reduce(
      (seen, word) => seen.set(word, (seen.get(word) ?? 0) + 1),
      new Map<string, number>(),
    );
  // Each mark is a speck, or the umlaut of the vowel below it, or after
  // another letter an umlaut of its own; the plain reading comes first.
  const readings = (word: string): string[] => {
    const at = word.indexOf("\u0364");
    if (at < 0) return [word];
    const before = word.slice(0, at);
    const rest = readings(word.slice(at + 1));
    const last = before.slice(-1);
    const heads = [
      before,
      ...(UMLAUTS[last] ? [`${before.slice(0, -1)}${UMLAUTS[last]}`] : []),
      ...(/[äöüÄÖÜ]/u.test(last) || UMLAUTS[last]
        ? []
        : ["ä", "ö", "ü"].map((umlaut) => `${before}${umlaut}`)),
    ];
    return heads.flatMap((head) => rest.map((tail) => `${head}${tail}`));
  };
  const read = (word: string): string => {
    const [best] = readings(word)
      .map((reading) => ({
        reading,
        count: uses.get(reading.toLowerCase()) ?? 0,
      }))
      .filter(({ count }) => count > 0)
      .sort((a, b) => b.count - a.count);
    return best?.reading ?? word;
  };
  return pages.map((page) => ({
    ...page,
    lines: page.lines.map((line) => ({
      ...line,
      text: line.text.replace(SMALL_E, read),
    })),
  }));
}

/** A signature opens so many letters alike on each page it closes. */
const SIGNATURE_LETTERS = 8;
/** A line closes this many pages alike, its sheet number aside, to be the printer's signature. */
const SIGNATURE_PAGES = 3;

/**
 * A signature names the book, author first and a comma after, and ends in
 * the sheet's number or the volume's numeral, a speck the OCR read after
 * it aside.
 */
const SHEET_SIGNATURE =
  /^\p{Lu}[\p{L}-]+, \S.*[ .,](?:\d{1,2}\*?|[IVXivxl]+\.?)(?: \S{1,3})?$/u;

/** A line's letters, in small type, without its figures and marks: a signature's, whatever its sheet. */
function signatureKey(text: string): string {
  if (!SHEET_SIGNATURE.test(text.trim())) return "";
  return (text.toLowerCase().match(/\p{L}/gu) ?? [])
    .join("")
    .slice(0, SIGNATURE_LETTERS);
}

/**
 * The pages without the printer's signature: the line at a sheet's foot
 * naming the book and counting its sheets, which closes several pages
 * alike but for its number.
 */
function withoutSignatures(pages: Page[]): Page[] {
  const lastOf = (page: Page): Line | undefined =>
    page.lines.reduce<Line | undefined>(
      (low, line) => (low === undefined || line.y > low.y ? line : low),
      undefined,
    );
  const counts = pages.reduce((seen, page) => {
    const key = signatureKey(lastOf(page)?.text ?? "");
    return key.length === SIGNATURE_LETTERS
      ? seen.set(key, (seen.get(key) ?? 0) + 1)
      : seen;
  }, new Map<string, number>());
  return pages.map((page) => {
    const last = lastOf(page);
    return last && (counts.get(signatureKey(last.text)) ?? 0) >= SIGNATURE_PAGES
      ? { ...page, lines: page.lines.filter((line) => line !== last) }
      : page;
  });
}

/** A full page holds this many pairs of words in turn at least. */
const RESCAN_PAIRS = 80;
/** A rescan shares this share of its pairs of words with the page it repeats, */
const RESCAN_SHARE = 0.75;
/** and follows it within this many leaves. */
const RESCAN_REACH = 20;

/** A page number read this long tells a page apart; a shorter one may be a longer one misread. */
const TELLING_HEAD = 100;

/**
 * The pages without those the scan holds twice: a full leaf that shares
 * most of its pairs of words with one shortly before it is a rescan, read
 * anew as it is, unless their heads number them apart, as an index's pages
 * alike in their words are.
 */
function withoutRescans(pages: Page[]): Page[] {
  const pairs = pages.map((page) => {
    const words = page.lines.flatMap(
      (line) => line.text.toLowerCase().match(/\p{L}{3,}/gu) ?? [],
    );
    return new Set(words.slice(1).map((word, at) => `${words[at]} ${word}`));
  });
  const heads = pages.map((page) => {
    const number = numberedHead(page)?.number ?? null;
    return number !== null && number >= TELLING_HEAD ? number : null;
  });
  const repeats = (index: number): boolean => {
    const own = pairs[index] ?? new Set<string>();
    if (own.size < RESCAN_PAIRS) return false;
    return pairs
      .slice(Math.max(0, index - RESCAN_REACH), index)
      .some((other, at) => {
        const earlier = Math.max(0, index - RESCAN_REACH) + at;
        const apart =
          heads[index] !== null &&
          heads[earlier] !== null &&
          heads[index] !== heads[earlier];
        return (
          !apart &&
          other.size >= RESCAN_PAIRS &&
          [...own].filter((pair) => other.has(pair)).length >=
            Math.min(own.size, other.size) * RESCAN_SHARE
        );
      });
  };
  return pages.filter((_page, index) => !repeats(index));
}

/**
 * How a volume is read where its scan does not tell: whether it sets its
 * pages in two columns.
 */
const volumeReadingSchema: z.ZodObject<{
  columns: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  columns: z.boolean().optional(),
});

export type VolumeReading = z.input<typeof volumeReadingSchema>;

/** The mark a volume's hOCR carries of how it is read. */
const READING = /^<meta name='volume-reading' content='([^']*)'>\n/u;

/** A volume's hOCR marked with how it is read, which the pages' reading takes from it. */
export function withVolumeReading(
  hocr: string,
  reading: VolumeReading,
): string {
  return reading.columns !== true
    ? hocr
    : `<meta name='volume-reading' content='${JSON.stringify(reading)}'>\n${hocr}`;
}

function readingOfVolume(hocr: string): VolumeReading {
  const mark = READING.exec(hocr)?.[1];
  return mark === undefined ? {} : volumeReadingSchema.parse(JSON.parse(mark));
}

function readVolume(hocr: string): ReadVolume {
  const reading = readingOfVolume(hocr);
  const read = readPages(hocr, reading.columns === true);
  const pages = withoutRescans(
    withoutSignatures(withUmlauts(withoutTopMargin(atOneScale(read)))),
  );
  // A front page the scan's reading states counts, whatever the page holds.
  const stated = read.find((page) => page.frontPageno !== null);
  const printed = numberedColumns(pages, pages.map(readingOf));
  // The leaves before the first page are the front matter.
  const firstLeaf = Math.min(
    ...pages
      .filter((page) => (printed.get(page.leaf) ?? 0) >= 1)
      .map((page) => page.leaf),
  );
  const frontLeaves = new Set(
    pages.filter((page) => page.leaf < firstLeaf).map((page) => page.leaf),
  );
  const headOf = (page: Page): number =>
    Math.max(
      runningHeadIndex(page, heads, frontLeaves.has(page.leaf)),
      lowHeadIndex(page, printed.get(page.leaf) ?? null),
    );
  const fullLines = pages.flatMap((page) =>
    page.lines.filter((line) => line.width > page.width / 2),
  );
  const heads = pages.flatMap((page) => {
    const head = numberedHead(page);
    const line = head ? page.lines[head.index] : undefined;
    return line ? [new Set(headWords(line.text))] : [];
  });
  const spelling = createSpelling(
    pages.flatMap((page) => page.lines.map((line) => line.text)),
  );
  // The text alone spells the words; running heads repeat whatever the OCR
  // made of them.
  const textSpelling = createSpelling(
    pages.flatMap((page) =>
      page.lines.slice(headOf(page) + 1).map((line) => line.text),
    ),
  );
  const uses = pages
    .flatMap((page) =>
      page.lines
        .slice(headOf(page) + 1)
        .flatMap((line) => line.text.toLowerCase().match(/\p{L}{2,}/gu) ?? []),
    )
    .reduce(
      (seen, word) => seen.set(word, (seen.get(word) ?? 0) + 1),
      new Map<string, number>(),
    );
  return {
    pages,
    printed,
    volume: {
      frontLeaves,
      printed,
      // A numeral alone in the body, centred and narrow, opens a chapter; one
      // at the head is a page number, one at the edge the scan's noise, one
      // in the front matter its own.
      numberedTitles: !pages.some(
        (page) =>
          (printed.get(page.leaf) ?? 0) >= 1 &&
          page.lines.some(
            (line) =>
              LONE_NUMERAL.test(line.text) &&
              line.y > page.height * HEAD_ZONE &&
              line.width < page.width * NUMERAL_WIDTH &&
              Math.abs(line.x + line.width / 2 - middleOf(page)) <
                page.width * CENTRE,
          ),
      ),
      common: new Set(
        [...uses]
          .filter(([, count]) => count >= COMMON_USES)
          .map(([word]) => word),
      ),
      heads,
      column: median(fullLines.map((line) => line.width)),
      textSize: median(fullLines.map((line) => line.size)),
      spelling,
      textSpelling,
    },
    // Pages before the first are the front matter, numbered in roman: as
    // the scan's reading states one of them, or as their heads do.
    front:
      stated?.frontPageno == null
        ? romanOffset(pages.filter((page) => frontLeaves.has(page.leaf)))
        : stated.frontPageno - stated.leaf,
  };
}

/** The volume read last: a manifest lists a volume's works one after another. */
const lastRead: { hocr: string | null; volume: ReadVolume | null } = {
  hocr: null,
  volume: null,
};

export function volumeOf(hocr: string): ReadVolume {
  if (lastRead.hocr !== hocr || lastRead.volume === null) {
    lastRead.volume = readVolume(hocr);
    lastRead.hocr = hocr;
  }
  return lastRead.volume;
}
