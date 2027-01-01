import type { BookUnit } from "../render-book";
import { unitsOfSections } from "../sections";
import { closedBrackets } from "./brackets";
import { sharpened, unjoined } from "./run-together";
import { headingOf, retitled, type HeadingLine } from "./archive-ocr-headings";
import { tabled } from "./tables";
import {
  runningHeadOf,
  pageLeaf,
  pagesOfWork,
  volumeOf,
  type HeadingOpening,
  type Volume,
  type RunningHead,
} from "./archive-ocr-volume";
import { median, type Line, type Page } from "./archive-ocr-scan";
import { debarred, normalised } from "./archive-ocr-text";
import { piecesOf, type Piece } from "./archive-ocr-pieces";
import {
  dashing,
  quoting,
  titleOf,
  addHeading,
  addPiece,
  namedByHeads,
  type Block,
  type WorkState,
} from "./archive-ocr-sections";

export { readPages } from "./archive-ocr-scan";
export { printedPageNumbers, type LeafReading } from "./archive-ocr-numbering";
export { normalised } from "./archive-ocr-text";
export {
  pageLeaf,
  workPages,
  withVolumeReading,
  type VolumeReading,
} from "./archive-ocr-volume";

/** A misread line fixed: on a printed page, its text from, as the reader reads it, to the right one. */
export interface OcrCorrection {
  page: number | string;
  from: string;
  to: string;
}

/** A scan's page image, listed alone or with its printed number. */
export function scanPageUrl(page: string | { url: string }): string {
  return typeof page === "string" ? page : page.url;
}

/** A work inside a scanned volume, by its printed pages. */
export interface ArchiveOcrWork {
  /** The archive.org item, e.g. `freud-1940-gw-13`, or the name of a scan another library holds. */
  item: string;
  /** A scan another library holds: its page images, in the scan's order. */
  scan?: { pages: Array<string | { url: string }> } | undefined;
  /** The work's title, which its opening heading may print. */
  title: string;
  /** How a citation names the volume before its page: GW XIII. */
  citation: string;
  /** A printed page, or a roman page of the front matter. */
  firstPage: number | string;
  lastPage: number | string;
  /** Pages in the range that are not the author's, such as an editors' note. */
  skipPages?: number[];
  /** Sections to leave out by their headings, such as a piece in another language. */
  skipHeadings?: string[];
  /** The number of the work's first chapter, where it goes on from another. */
  firstChapter?: number;
  /** Lines the OCR misread, fixed. */
  corrections?: OcrCorrection[];
  /** Notes not the author's, such as an editor's, by page and opening words. */
  skipNotes?: PageLine[];
  /**
   * Headings set in the text's type, by the line that opens them: one named
   * with its level is that heading, its label as printed or none; otherwise
   * a numbered or lettered one keeps its label, one without opens a chapter
   * numbered by place; a section's numeral the scan lost stands above it.
   */
  headings?: Array<PageLine & HeadingOpening>;
  /**
   * Pages the OCR read too askew to tell paragraphs by their indent: on each,
   * the lines that open one, by their opening words; no other line there
   * opens one.
   */
  paragraphs?: PageLine[];
  /**
   * Pages whose notes the OCR set as the text, too close below it to tell:
   * on each, the lines that open a note, by their opening words; no other
   * line there opens one. A line that runs on the note of the page before,
   * where the reader takes it for text, is named too, as running on.
   */
  notes?: Array<PageLine & { runsOn?: boolean | undefined }>;
  /**
   * An editor's signatures (K.): the notes ending in one are the editor's,
   * and so are paragraphs ending in one, notes the page set as text.
   */
  skipNotesSigned?: string[];
  /**
   * The work is the notes the author set to another's text, as a
   * translator's or an editor's: the text is left out, and each note stands
   * under the passage it is set to.
   */
  notesOnly?: boolean;
  /** Of such notes, only those ending in one of these signatures are the author's. */
  notesSigned?: string[];
  /**
   * The manifest names every note of the work by its opening: a page whose
   * notes it does not name has none.
   */
  notesNamed?: boolean;
  /**
   * The edition sets its notes as large as the text, below a rule the OCR
   * does not read; full lines below a gap in the page's lower half are notes.
   */
  spacedNotes?: boolean;
  /**
   * The scan's lines curve, so their starts tell no indent: a paragraph
   * opens only below a line that ends a sentence, where that line stops
   * short of the measure or the line below it is set in.
   */
  curved?: boolean;
  /** The edition glosses its paragraphs in the margin, which the text leaves out. */
  marginalia?: boolean;
  /**
   * A volume of newspaper articles: each article is titled above its
   * dateline (London, 9. Juni 1854), a series' parts numbered there, and
   * articles stand under topics set in display type.
   */
  datelined?: boolean;
  /**
   * The work is verse: each line of the page stays a line of its own, and a
   * stanza opens below the space it leaves.
   */
  verse?: boolean;
  /**
   * The line the work turns to verse at, to its end, as an essay closes on
   * the poem it argues for: from it each line stays a line.
   */
  verseFrom?: { page: number | string; opens: string } | undefined;
  /**
   * The line its first page opens the work with, where it follows another
   * work's end on that page, as a periodical prints it.
   */
  opensWith?: string | undefined;
  /**
   * The line its last page closes the work with, where another work begins
   * below it on that page.
   */
  closesWith?: string | undefined;
}

