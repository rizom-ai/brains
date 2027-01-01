import {
  headingLineOf,
  SECTION_NAME,
  isWordy,
  NUMBERED_SUBSECTION,
  type HeadingLine,
} from "./archive-ocr-headings";
import {
  HEAD_ZONE,
  CENTRE,
  middleOf,
  type Line,
  type Page,
} from "./archive-ocr-scan";
import {
  NOTE_SIZE,
  INDENT,
  HEADING_WIDTH,
  TITLE_WIDTH,
  SECTION_SPACE,
  SAME_SIZE,
  measurePage,
  type PageLayout,
} from "./archive-ocr-layout";
import {
  MARK_SIZE,
  isWordless,
  isScraps,
  SIGNATURE,
  NOTE_START,
  MARKED_NOTE_START,
  isRule,
  isTableRow,
  isEdgeNoise,
  isPicture,
  normalised,
} from "./archive-ocr-text";
import { headingOpeningOf, bodyLines, type Volume } from "./archive-ocr-volume";

/** A full-width title can be recognised by its size relative to the text. */
const HEADING_SIZE = 1.25;
/**
 * Display type, a title in Fraktur, is set half again as large as the text
 * and stands taller than the page's lines; the OCR overstates now a line's
 * type size, now its height, but not both.
 */
const DISPLAY_SIZE = 1.5;
const DISPLAY_HEIGHT = 1.4;

export type Piece =
  | {
      kind: "heading";
      lines: HeadingLine[];
      closed?: boolean;
      /** A numbered subsection's, whose title may run on to a second line. */
      subsection?: boolean;
      /**
       * A title too long for its line, which runs on to the next even where
       * that opens like a label: o) Th. Chalmers und einige Anschauungen von /
       * A. Smith.
       */
      runsOn?: boolean;
    }
  | {
      kind: "text";
      text: string;
      opens: boolean;
    }
  | { kind: "note"; text: string; opens: boolean };

/** No chapter opens below this share of the page's height. */
const FOOT_ZONE = 0.85;

/** A month a day opens a dated line with, no section: 9. August von London. */
const MONTH =
  /^(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b/u;
/** A subsection lettered in capitals in the text's type: A. Historisches. */
const LETTERED_SUBSECTION = /^([A-H])\.\s+(\p{Lu}.*)$/u;
/**
 * A subsection numbered or lettered with a bracket, which its title keeps:
 * 1) Maaß der Werthe; a) Die Metamorphose; α) Ricardos Anschauungen.
 */
const BRACKETED_SUBSECTION = /^(\d{1,2}\)|[a-z]\)|[α-ω]\))\s+(\p{Lu}.*)$/u;
/** A part's letter and title set on one line: A. Die Physiokraten. */
const LETTERED_PART = /^([A-H])\.\s+(\p{Lu}.*)$/u;
/** A line that opens with a label of its own (a. Der „Geist“ und die „Masse“), or a quotation, a motto below the title. */
const LABELLED = /^(?:\S{1,4}[.)]\s|[„"»])/u;
/** A line broken off before its end: at a comma, a colon, a dash or a word's hyphen. */
const BROKEN_END = /[,;:=⸗—-]$/u;
/** A title's second line is set this large at least, against its first. */
const TITLE_LINE_SIZE = 0.9;

/** The run of lines around one that are all alike, by the first and last index. */
function runAround(
  lines: Line[],
  index: number,
  alike: (line: Line) => boolean,
): { first: number; end: number } {
  const line = lines[index];
  if (line === undefined || !alike(line)) return { first: index, end: index };
  const unlikeBefore = lines
    .slice(0, index)
    .flatMap((other, at) => (alike(other) ? [] : [at]))
    .at(-1);
  const unlikeAfter = lines.findIndex(
    (other, at) => at > index && !alike(other),
  );
  return {
    first: unlikeBefore === undefined ? 0 : unlikeBefore + 1,
    end: unlikeAfter < 0 ? lines.length - 1 : unlikeAfter - 1,
  };
}

/** A chapter's numeral and title set on one line: I. Die Schwefelbande. */
const NUMBERED_TITLE = /^([IVXL]+\.)\s+(\p{Lu}.*)$/u;

/**
 * A centred line of a chapter's numeral and title read as the two lines a
 * heading sets them on more often, so the heading reads them alike; in a
 * volume that sets numerals on lines of their own, such a line is a list's,
 * and so is one that fills the column, a numbered paragraph's first.
 */
function numberedTitleApart(line: Line, page: Page, volume: Volume): Line[] {
  const match = NUMBERED_TITLE.exec(line.text);
  const centred =
    Math.abs(line.x + line.width / 2 - middleOf(page)) < page.width * CENTRE;
  // A line already read as a heading (I. Vorlesung) keeps its reading.
  if (
    !match?.[1] ||
    !match[2] ||
    !centred ||
    line.width >= volume.column * HEADING_WIDTH ||
    // A note, set smaller or at the page's foot, may open with an initial
    // (L. Oliphant); no chapter opens there.
    line.size < volume.textSize * NOTE_SIZE ||
    line.y > page.height * FOOT_ZONE ||
    headingLineOf(line.text, line.size) !== null
  ) {
    return [line];
  }
  // The heading ends with its title, unless the title breaks off at a
  // hyphen and runs on to the line below: Krankheits- / processe.
  return [
    { ...line, text: match[1], numbered: true },
    {
      ...line,
      text: match[2],
      ends: !/\p{L}-$/u.test(match[2]),
      numbered: true,
    },
  ];
}

/**
 * A dateline: where and when an article was written, or the paper and day
 * it appeared, ending in a day, month and year (14./16. August 1855), its
 * closing bracket as the OCR may read it, a 3 (18553.).
 */
const DATELINE =
  /\p{L}.*\b\d{1,2}\.\s*(?:\/\s*\d{1,2}\.\s*)?\p{L}+\s+1\d{3}[)3]?\.?$/u;
