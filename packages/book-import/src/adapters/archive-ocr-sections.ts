import {
  SECTION_NAME,
  namesTitle,
  sameName,
  type Spelling,
  type Heading,
} from "./archive-ocr-headings";
import { tableCells } from "./tables";
import {
  NOTE_START,
  STAR_NOTE_START,
  MARKED_NOTE_START,
  normalised,
} from "./archive-ocr-text";
import { roman, romanValue } from "./archive-ocr-scan";
import type { Piece } from "./archive-ocr-pieces";
import type { RunningHead } from "./archive-ocr-volume";

/** A compound's first part set apart, its last part after the conjunction: Kredit- und Bankwesen. */
const SET_APART = /^(?:und|oder|bis|sowie)(?![\p{L}-])/u;

/**
 * A word broken at the line end loses its hyphen when it continues in lower
 * case. A capitalised continuation or a conjunction can signal a compound.
 * The OCR sometimes reads the break as a stray dot.
 */
function joinLine(before: string, line: string): string {
  if (before.length === 0) return line;
  if (/\p{L}-$/u.test(before) && SET_APART.test(line))
    return `${before} ${line}`;
  if (/\p{L}-$/u.test(before)) {
    const rest = line.replace(/^[.·,'’]+/, "");
    return /^\p{Ll}/u.test(rest) ? before.slice(0, -1) + rest : before + rest;
  }
  return `${before} ${line}`;
}

/**
 * A dash a line ended with, set close to its word, joined to the next
 * line's word as the work sets its dashes: close (vigor—one) where most of
 * its dashes stand so, else apart from both words (war — und).
 */
export function dashing(
  texts: string[],
): <B extends { text: string }>(block: B) => B {
  const close = texts.join("\n").match(/\p{L}[—–]\p{L}/gu)?.length ?? 0;
  const apart = texts.join("\n").match(/\p{L} [—–] \p{L}/gu)?.length ?? 0;
  const joined = close > apart ? "$1" : " $1 ";
  return (block) => ({
    ...block,
    text: block.text.replace(/(?<=\p{L})([—–]) (?=\p{L})/gu, joined),
  });
}

/**
 * Straight quotes the OCR read apart from the words they quote, as the type
 * set them with thin spaces: " unconscious ". Where a paragraph's quotes
 * pair, each opening after a space and each closing before one, each quoted
 * span closes on its words; a paragraph whose quotes do not pair, a
 * quotation running on from the one before or on into the next, stays as
 * read, as do a table's rows and spans without a word, ditto marks.
 */
export function quoting<B extends { text: string }>(block: B): B {
  const spans = block.text.split('"');
  if (spans.length < 3 || spans.length % 2 === 0) return block;
  if (tableCells(block.text) !== null) return block;
  const paired = spans.every((span, index) =>
    index % 2 === 0
      ? (index === 0 || /^(?:$|[\s.,;:!?)\]—–-])/u.test(span)) &&
        (index === spans.length - 1 || /(?:^|[\s([—–])$/u.test(span))
      : true,
  );
  if (!paired) return block;
  return {
    ...block,
    text: spans
      .map((span, index) =>
        index % 2 === 1 && /\p{L}/u.test(span) ? span.trim() : span,
      )
      .join('"'),
  };
}

/** A sentence's end, its quotation closed or its bracket. */
const SENTENCE_END = /[.!?][“”"»)]?$/u;

/** A note an editor signed with an initial after its last sentence: … des Manuskripts. K. */
const SIGNED_NOTE_END = /(?:[.!?][“”"»)]?|[“”"»)]\.) \p{Lu}\.$/u;

/** A paragraph or note and the pages it spans. */
export interface Block {
  text: string;
  page: number;
  leaf: number;
  /** The page as printed: its number, or its roman number in the front matter. */
  label: string;
  /** The scan leaf the block ends on, where it runs over pages. */
  lastLeaf: number;
}

interface Place {
  page: number;
  leaf: number;
  label: string;
}

function addLine(
  blocks: Block[],
  line: string,
  opens: boolean,
  place: Place,
  verse = false,
): Block[] {
  const last = blocks.at(-1);
  // A table's row stands alone: it runs on no line, and no line on it.
  if (
    opens ||
    last === undefined ||
    tableCells(line) !== null ||
    tableCells(last.text) !== null
  ) {
    return [
      ...blocks,
      {
        text: line,
        ...place,
        lastLeaf: place.leaf,
      },
    ];
  }
  // A line of verse keeps its own line in its stanza.
  if (verse) {
    return [
      ...blocks.slice(0, -1),
      { ...last, text: `${last.text}  \n${line}`, lastLeaf: place.leaf },
    ];
  }
  // A page that opens on no paragraph runs on the sentence the page before
  // left open, though notes read as text stand between, opening with their
  // marks or signed by their editor's initial; the text runs on below them.
  const open =
    last.lastLeaf < place.leaf && SENTENCE_END.test(last.text)
      ? blocks.reduce(
          (found, block, index) =>
            block.lastLeaf === last.lastLeaf && !SENTENCE_END.test(block.text)
              ? index
              : found,
          -1,
        )
      : -1;
  const at =
    open >= 0 &&
    blocks
      .slice(open + 1)
      .every(
        (block) =>
          NOTE_START.test(block.text) ||
          MARKED_NOTE_START.test(block.text) ||
          STAR_NOTE_START.test(block.text) ||
          SIGNED_NOTE_END.test(block.text),
      )
      ? open
      : blocks.length - 1;
  const into = blocks[at] ?? last;
  return [
    ...blocks.slice(0, at),
    ...blocks.slice(at + 1),
    { ...into, text: joinLine(into.text, line), lastLeaf: place.leaf },
  ];
}

/** A title's letters this share in capitals at least are set in capitals, a few the OCR read small. */
const CAPITALS = 0.7;

/** Whether a title is set in capitals, which tell no case. */
function inCapitals(title: string): boolean {
  const letters = title.match(/\p{L}/gu) ?? [];
  const capitals = title.match(/\p{Lu}/gu) ?? [];
  return letters.length > 0 && capitals.length / letters.length >= CAPITALS;
}

/** A note's mark a title carries: *), **), or a superscript figure the OCR may read as a dotless i: ¹). */
const TITLE_NOTE_MARK = /\s*(?:\*+|[ı¹²³⁴⁵⁶⁷⁸⁹⁰]+)\)/gu;

/** A heading as it stands in the work: its level and its cased title. */
interface PathStep {
  level: number;
  /** A part's name, a subsection's letter, or a chapter's numeral. */
  label: string | null;
  /** The heading's own words, cased. */
  name: string;
  qualifiers: string[];
  /** A subsection's letter. */
  letter: string | null;
  /** A chapter numbered by its numeral. */
  numbered: boolean;
  /** Its title set in capitals, which tell no case. */
  capitals: boolean;
}

/** The text under one heading, with the headings above it. */
interface Section {
  path: PathStep[];
  paragraphs: Block[];
  notes: Block[];
}

export interface WorkState {
  sections: Section[];
  /** Chapters so far, which number the next by its place. */
  chapters: number;
  /** The level of a section the manifest leaves out, with the sections under it. */
  skipping: number | null;
  /** Whether the work has turned to verse at the line the manifest names. */
  verse?: boolean;
}

/** A title combines the heading's label, cased name and qualifiers. */
export function titleOf(step: PathStep, name: string = step.name): string {
  const named = [step.label, name].filter(
    (part): part is string => part !== null && part !== "",
  );
  // A label with its bracket, 1), is set off by it.
  const joined = step.label?.endsWith(")") === true ? " " : ". ";
  return [named.join(joined), ...step.qualifiers].join(" ");
}

/**
 * A heading's level: an unnumbered one stands below an open numbered
 * chapter, and beside other unnumbered ones.
 */
function levelOf(heading: Heading, path: PathStep[]): number {
  // A piece numbered with a bracket stands below the section numbered in
  // roman above it: VIII. Nachtrag, 1) Beilage. The manifest's level stands.
  if (
    !heading.printed &&
    heading.level === 2 &&
    /^\d+\)$/u.test(heading.label ?? "") &&
    /^[IVXL]+$/u.test(
      path.filter((step) => step.level === 2).at(-1)?.letter ?? "",
    )
  ) {
    return 3;
  }
  if (heading.level !== null) return heading.level;
  // A preface or an appendix stands beside the chapters, within the part
  // it closes, not under the last chapter.
  if (SECTION_NAME.test(heading.title[0] ?? "")) return 1;
  return path.some((step) => step.level === 1 && step.numbered) ? 2 : 1;
}