/** A line on a printed page, by the words it opens with. */
export interface PageLine {
  page: number | string;
  opens: string;
}

/** A heading's line as printed, for reading a page against its scan. */
function headingLineText(line: HeadingLine): string {
  switch (line.kind) {
    case "chapter":
      return line.numeral;
    case "letter":
      return line.letter;
    case "named":
      return line.label ?? "";
    // Its title is in the lines after it.
    case "article":
      return "";
    default:
      return line.text;
  }
}

/**
 * One printed page's text as the importer reads it, line by line, headings
 * and notes included: what an OCR check holds against the scan.
 */
export function pageText(
  hocr: string,
  printedPage: number | string,
  corrections: OcrCorrection[] = [],
): string {
  const { pages, volume } = volumeOf(hocr);
  const leaf = pageLeaf(hocr, printedPage);
  const page = pages.find((each) => each.leaf === leaf);
  if (!page) throw new Error(`No page ${printedPage}`);
  return readPage(page, volume, corrections, String(printedPage))
    .pieces.flatMap((piece) =>
      piece.kind === "heading"
        ? // A topic's or an article's mark prints nothing of its own.
          piece.lines.map(headingLineText).filter((text) => text !== "")
        : [piece.text],
    )
    .join("\n");
}

/**
 * A page's pieces, their text read as the importer reads it and the page's
 * corrections applied. A correction that finds no text to fix is stale, and
 * the import stops rather than keep a misread it meant to fix.
 */
function correctedPieces(
  pieces: Piece[],
  corrections: OcrCorrection[],
  label: string,
): Piece[] {
  const own = corrections.filter(
    (correction) => String(correction.page) === label,
  );
  const read = pieces.map((piece) =>
    piece.kind === "heading"
      ? piece
      : { ...piece, text: normalised(piece.text) },
  );
  // Each correction fixes one place: the line that is its text, else the
  // first line that holds it.
  const texts = own.reduce<Array<string | null>>(
    (lines, correction) => {
      const exact = lines.indexOf(correction.from);
      const at =
        exact >= 0
          ? exact
          : lines.findIndex((line) => line?.includes(correction.from) ?? false);
      if (at < 0) {
        throw new Error(`No "${correction.from}" on page ${label} to correct`);
      }
      return lines.map((line, index) =>
        index === at && line !== null
          ? line.replace(correction.from, correction.to)
          : line,
      );
    },
    read.map((piece) => (piece.kind === "heading" ? null : piece.text)),
  );
  return read.flatMap((piece, index): Piece[] => {
    if (piece.kind === "heading") return [piece];
    const text = (texts[index] ?? "").trim();
    // A line a correction empties was the scan's noise.
    return text === "" ? [] : [{ ...piece, text }];
  });
}

/** A page's lines with corrections applied, each to one line: its own, else the first holding it. */
function correctedLines(
  page: Page,
  corrections: OcrCorrection[],
  label: string,
): Page {
  if (corrections.length === 0) return page;
  const lines = page.lines.map((line) => normalised(line.text));
  const fixed = corrections.reduce<string[]>((done, correction) => {
    const exact = done.indexOf(correction.from);
    const at =
      exact >= 0
        ? exact
        : done.findIndex((line) => line.includes(correction.from));
    if (at < 0) {
      throw new Error(`No "${correction.from}" on page ${label} to correct`);
    }
    return done.map((line, index) =>
      index === at ? line.replace(correction.from, correction.to) : line,
    );
  }, lines);
  return {
    ...page,
    lines: page.lines.flatMap((line, index) => {
      const text = (fixed[index] ?? "").trim();
      // A line a correction empties was the scan's noise.
      if (text === "") return [];
      if (text === lines[index]) return [line];
      // A correction that gives several lines restores those the OCR lost
      // below this one, each in its share of the line's height.
      const parts = text.split("\n").map((part) => part.trim());
      const height = (line.bottom - line.y) / parts.length;
      return parts.map((part, at) => ({
        ...line,
        y: line.y + at * height,
        bottom: line.y + (at + 1) * height,
        text: part,
        corrected: true,
      }));
    }),
  };
}