/**
 * A dateline a paragraph opens with, after the paper's marks for its
 * authors, in an editor's brackets or not, and dated by its day or its
 * month alone: ** Köln, 3. Juni. Die Zeiten ändern sich; * Köln, im Januar.
 */
const INLINE_DATELINE =
  /^[*⁎]*\s*\[?(\p{Lu}[\p{L}.]*(?:\s[\p{L}.]+)?,\s*(?:\d{1,2}\.|im)\s*\p{L}+\.)\]?\s/u;
/** A dateline is set no larger than the text, give or take the OCR's measure. */
const DATELINE_SIZE = 1.05;
/** A series' numeral, as Fraktur sets I and J alike, with the part's own title or none. */
const SERIES_NUMERAL = /^([IVXJ]{1,4})\.(?:\s+(\p{Lu}.*))?$/u;
/** Title type is set larger than the text by this much at least, where it fills the column. */
const TITLE_TYPE = 1.06;

/** What a line above a dateline is to its article. */
type ArticleLine =
  /** A series' numeral the page sets beside the dateline. */
  | { kind: "dateline"; numeral: string | null }
  | { kind: "title" }
  | { kind: "numeral"; numeral: string; title: string | null };

/**
 * The lines of a page's newspaper articles by their place: each dateline,
 * set in from the margin further than a paragraph, and the centred lines
 * above it, the article's title in title type and a series' numeral. Text
 * starts at the margin; a title is set in from it, or fills the column in
 * larger type.
 */