/** Subsection I follows H, titled in capitals, and reads like the numeral I. */
function asLetter(heading: Heading, path: PathStep[]): Heading {
  const letter = path.filter((step) => step.level === 2).at(-1)?.letter;
  return heading.numbered &&
    letter === "H" &&
    heading.title.length > 0 &&
    !heading.misread &&
    /^[Il1|]$/u.test(heading.numeral ?? "")
    ? { ...heading, level: 2, label: "I", numbered: false, numeral: null }
    : heading;
}

export function addHeading(
  state: WorkState,
  read: Heading,
  cased: (capitals: string) => string,
  place: Place,
  workTitle: string,
  skip: string[],
): WorkState {
  const heading = asLetter(read, state.sections.at(-1)?.path ?? []);
  // Inside a lettered subsection, a numeral without a title in capitals
  // numbers an example; the example's name, if any, is text.
  const path = state.sections.at(-1)?.path ?? [];
  if (
    heading.numbered &&
    !heading.named &&
    (heading.title.length === 0 || heading.misread) &&
    path.some((step) => step.level === 2)
  ) {
    return heading.title.reduce<WorkState>(
      (done, line) =>
        addPiece(done, { kind: "text", text: line, opens: true }, place),
      state,
    );
  }
  // Inside a lettered subsection, a numbered one is an example, its number
  // and name text: 5. Ein Traum bei Kindern; not one the manifest names.
  if (
    !heading.printed &&
    heading.level === 2 &&
    /^\d+$/u.test(heading.label ?? "") &&
    path.some((step) => step.level === 2 && /^[A-H]$/u.test(step.letter ?? ""))
  ) {
    return addPiece(
      state,
      {
        kind: "text",
        text: [`${heading.label}.`, ...heading.title].join(" "),
        opens: true,
      },
      place,
    );
  }
  // Sections count up within a chapter; a number not past the last
  // section's numbers a list's item, its number and words text.
  const sibling = path.filter((step) => step.level === 2).at(-1)?.letter;
  if (
    !heading.printed &&
    heading.level === 2 &&
    /^\d+$/u.test(heading.label ?? "") &&
    /^\d+$/u.test(sibling ?? "") &&
    Number(heading.label) <= Number(sibling)
  ) {
    return addPiece(
      state,
      {
        kind: "text",
        text: [`${heading.label}.`, ...heading.title].join(" "),
        opens: true,
      },
      place,
    );
  }
  // The work's own title, which the manifest already gives, opens it and
  // may stand again on a half-title or above the text.
  if (
    heading.level === null &&
    namesTitle(heading.title.join(" "), workTitle)
  ) {
    return state;
  }
  // A lone digit is a note marker unless a title names its section.
  if (/^\d+$/u.test(heading.numeral ?? "") && heading.title.length === 0) {
    return state;
  }
  // A chapter labelled as printed counts as the numeral its label opens
  // with, IIIb as III: the next numbered by place follows it.
  const printedNumeral =
    heading.printed && heading.level === 1
      ? /^[IVXL]+/u.exec(heading.label ?? "")?.[0]
      : undefined;
  const chapters =
    printedNumeral === undefined
      ? state.chapters + (heading.numbered ? 1 : 0)
      : romanValue(printedNumeral);
  const level = levelOf(heading, path);
  // A section left out leaves out the sections under it.
  if (state.skipping !== null && level > state.skipping) {
    return { ...state, chapters };
  }
  // A section left out still holds its place among the chapters.
  if (skip.some((title) => namesTitle(heading.title.join(" "), title, true))) {
    return { ...state, chapters, skipping: level };
  }
  const step = {
    level,
    label: heading.numbered
      ? roman(chapters)
      : heading.label === null
        ? null
        : // A number, arabic or roman, or a bracketed label is no word to
          // case, nor is a label as printed.
          heading.printed ||
            /^(?:\d+|[IVX]+|\d+\)|[a-z]\)|[α-ω]\))$/u.test(heading.label)
          ? heading.label
          : cased(heading.label),
    // A subtitle follows its title after one full stop, or after the comma
    // it goes on from; the title is cased as a whole, without the marks of
    // the notes it carries.
    name: cased(
      heading.title
        .reduce(
          (name, line) =>
            name === ""
              ? line
              : /[.!?:,;]$/u.test(name)
                ? `${name} ${line}`
                : `${name}. ${line}`,
          "",
        )
        .replace(TITLE_NOTE_MARK, ""),
    ),
    qualifiers: heading.qualifiers,
    letter: level === 2 ? heading.label : null,
    // A chapter labelled as printed is numbered by its label.
    numbered:
      heading.numbered ||
      (heading.printed && level === 1 && heading.label !== null),
    capitals: inCapitals(heading.title.join(" ")),
  };
  return {
    sections: [
      ...state.sections,
      {
        path: [...path.filter((above) => above.level < level), step],
        paragraphs: [],
        notes: [],
      },
    ],
    chapters,
    skipping: null,
  };
}