/** A page as read: its pieces, and its running head with the corrections that reach it. */
interface ReadPage {
  pieces: Piece[];
  head: RunningHead | null;
}

/**
 * A page read into pieces with its corrections. A correction whose text is
 * a whole line of the scan fixes that line before the page is read, so a
 * misread heading or running head can be set right; any other fixes the
 * text where it holds it, else the scan's line that holds it, else what an
 * earlier correction wrote. A correction that finds nothing to fix is stale.
 */
function readPage(
  page: Page,
  volume: Volume,
  corrections: OcrCorrection[],
  label: string,
): ReadPage {
  const own = corrections.filter(
    (correction) => String(correction.page) === label,
  );
  const lines = page.lines.map((line) => normalised(line.text));
  const whole = own.filter((correction) => lines.includes(correction.from));
  const lined = correctedLines(page, whole, label);
  const rest = own.filter((correction) => !whole.includes(correction));
  const pieces = piecesOf(debarred(lined), volume);
  const texts = pieces.flatMap((piece) =>
    piece.kind === "heading" ? [] : [normalised(piece.text)],
  );
  const scanLines = lined.lines.map((line) => normalised(line.text));
  const inScan = rest.filter(
    (correction) =>
      !texts.some((text) => text.includes(correction.from)) &&
      scanLines.some((line) => line.includes(correction.from)),
  );
  const read =
    inScan.length === 0 ? lined : correctedLines(lined, inScan, label);
  return {
    pieces: correctedPieces(
      inScan.length === 0 ? pieces : piecesOf(debarred(read), volume),
      rest.filter((correction) => !inScan.includes(correction)),
      label,
    ),
    head: runningHeadOf(debarred(read), volume),
  };
}

export interface ArchiveOcrOptions {
  /** Bytes of text per part of a long chapter. */
  entryBytes?: number;
}

/** The lines the manifest names as opening a printed page's paragraphs, if it names any there. */
function paragraphOpeningsOn(
  work: ArchiveOcrWork,
  label: string,
): { paragraphOpenings?: string[] } {
  const named = (work.paragraphs ?? []).filter(
    (line) => String(line.page) === label,
  );
  return named.length === 0
    ? {}
    : { paragraphOpenings: named.map((line) => line.opens) };
}

/** The lines the manifest names as opening a printed page's notes, if it names any there. */
function noteOpeningsOn(
  work: ArchiveOcrWork,
  label: string,
): { noteOpenings?: string[]; noteRunsOn?: string[] } {
  const named = (work.notes ?? []).filter(
    (line) => String(line.page) === label,
  );
  return named.length === 0
    ? {}
    : {
        noteOpenings: named.map((line) => line.opens),
        noteRunsOn: named
          .filter((line) => line.runsOn === true)
          .map((line) => line.opens),
      };
}

/** A work's first page from the line it opens with, if the manifest names one. */
function opened(
  page: Page,
  work: ArchiveOcrWork,
  label: string,
): { page: Page; corrections: OcrCorrection[] } {
  const corrections = work.corrections ?? [];
  const opening = work.opensWith;
  if (opening === undefined) return { page, corrections };
  const own = corrections.filter(
    (correction) => String(correction.page) === label,
  );
  // The page's lines as its corrections leave them, each fixing the first
  // line that holds its text, what an earlier one wrote too: the line the
  // work opens with is read so or as the scan has it, which a correction
  // may set right or leave out, as it does a title the manifest gives.
  const lines = page.lines.map((line) => normalised(line.text));
  const { fixed, touched } = own.reduce<{
    fixed: string[];
    touched: Map<OcrCorrection, number>;
  }>(
    (done, correction) => {
      const line = done.fixed.findIndex((each) =>
        each.includes(correction.from),
      );
      return line < 0
        ? done
        : {
            fixed: done.fixed.map((each, index) =>
              index === line
                ? each.replace(correction.from, correction.to)
                : each,
            ),
            touched: new Map([...done.touched, [correction, line]]),
          };
    },
    { fixed: lines, touched: new Map() },
  );
  const at = fixed.findIndex(
    (line, index) =>
      line.startsWith(opening) || (lines[index] ?? "").startsWith(opening),
  );
  if (at < 0) {
    throw new Error(`No line opening "${opening}" on page ${work.firstPage}`);
  }
  // A correction to a line above the opening fixes a line the work leaves
  // out, unless a line of the work holds its text too.
  const outside = own.filter(
    (correction) =>
      (touched.get(correction) ?? at) < at &&
      !lines.slice(at).some((line) => line.includes(correction.from)),
  );
  return {
    page: { ...page, lines: page.lines.slice(at) },
    corrections: corrections.filter(
      (correction) => !outside.includes(correction),
    ),
  };
}