function articleLinesOf(
  lines: Line[],
  page: Page,
  volume: Volume,
  margin: number,
): Map<number, ArticleLine> {
  // A title is centred on the text's column, closely: a paragraph's last
  // line is not, and datelines set flush right move the page's middle.
  const middle = margin + volume.column / 2;
  const centred = (line: Line): boolean =>
    Math.abs(line.x + line.width / 2 - middle) < (page.width * CENTRE) / 2;
  const above = (at: number): Array<[number, ArticleLine]> => {
    const line = lines[at];
    if (line === undefined || !centred(line)) return [];
    const numeral = SERIES_NUMERAL.exec(line.text);
    if (numeral?.[1]) {
      return [
        [
          at,
          {
            kind: "numeral",
            numeral: numeral[1].replace(/J/gu, "I"),
            title: numeral[2] ?? null,
          },
        ],
        ...above(at - 1),
      ];
    }
    const title =
      /\p{L}{3}/u.test(line.text) &&
      line.size >= volume.textSize &&
      line.size <= volume.textSize * DISPLAY_SIZE &&
      // Set in twice a paragraph's indent: a paragraph's last line is not.
      (line.x - margin > page.width * INDENT * 2 ||
        line.size >= volume.textSize * TITLE_TYPE);
    return title ? [[at, { kind: "title" }], ...above(at - 1)] : [];
  };
  return new Map(
    lines.flatMap((line, index): Array<[number, ArticleLine]> =>
      line.x - margin > page.width * INDENT * 2 &&
      line.size <= volume.textSize * DATELINE_SIZE &&
      DATELINE.test(line.text)
        ? [
            [
              index,
              {
                kind: "dateline",
                numeral: SERIES_NUMERAL.exec(line.text)?.[1] ?? null,
              },
            ],
            ...above(index - 1),
          ]
        : [],
    ),
  );
}

/** A line of a newspaper article's heading, or its dateline, added to a page's pieces. */
function withArticleLine(
  pieces: Piece[],
  line: Line,
  article: ArticleLine,
): Piece[] {
  if (article.kind === "dateline") {
    const dateline = { kind: "text" as const, opens: true };
    return article.numeral === null
      ? [...pieces, { ...dateline, text: line.text }]
      : [
          ...pieces,
          {
            kind: "heading",
            lines: [
              { kind: "letter", letter: article.numeral.replace(/J/gu, "I") },
            ],
            closed: true,
          },
          {
            ...dateline,
            text: line.text.replace(/^[IVXJ]{1,4}\.\s+/u, ""),
          },
        ];
  }
  if (article.kind === "numeral") {
    return [
      ...pieces,
      {
        kind: "heading",
        lines: [
          { kind: "letter", letter: article.numeral },
          ...(article.title === null
            ? []
            : [
                {
                  kind: "caps" as const,
                  text: article.title,
                  size: line.size,
                  misread: true,
                },
              ]),
        ],
        closed: true,
      },
    ];
  }
  const caps = {
    kind: "caps" as const,
    text: line.text,
    size: line.size,
    misread: true,
  };
  const last = pieces.at(-1);
  // A title of two lines runs on in the heading the first opened.
  return last?.kind === "heading" &&
    last.closed !== true &&
    last.lines[0]?.kind === "article"
    ? [...pieces.slice(0, -1), { ...last, lines: [...last.lines, caps] }]
    : [...pieces, { kind: "heading", lines: [{ kind: "article" }, caps] }];
}

function withNamedHeading(
  pieces: Piece[],
  line: Line,
  volume: Volume,
): Piece[] | null {
  // A heading the edition sets in the text's type opens where the manifest
  // says. Named with its level, it is that heading, its title after its
  // label and the stop the label takes; a chapter's or part's title may
  // run on, and so may a section's, to a centred line.
  const opening = headingOpeningOf(line, volume);
  if (opening?.level !== undefined) {
    const label = opening.label ?? null;
    const named: HeadingLine[] = [
      { kind: "named", level: opening.level, label },
      {
        kind: "caps",
        text:
          label !== null && normalised(line.text).startsWith(label)
            ? normalised(line.text)
                .slice(label.length)
                .replace(/^[.,:]?\s+/u, "")
            : normalised(line.text),
        size: line.size,
        misread: true,
      },
    ];
    return [
      ...pieces,
      opening.level >= 2
        ? { kind: "heading", lines: named, closed: true, subsection: true }
        : { kind: "heading", lines: named },
    ];
  }
  // Otherwise a numbered piece opens by its number, a chapter without its
  // numeral numbered by place; a chapter's title may run on.
  if (opening !== undefined) {
    const labelled =
      NUMBERED_SUBSECTION.exec(line.text) ??
      BRACKETED_SUBSECTION.exec(line.text);
    return [
      ...pieces,
      labelled?.[1] && labelled[2]
        ? {
            kind: "heading",
            lines: [
              { kind: "letter", letter: labelled[1] },
              {
                kind: "caps",
                text: labelled[2],
                size: line.size,
                misread: true,
              },
            ],
            closed: true,
            subsection: true,
          }
        : {
            kind: "heading",
            lines: [
              { kind: "chapter", numeral: "", named: true },
              {
                kind: "caps",
                text: line.text,
                size: line.size,
                misread: true,
              },
            ],
          },
    ];
  }
  return null;
}