export function addPiece(
  state: WorkState,
  piece: Extract<Piece, { kind: "text" | "note" }>,
  place: Place,
  verse = false,
): WorkState {
  if (state.skipping !== null) return state;
  const current = state.sections.at(-1) ?? {
    path: [],
    paragraphs: [],
    notes: [],
  };
  const rest = state.sections.length > 0 ? state.sections.slice(0, -1) : [];
  const text = normalised(piece.text);
  // A note runs on below a heading its next page opens with: the line
  // belongs to the note of the section before.
  const runsOnAt =
    piece.kind === "note" && !piece.opens && current.notes.length === 0
      ? (state.sections
          .map((section, index) => ({ section, index }))
          .filter(
            ({ section }) =>
              (section.notes.at(-1)?.lastLeaf ?? -2) >= place.leaf - 1,
          )
          .at(-1)?.index ?? -1)
      : -1;
  if (runsOnAt >= 0) {
    return {
      ...state,
      sections: state.sections.map((section, index) =>
        index === runsOnAt
          ? { ...section, notes: addLine(section.notes, text, false, place) }
          : section,
      ),
    };
  }
  // A note runs on only from the page before; one ended pages back takes
  // no lines from a note the reader found without its mark.
  const lastNote = current.notes.at(-1);
  const notePages =
    lastNote === undefined || lastNote.lastLeaf >= place.leaf - 1;
  const section =
    piece.kind === "note"
      ? {
          ...current,
          notes: addLine(current.notes, text, piece.opens || !notePages, place),
        }
      : {
          ...current,
          paragraphs: addLine(
            current.paragraphs,
            text,
            piece.opens,
            place,
            verse,
          ),
        };
  return { ...state, sections: [...rest, section] };
}