/** A work's last page up to the line it closes with, if the manifest names one. */
function closed(
  page: Page,
  work: Pick<ArchiveOcrWork, "closesWith" | "lastPage">,
): Page {
  const closing = work.closesWith;
  if (closing === undefined) return page;
  const at = page.lines.findIndex((line) =>
    normalised(line.text).startsWith(closing),
  );
  if (at < 0) {
    throw new Error(
      `No line opening "${closing}" on page ${String(work.lastPage)}`,
    );
  }
  return { ...page, lines: page.lines.slice(0, at + 1) };
}

/** A gloss starts this share of the page's width left of the text column. */
const MARGIN = 0.04;

/**
 * A page without the glosses its edition sets in the margin: the words a
 * line opens with left of the text column, and the lines set wholly there.
 */
function withoutMarginalia(page: Page): Page {
  const column = median(
    page.lines
      .filter((line) => line.width > page.width / 2)
      .map((line) => line.x),
  );
  const edge = column - page.width * MARGIN;
  return {
    ...page,
    lines: page.lines.flatMap((line): Line[] => {
      const words = line.text.split(" ");
      const starts = line.starts ?? [];
      const glossed = starts.findIndex((start) => start >= edge);
      // A line set wholly in the margin is a gloss.
      if (line.x < edge && line.x + line.width <= column && glossed <= 0) {
        return glossed === 0 ? [line] : [];
      }
      // The words the OCR ran on from a gloss into the line.
      if (glossed > 0 && starts.length === words.length) {
        const x = starts[glossed] ?? line.x;
        return [
          {
            ...line,
            x,
            width: line.x + line.width - x,
            text: words.slice(glossed).join(" "),
            starts: starts.slice(glossed),
          },
        ];
      }
      return [line];
    }),
  };
}

/**
 * Parse a work from a scanned volume's hOCR: its parts, chapters and
 * subsections by their headings, paragraphs by first-line indent across
 * pages, the author's footnotes kept as notes. A long section is split at
 * paragraphs into parts, each cited from the page it starts on and carrying
 * the notes of its pages. Running heads, printer's signatures, rules, the
 * scan's noise and pages outside the work are left out.
 */