function withSubsection(
  layout: PageLayout,
  pieces: Piece[],
  line: Line,
  index: number,
): Piece[] | null {
  const { page, volume, headless, margin, rightMargin, middle, bodyHeight } =
    layout;
  const centre = line.x + line.width / 2;
  const last = pieces.at(-1);
  // A numbered subsection's title runs on to a centred line in its type
  // that numbers nothing of its own; a bracketed one's, centred closely.
  const subsectionTitle =
    last?.kind === "heading" && last.subsection === true
      ? last.lines.at(-1)
      : undefined;
  const bracketed =
    last?.kind === "heading" &&
    last.lines.some(
      (above) => above.kind === "letter" && above.letter.endsWith(")"),
    );
  if (
    last?.kind === "heading" &&
    subsectionTitle?.kind === "caps" &&
    // A title read as running on takes its next line as it was measured.
    (last.runsOn === true ||
      (Math.abs(centre - middle) <
        page.width * (bracketed ? CENTRE / 2 : CENTRE) &&
        line.width < volume.column * TITLE_WIDTH &&
        !LABELLED.test(line.text))) &&
    line.size >= subsectionTitle.size * TITLE_LINE_SIZE &&
    (line.corrected === true || isWordy(line.text, volume.spelling))
  ) {
    return [
      ...pieces.slice(0, -1),
      {
        ...last,
        lines: [
          ...last.lines.slice(0, -1),
          {
            ...subsectionTitle,
            text: `${subsectionTitle.text} ${line.text}`,
          },
        ],
        subsection: false,
      },
    ];
  }
  // A centred line of a number and its title opens a numbered subsection,
  // which ends with the line: 2. Beraud über die Freudenmädchen.
  const subsection =
    NUMBERED_SUBSECTION.exec(line.text) ??
    // A lettered title in display type opens a part.
    (line.size > volume.textSize * HEADING_SIZE
      ? null
      : LETTERED_SUBSECTION.exec(line.text)) ??
    BRACKETED_SUBSECTION.exec(line.text);
  if (!subsection?.[1] || !subsection[2]) return null;
  // A roman numeral and title on one centred line opens a chapter,
  // numbered by its place, where it is set in display type or its first
  // numbered section follows it: II. Die Grundrente. 1. Rodbertus.
  const firstSection = /^\d{1,2}\.\s+\p{Lu}/u.test(
    // Past a rule or an ornament, which the OCR reads as tiny scraps.
    headless
      .slice(index + 1)
      .find(
        (below) =>
          /\p{L}/u.test(below.text) &&
          below.size >= volume.textSize * NOTE_SIZE,
      )?.text ?? "",
  );
  if (
    /^[IVX]+$/u.test(subsection[1]) &&
    Math.abs(centre - middle) < page.width * CENTRE &&
    (firstSection ||
      (line.size > volume.textSize * HEADING_SIZE &&
        line.width < volume.column * HEADING_WIDTH)) &&
    headingLineOf(line.text, line.size) === null
  ) {
    return [
      ...pieces,
      {
        kind: "heading",
        lines: [
          { kind: "chapter", numeral: subsection[1], named: true },
          {
            kind: "caps",
            text: subsection[2],
            size: line.size,
            misread: true,
          },
        ],
      },
    ];
  }
  // Set as wide as the text, it stands apart by the space above it, and
  // ends in a centred line of its own or space below; a paragraph that
  // opens with a number (12. April.) runs on in full lines.
  const below = headless[index + 1];
  const endsAsTitle =
    below === undefined ||
    // An arabic or paragraph number: roman ones number examples too.
    (/^(?:\d|§)/u.test(line.text) &&
      /[.:]["“”]?$/u.test(line.text) &&
      below.x - margin > page.width * INDENT) ||
    below.y - line.bottom > bodyHeight ||
    (Math.abs(below.x + below.width / 2 - middle) < page.width * CENTRE &&
      below.width < volume.column * TITLE_WIDTH);
  const textAbove = headless
    .slice(0, index)
    .filter(
      (other) =>
        /\p{L}/u.test(other.text) && other.size >= volume.textSize * NOTE_SIZE,
    )
    .at(-1);
  // The page's head, its running head already read off, sets it apart too.
  const spacedAbove =
    (textAbove === undefined ||
      line.y - textAbove.bottom > bodyHeight * SECTION_SPACE) &&
    endsAsTitle;
  // A list's items are lettered and bracketed too, set at the margin; a
  // title lettered or bracketed so is centred closely, or set across the
  // measure with space above and below it. No title ends broken off, unless
  // it runs on to a centred line.
  const dotted = NUMBERED_SUBSECTION.test(line.text);
  const closelyCentred =
    Math.abs(centre - middle) < page.width * (dotted ? CENTRE : CENTRE / 2);
  // Space measured top to top: a short line's box leaves more than its type.
  const roomAbove =
    textAbove === undefined ||
    line.y - textAbove.y > bodyHeight * (1 + SECTION_SPACE);
  // Its next line is centred under it, and short, or set in from both of
  // the text's margins below space above, where a list's item hangs its
  // lines and a paragraph's reach a margin.
  const runsOn =
    below !== undefined &&
    below.y - line.bottom < bodyHeight * SECTION_SPACE &&
    Math.abs(below.x + below.width / 2 - centre) < (page.width * CENTRE) / 2 &&
    (below.width < volume.column * TITLE_WIDTH ||
      (roomAbove &&
        below.x - margin > page.width * INDENT &&
        rightMargin - (below.x + below.width) > page.width * INDENT));
  const spacedApart =
    below !== undefined &&
    roomAbove &&
    below.y - line.y > bodyHeight * (1 + SECTION_SPACE);
  if (
    (dotted || !BROKEN_END.test(subsection[2]) || runsOn) &&
    // A note numbered so is set smaller than a title, or ends the page,
    // where Greek letters number no notes and their titles are set small; a
    // list's item starts where the next one does, and no space sets it
    // apart nor runs it on.
    (dotted ||
      ((line.size >= volume.textSize * TITLE_LINE_SIZE ||
        /^[α-ω]\)$/u.test(subsection[1])) &&
        below !== undefined &&
        (Math.abs(below.x - line.x) > (page.width * INDENT) / 4 ||
          spacedApart ||
          runsOn))) &&
    ((closelyCentred &&
      (line.width < volume.column * HEADING_WIDTH || (!dotted && runsOn))) ||
      (dotted ? spacedAbove : spacedApart)) &&
    // Low on the page a title has the text run on below it in its type,
    // where a note's lines are set small.
    (line.y < page.height * FOOT_ZONE ||
      (below !== undefined &&
        below.size >= volume.textSize * TITLE_LINE_SIZE)) &&
    line.size >= volume.textSize * NOTE_SIZE &&
    // A roman label set smaller than the text is a table's, unless space
    // below sets it apart from the text as a title; one the OCR measures a
    // hair under the text is set as large.
    (!/^[IVX]+$/u.test(subsection[1]) ||
      line.size >= volume.textSize * SAME_SIZE ||
      (below !== undefined &&
        below.y - line.bottom > bodyHeight * SECTION_SPACE)) &&
    (line.corrected === true || isWordy(subsection[2], volume.spelling)) &&
    !MONTH.test(subsection[2]) &&
    // A newspaper article has no numbered sections: its numbers are a
    // list's, as Gladstone's budget items are.
    (volume.datelined !== true || /^[IVX]+$/u.test(subsection[1])) &&
    // A chapter named so (2. Kapitel) is read as one.
    headingLineOf(line.text, line.size) === null
  ) {
    return [
      ...pieces,
      {
        kind: "heading",
        lines: [
          {
            kind: "letter",
            letter: subsection[1].replace(/^§\.?\s*/u, "§ "),
          },
          {
            kind: "caps",
            text: subsection[2],
            size: line.size,
            misread: true,
          },
        ],
        closed: true,
        subsection: true,
        runsOn:
          runsOn &&
          (line.width >= volume.column * HEADING_WIDTH ||
            BROKEN_END.test(subsection[2])),
      },
    ];
  }
  return null;
}