/** Share of a name's words the work's text uses. */
function knownShare(name: string, spelling: Spelling): number {
  const words = name.match(/\p{L}+/gu) ?? [];
  return words.length === 0
    ? 0
    : words.filter((word) => spelling.knows(word)).length / words.length;
}

/**
 * A heading's name: the page's own heading, as corrected. The running heads
 * over the heading's pages that name the same thing stand in for it only
 * where the OCR could not read it, the work's text knowing their words
 * better than the heading's; then the head a correction set right counts
 * first, else the one printed most often. A heading set in capitals tells
 * no case, and the OCR loses its umlauts: a head that reads as well stands
 * in for it.
 */
export function namedByHeads(
  step: PathStep,
  sections: Section[],
  headsByLeaf: Map<number, RunningHead>,
  spelling: Spelling,
): string {
  if (step.name === "") return step.name;
  const heads = sections
    .filter((section) => section.path.includes(step))
    .flatMap((section) =>
      section.paragraphs.flatMap((block) =>
        Array.from(
          { length: block.lastLeaf - block.leaf + 1 },
          (_, index) => block.leaf + index,
        ),
      ),
    )
    .flatMap((leaf) => {
      const head = headsByLeaf.get(leaf);
      // A head set in capitals tells no more of the case than the heading.
      return head !== undefined &&
        /\p{Ll}/u.test(head.name) &&
        sameName(head.name, step.name)
        ? [head]
        : [];
    });
  const counts = heads.reduce(
    (tally, head) =>
      tally.set(head.name, {
        count: (tally.get(head.name)?.count ?? 0) + 1,
        corrected: (tally.get(head.name)?.corrected ?? false) || head.corrected,
      }),
    new Map<string, { count: number; corrected: boolean }>(),
  );
  const head = [...counts].sort(
    (a, b) =>
      Number(b[1].corrected) - Number(a[1].corrected) ||
      b[1].count - a[1].count ||
      (a[0] < b[0] ? -1 : 1),
  )[0]?.[0];
  if (head === undefined) return step.name;
  const known = knownShare(head, spelling) - knownShare(step.name, spelling);
  return known > 0 || (step.capitals && known === 0) ? head : step.name;
}