export function parseArchiveOcrWork(
  hocr: string,
  work: ArchiveOcrWork,
  options: ArchiveOcrOptions = {},
): BookUnit[] {
  const read = volumeOf(hocr);
  const volume = {
    ...read.volume,
    spacedNotes: work.spacedNotes === true,
    notesNamed: work.notesNamed === true,
    curved: work.curved === true,
    datelined: work.datelined === true,
    verse: work.verse === true,
  };
  const { cased } = volume.spelling;
  const pagesRead = pagesOfWork(read, work).map(
    ({ page, number, label }, index, all) => {
      const first =
        index === 0
          ? opened(page, work, label)
          : { page, corrections: work.corrections ?? [] };
      const own = (
        work.marginalia === true
          ? withoutMarginalia
          : (same: Page): Page => same
      )(
        closed(
          first.page,
          index === all.length - 1 ? work : { lastPage: label },
        ),
      );
      return {
        page: own,
        number,
        label,
        read: readPage(
          own,
          {
            ...volume,
            headingOpenings: (work.headings ?? [])
              .filter((heading) => String(heading.page) === label)
              .map(({ opens, numeral, level, label: printed, title }) => ({
                opens,
                ...(numeral === undefined ? {} : { numeral }),
                ...(level === undefined ? {} : { level }),
                ...(printed === undefined ? {} : { label: printed }),
                ...(title === undefined ? {} : { title }),
              })),
            ...paragraphOpeningsOn(work, label),
            ...noteOpeningsOn(work, label),
          },
          first.corrections,
          label,
        ),
      };
    },
  );
  // The running heads as corrected, which a title may stand in for.
  const headsByLeaf = new Map(
    pagesRead.flatMap(
      ({ page, read: { head } }): Array<[number, RunningHead]> =>
        head === null ? [] : [[page.leaf, head]],
    ),
  );
  const { sections } = pagesRead.reduce<WorkState>(
    (state, { page, number, label, read: { pieces } }) =>
      pieces.reduce<WorkState>(
        (done, piece) =>
          piece.kind === "heading"
            ? addHeading(
                done,
                headingOf(piece.lines),
                cased,
                {
                  page: number,
                  leaf: page.leaf,
                  label,
                },
                work.title,
                work.skipHeadings ?? [],
              )
            : ((): WorkState => {
                const turns =
                  done.verse !== true &&
                  piece.kind === "text" &&
                  work.verseFrom !== undefined &&
                  String(work.verseFrom.page) === label &&
                  normalised(piece.text).startsWith(work.verseFrom.opens);
                const verse = done.verse === true || turns;
                return {
                  ...addPiece(
                    done,
                    // The verse opens a stanza of its own.
                    turns ? { ...piece, opens: true } : piece,
                    {
                      page: number,
                      leaf: page.leaf,
                      label,
                    },
                    volume.verse === true || verse,
                  ),
                  verse,
                };
              })(),
        state,
      ),
    {
      sections: [],
      chapters: (work.firstChapter ?? 1) - 1,
      skipping: null,
    },
  );

  const filled = sections.filter((section) => section.paragraphs.length > 0);
  const cite = (start: Block): { citation: string; source: string } => {
    const scanned = work.scan?.pages[start.leaf];
    return {
      citation: `${work.citation}, ${start.label}`,
      source: scanned
        ? scanPageUrl(scanned)
        : `https://archive.org/details/${work.item}/page/n${start.leaf}`,
    };
  };
  const steps = [...new Set(filled.flatMap((section) => section.path))];
  // A title is spelled as the running text spells it, its misread type too.
  const running = filled
    .flatMap((section) => section.paragraphs)
    .flatMap((block) => block.text.toLowerCase().match(/\p{L}+/gu) ?? [])
    .reduce(
      (tally, word) => tally.set(word, (tally.get(word) ?? 0) + 1),
      new Map<string, number>(),
    );
  const uses = (word: string): number => running.get(word.toLowerCase()) ?? 0;
  const titles = new Map(
    steps.map((step) => [
      step,
      titleOf(
        step,
        retitled(
          namedByHeads(step, filled, headsByLeaf, volume.textSpelling),
          uses,
        ),
      ),
    ]),
  );
  // A ß the OCR read as B is read as ß again, words it ran together in
  // letter-spaced type are parted, and brackets it read as marks close.
  const parted = <Block extends { text: string }>(blocks: Block[]): Block[] =>
    blocks.map((block) => ({
      ...block,
      text: unjoined(
        sharpened(closedBrackets(block.text), volume.common),
        volume.common,
      ),
    }));
  const skipNotes = work.skipNotes ?? [];
  // A signature closes a note after a stop or space, not inside a word.
  const signed = (work.skipNotesSigned ?? []).map(
    (signature) =>
      new RegExp(`(?:^|[^\\p{Ll}])${RegExp.escape(signature)}$`, "u"),
  );
  const skipped = (note: Block): boolean =>
    signed.some((signature) => signature.test(note.text.trim())) ||
    skipNotes.some(
      (skip) =>
        String(skip.page) === note.label && note.text.startsWith(skip.opens),
    );
  // A note left out that names no note is stale.
  skipNotes.forEach((skip) => {
    const found = filled.some((section) =>
      section.notes.some(
        (note) =>
          String(skip.page) === note.label && note.text.startsWith(skip.opens),
      ),
    );
    if (!found) {
      throw new Error(
        `No note "${skip.opens}" on page ${String(skip.page)} to leave out`,
      );
    }
  });
  const dash = dashing(
    filled.flatMap((section) =>
      [...section.paragraphs, ...section.notes].map((block) => block.text),
    ),
  );
  const sectioned = filled.map((section) => ({
    ...section,
    // A signed note the page set as text is the editor's too.
    paragraphs: tabled(
      parted(
        section.paragraphs.filter(
          (paragraph) =>
            !signed.some((signature) => signature.test(paragraph.text.trim())),
        ),
      ),
    )
      .map(dash)
      .map(quoting),
    notes: parted(section.notes.filter((note) => !skipped(note)))
      .map(dash)
      .map(quoting),
    titles: section.path.map((step) => titles.get(step) ?? ""),
  }));
  return unitsOfSections(
    work.notesOnly === true ? notesUnderPassages(sectioned, work) : sectioned,
    cite,
    options.entryBytes,
    // A note's paragraph without a mark runs on the note before, onto the
    // pages that follow.
    (note) => !NOTE_MARK.test(note.text),
  );
}