function withDisplayHeading(
  layout: PageLayout,
  pieces: Piece[],
  line: Line,
  index: number,
): Piece[] | null {
  const { page, volume, headless, middle, bodyHeight, titleSpace } = layout;
  const centre = line.x + line.width / 2;
  const last = pieces.at(-1);
  // A heading runs on until a line ends it.
  const open = last?.kind === "heading" && last.closed !== true;
  // A heading opens with a short or large centred line; once open, it runs
  // on through centred lines however wide.
  // An open heading runs on through lines in title type wherever the
  // OCR sets their edges, which a stray mark beside a line moves.
  const centred =
    (Math.abs(centre - middle) < page.width * CENTRE ||
      (open && line.size > volume.textSize * HEADING_SIZE)) &&
    // A running head is no section's bare name, nor a numeral with a title.
    (line.y > page.height * HEAD_ZONE ||
      line.numbered === true ||
      SECTION_NAME.test(line.text.trim())) &&
    (open ||
      line.width < volume.column * HEADING_WIDTH ||
      line.size > volume.textSize * HEADING_SIZE);
  const reading = centred ? headingLineOf(line.text, line.size) : null;
  // A numeral read apart from its title on one line names a chapter, as a
  // chapter named in words does: no example's number.
  const read =
    reading?.kind === "chapter" && line.numbered === true
      ? { ...reading, named: true }
      : reading;
  // The line after a numeral, letter or part's name is its title, even where
  // the OCR read its capitals as small letters, or set in display type
  // across the column.
  const above = open ? last.lines.at(-1) : undefined;
  const titles =
    above !== undefined &&
    (above.kind === "part" ||
      above.kind === "chapter" ||
      above.kind === "letter" ||
      (above.kind === "caps" &&
        (above.misread === true || SECTION_NAME.test(above.text)))) &&
    (line.width < volume.column * TITLE_WIDTH ||
      line.size > volume.textSize * HEADING_SIZE ||
      // After a chapter named in words, a line short of the column is its
      // title; a numeral alone may stand above the text's first line.
      (above.kind === "chapter" &&
        above.named === true &&
        line.width < volume.column * HEADING_WIDTH) ||
      // A preface's or appendix's bare name takes the line below as title.
      (above.kind === "caps" &&
        SECTION_NAME.test(above.text) &&
        line.width < volume.column * HEADING_WIDTH) ||
      // A part's title runs on through lines larger than the text.
      (last?.kind === "heading" &&
        last.lines.some((heading) => heading.kind === "part") &&
        line.size > volume.textSize &&
        line.width < volume.column * HEADING_WIDTH));
  // A title set in display type, larger than the text, need not be in
  // capitals; Fraktur's display type has none to read.
  // Two text lines the OCR read as one are as large, but fill the column
  // between the lines around them; a title as wide stands apart from them.
  // A title of several lines stands apart as a whole; rules and ornaments
  // around it are not the text it stands apart from.
  const titleType = (other: Line): boolean =>
    other.size > volume.textSize * HEADING_SIZE;
  const isText = (other: Line): boolean =>
    /\p{L}/u.test(other.text) && other.size >= volume.textSize * NOTE_SIZE;
  const { first, end } = runAround(headless, index, titleType);
  const before = headless.slice(0, first).filter(isText).at(-1);
  const after = headless.slice(end + 1).find(isText);
  const top = headless[first]?.y ?? line.y;
  const bottom = headless[end]?.bottom ?? line.bottom;
  // A page set in large type throughout, a dedication, has no text for a
  // title to stand apart from. Display type's tall lines leave less space
  // between their boxes than a line's height; half of one is more than
  // text lines leave, even two the OCR read as one.
  const apart =
    (before !== undefined || after !== undefined) &&
    (before === undefined || top - before.bottom > titleSpace) &&
    (after === undefined || after.y - bottom > titleSpace);
  // A title opens with a capital, past a bracket or quotation mark; a
  // dedication's or a list's line does not.
  const display =
    /^[[(„"]?\p{Lu}/u.test(line.text) &&
    (apart ||
    // A title line well short of the column, on a page with text: two
    // text lines read as one fill it, and a dedication has no text.
    (line.width < volume.column * TITLE_WIDTH &&
      (before !== undefined || after !== undefined))
      ? line.size > volume.textSize * HEADING_SIZE
      : line.size > volume.textSize * DISPLAY_SIZE &&
        line.bottom - line.y > bodyHeight * DISPLAY_HEIGHT &&
        line.width < volume.column * HEADING_WIDTH);
  // A lettered title on one line opens a part: A. Die Physiokraten.
  const lettered = LETTERED_PART.exec(line.text);
  if (
    !open &&
    centred &&
    display &&
    lettered?.[1] &&
    lettered[2] &&
    isWordy(lettered[2], volume.spelling)
  ) {
    return [
      ...pieces,
      {
        kind: "heading",
        lines: [
          { kind: "part", text: lettered[1] },
          { kind: "caps", text: lettered[2], size: line.size, misread: true },
        ],
      },
    ];
  }
  const candidate: HeadingLine | null =
    read ??
    (centred && (titles || display)
      ? { kind: "caps", text: line.text, size: line.size, misread: true }
      : null);
  // A title is made of the work's words; a picture's scraps are not.
  const headingLine =
    candidate?.kind === "caps" &&
    !SECTION_NAME.test(candidate.text) &&
    line.corrected !== true &&
    !isWordy(candidate.text, volume.spelling)
      ? null
      : candidate;
  if (headingLine) {
    // A qualifier only qualifies a heading; alone it is running text.
    if (headingLine.kind !== "qualifier" || open) {
      // A numeral, letter or part's name opens the next heading.
      const continues =
        open &&
        (headingLine.kind === "caps" ||
          headingLine.kind === "qualifier" ||
          last.lines.every((above) => above.kind === "qualifier"));
      const closed = line.ends === true;
      return continues
        ? [
            ...pieces.slice(0, -1),
            { kind: "heading", lines: [...last.lines, headingLine], closed },
          ]
        : [
            ...pieces,
            {
              kind: "heading",
              // Articles stand under a topic set in heading type.
              lines:
                volume.datelined === true &&
                headingLine.kind === "caps" &&
                headingLine.size > volume.textSize * HEADING_SIZE
                  ? [{ kind: "part", text: "" }, headingLine]
                  : [headingLine],
              closed,
            },
          ];
    }
  }
  return null;
}

/**
 * One page read as heading blocks, text lines and note lines, in order. A
 * heading is a run of short centred lines: a numeral, a letter, a part's name,
 * lines in capitals, a qualifier in brackets.
 */
export function piecesOf(page: Page, volume: Volume): Piece[] {
  const headless = volume.numberedTitles
    ? bodyLines(page, volume).flatMap((line) =>
        // A heading the manifest names stays the line it names.
        headingOpeningOf(line, volume) === undefined
          ? numberedTitleApart(line, page, volume)
          : [line],
      )
    : bodyLines(page, volume);
  if (isPicture(headless)) return [];
  const layout = measurePage(page, volume, headless);
  const {
    bodySize,
    noteFrom,
    textLines,
    margin,
    opensParagraph,
    isBodyLine,
    isNamedNote,
  } = layout;
  const articleLines =
    volume.datelined === true
      ? articleLinesOf(textLines, page, volume, margin)
      : new Map<number, ArticleLine>();
  return headless.reduce<Piece[]>((earlier, line, index) => {
    // A section's numeral the scan lost stands above the line the manifest
    // names; the line stays the section's text.
    const lost = (volume.headingOpenings ?? []).find(
      (opening) =>
        opening.numeral !== undefined && line.text.startsWith(opening.opens),
    )?.numeral;
    const pieces: Piece[] =
      lost === undefined
        ? earlier
        : [
            ...earlier,
            {
              kind: "heading",
              lines: [{ kind: "chapter", numeral: lost }],
              closed: true,
            },
          ];
    if (index >= noteFrom) {
      // A line a correction read from the scan is the note's, however few
      // its words: l. c.
      if (
        !/\p{L}/u.test(line.text) ||
        isRule(line, bodySize) ||
        SIGNATURE.test(line.text) ||
        (line.corrected !== true &&
          (isEdgeNoise(line.text) ||
            (!isTableRow(line) && isScraps(line.text)) ||
            // Where the manifest names the notes, a line among them without
            // a word is a speck or a picture's scrap the OCR read as letters.
            (volume.notesNamed === true && isWordless(line.text))))
      ) {
        return pieces;
      }
      return [
        ...pieces,
        {
          kind: "note",
          text: line.text,
          // A note opens with its mark, its digit read amiss or lost; in
          // notes set as the text is, it is set in where the OCR lost its
          // mark; where the manifest names a page's notes, there alone.
          opens:
            volume.noteOpenings !== undefined
              ? isNamedNote(line) &&
                !(volume.noteRunsOn ?? []).some((opens) =>
                  line.text.startsWith(opens),
                )
              : NOTE_START.test(line.text) ||
                MARKED_NOTE_START.test(line.text) ||
                (volume.spacedNotes === true &&
                  line.x - margin > page.width * INDENT),
        },
      ];
    }
    if (
      line.size < volume.textSize * MARK_SIZE &&
      line.width < volume.column / 2
    ) {
      return pieces;
    }
    // A dictionary's article opens where the manifest names its headword,
    // which titles it; the line stays its first.
    const headword = (volume.headingOpenings ?? []).find(
      (opening) =>
        opening.title !== undefined && line.text.startsWith(opening.opens),
    )?.title;
    if (headword !== undefined) {
      return [
        ...pieces,
        {
          kind: "heading",
          lines: [
            { kind: "article" },
            { kind: "caps", text: headword, size: line.size },
          ],
          closed: true,
        },
        { kind: "text", text: line.text, opens: true },
      ];
    }
    // A table's row is text, however large the OCR read the line it fixes,
    // and so is a line the manifest names as opening a paragraph.
    if (isBodyLine(line)) {
      return [
        ...pieces,
        { kind: "text", text: line.text, opens: opensParagraph(line, index) },
      ];
    }
    const article = articleLines.get(index);
    if (article !== undefined) return withArticleLine(pieces, line, article);
    const manifestHeading = withNamedHeading(pieces, line, volume);
    if (manifestHeading) return manifestHeading;
    // An article without a title of its own opens with its dateline, which
    // titles it; the paragraph keeps it.
    const inline =
      volume.datelined === true && line.x - margin > page.width * INDENT
        ? INLINE_DATELINE.exec(line.text)?.[1]
        : undefined;
    if (inline !== undefined) {
      return [
        ...pieces,
        {
          kind: "heading",
          lines: [
            { kind: "article" },
            { kind: "caps", text: inline, size: line.size, misread: true },
          ],
          closed: true,
        },
        { kind: "text", text: line.text, opens: true },
      ];
    }
    const heading =
      withSubsection(layout, pieces, line, index) ??
      withDisplayHeading(layout, pieces, line, index);
    if (heading) return heading;
    if (SIGNATURE.test(line.text) || isEdgeNoise(line.text)) return pieces;
    // Scraps without a word, away from the margin or several of them, are
    // marks on the scan, such as a rule read as letters; not a line's end.
    // A table's row read from the scan is no scrap.
    if (
      !isTableRow(line) &&
      isWordless(line.text) &&
      (Math.abs(line.x - margin) > page.width * INDENT || isScraps(line.text))
    ) {
      return pieces;
    }
    return [
      ...pieces,
      {
        kind: "text",
        text: line.text,
        opens: opensParagraph(line, index),
      },
    ];
  }, []);
}