/**
 * A note's mark at its start: ¹), ¹, (1), 1), 19a), *), †, a number set
 * apart from the note's first word (1 Also), or a mark the OCR misread
 * before its bracket, or lost: !), Ei ), ).
 */
const NOTE_MARK =
  /^(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]+[a-z]?\)?|\(\d{1,3}[a-z]?\)|\d{1,3}[a-z]?\)|\d{1,3}\s(?=\p{Lu})|\*+\)?|†|\S{0,2}\s?\))/u;

/** The mark a passage holds, as it opens its note: ¹), 2), *), or a bare superscript ¹. */
const PASSAGE_MARK = /^(\*+\)|[¹²³⁴⁵⁶⁷⁸⁹⁰]+\)?|\d{1,2}\))\s*/u;

/**
 * Notes set to another's text, each alone under the passage it is set to:
 * the sentence of the text on its page that ends in its mark. Only notes
 * signed as the manifest names are kept, where it names signatures.
 */
function notesUnderPassages<
  Titled extends { paragraphs: Block[]; notes: Block[]; titles: string[] },
>(
  sections: Titled[],
  work: Pick<ArchiveOcrWork, "notesSigned">,
): Array<{
  path: object[];
  titles: string[];
  paragraphs: Block[];
  notes: Block[];
}> {
  const signatures = (work.notesSigned ?? []).map(
    (signature) =>
      new RegExp(`(?:^|[^\\p{Ll}])${RegExp.escape(signature)}$`, "u"),
  );
  // A heading may fall between a note and its mark: the passage is sought
  // in the text of every section.
  const text = sections.flatMap((section) => section.paragraphs);
  return sections.flatMap((section) =>
    section.notes
      .filter(
        (note) =>
          signatures.length === 0 ||
          signatures.some((signature) => signature.test(note.text.trim())),
      )
      .map((note) => ({
        path: [{}],
        titles: [passageOf(note, text, section.titles)],
        paragraphs: [note],
        notes: [],
      })),
  );
}

/**
 * The sentence of the text on a note's page that ends in the note's mark,
 * or the heading of its section that holds the mark.
 */
function passageOf(
  note: Block,
  paragraphs: Block[],
  headings: string[],
): string {
  const mark = PASSAGE_MARK.exec(note.text)?.[1];
  if (mark === undefined) {
    throw new Error(`No mark opens the note "${note.text.slice(0, 40)}"`);
  }
  const holding = paragraphs.filter(
    (paragraph) =>
      paragraph.leaf <= note.leaf &&
      paragraph.lastLeaf >= note.leaf &&
      paragraph.text.includes(mark),
  );
  const paragraph = holding[0];
  const heading = headings.find((title) => title.includes(mark));
  if (paragraph === undefined && heading !== undefined) {
    return heading.slice(0, heading.indexOf(mark)).trim();
  }
  if (paragraph === undefined) {
    throw new Error(
      `No passage on page ${note.label} holds the mark ${mark} of the note "${note.text.slice(0, 40)}"`,
    );
  }
  // A paragraph begun on an earlier page holds the note's mark last.
  const at =
    paragraph.leaf === note.leaf
      ? paragraph.text.indexOf(mark)
      : paragraph.text.lastIndexOf(mark);
  const before = paragraph.text.slice(0, at);
  const start = Math.max(
    0,
    // A stop after a lone letter ends an abbreviation (z. B.), and after a
    // number of one or two digits an ordinal (15. Jahr), not a sentence.
    ...[
      ...before.matchAll(
        /(?<!(?:^|[^\p{L}\d])(?:\p{L}|\d{1,2}))[.!?][“”"»)]?\s+(?=[\p{Lu}„»«])/gu,
      ),
    ].map((end) => end.index + end[0].length),
  );
  return before.slice(start).trim();
}
