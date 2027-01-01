import { Window } from "happy-dom";

export interface Line {
  x: number;
  y: number;
  bottom: number;
  width: number;
  size: number;
  text: string;
  /** A title set on its numeral's line: the heading ends with it. */
  ends?: boolean;
  /** Read from a line of numeral and title, which no running head is. */
  numbered?: boolean;
  /** Set by a correction: read by eye, its words are the work's. */
  corrected?: boolean;
  /** Where each of its words starts, as the OCR placed them. */
  starts?: number[];
  /** Where each of its words ends, as the OCR placed them. */
  wordEnds?: number[];
}

export interface Page {
  /** The scan leaf, as archive.org numbers its pages. */
  leaf: number;
  /** The printed number the scan's reading gives the page, where it gives one. */
  pageno: number | null;
  /** The front matter's roman number the scan's reading gives the page, where it gives one. */
  frontPageno: number | null;
  width: number;
  height: number;
  lines: Line[];
}

const LINE_SELECTOR = ".ocr_line, .ocr_header, .ocr_caption, .ocr_textfloat";
/** Running heads sit in the top tenth of the page. */
export const HEAD_ZONE = 0.1;
/** A centred heading's middle sits this close to the page's middle. */
export const CENTRE = 0.08;

/** Share of a line's height a piece must overlap to stand on that line. */
const SAME_LINE = 0.3;

/**
 * The OCR sometimes splits one printed line into pieces, and where the page
 * curves a piece sits lower than its line; read in order of height, a piece
 * right of the line before that overlaps it in height is that line.
 */
function joinSplitLines(lines: Line[]): Line[] {
  return [...lines]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .reduce<Line[]>((joined, line) => {
      const last = joined.at(-1);
      if (
        last &&
        line.x > last.x + last.width &&
        line.y < last.bottom - (last.bottom - last.y) * SAME_LINE
      ) {
        return [
          ...joined.slice(0, -1),
          {
            ...last,
            width: line.x + line.width - last.x,
            bottom: Math.max(last.bottom, line.bottom),
            text: `${last.text} ${line.text}`,
            starts: [...(last.starts ?? []), ...(line.starts ?? [])],
            wordEnds: [...(last.wordEnds ?? []), ...(line.wordEnds ?? [])],
          },
        ];
      }
      return [...joined, line];
    }, []);
}

const ROMAN: ReadonlyArray<readonly [number, string]> = [
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function roman(value: number): string {
  return ROMAN.reduce(
    ({ rest, text }, [size, numeral]) => ({
      rest: rest % size,
      text: text + numeral.repeat(Math.floor(rest / size)),
    }),
    { rest: value, text: "" },
  ).text;
}

const ROMAN_VALUES: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };

/** A roman numeral's value: a smaller numeral before a larger subtracts. */
export function romanValue(numeral: string): number {
  const values = [...numeral].map((letter) => ROMAN_VALUES[letter] ?? 0);
  return values.reduce(
    (sum, value, index) =>
      sum + (value < (values[index + 1] ?? 0) ? -value : value),
    0,
  );
}

function numbers(title: string, key: string): number[] {
  const match = new RegExp(`${key} ([\\d. -]+)`).exec(title);
  return match?.[1] ? match[1].trim().split(/\s+/).map(Number) : [];
}

/** A word as the hOCR gives it: its text and its box. */
interface ReadWord {
  textContent: string;
  getAttribute(name: string): string | null;
}

/** A scan's edge: this share of its width from either side. */
const SCAN_EDGE = 0.01;

/**
 * The page edge's shadow, read as a glyph: a line's first or last word, of
 * one letter or figure at most, touching the scan's edge beside the line's
 * other words.
 */
function isEdgeShadow(
  word: ReadWord,
  index: number,
  words: ReadWord[],
  width: number,
): boolean {
  if (words.length < 2) return false;
  if (index !== 0 && index !== words.length - 1) return false;
  if (!/^[^\s\p{L}\d]*[\p{L}\d]?[^\s\p{L}\d]*$/u.test(word.textContent.trim()))
    return false;
  const [left = 0, , right = 0] = numbers(
    word.getAttribute("title") ?? "",
    "bbox",
  );
  return index === 0
    ? left <= width * SCAN_EDGE
    : right >= width * (1 - SCAN_EDGE);
}

/** So many lines starting right of the page's middle tell where its right column starts. */
const COLUMN_LINES = 3;
/** The gutter's share of the page's width, left of the right column. */
const GUTTER = 0.01;
/** A space between words this near the gutter, as a share of the page's width, may part the columns. */
const GUTTER_NEAR = 0.08;
/** The space between columns is at least this many times a line's usual space between words. */
const COLUMN_SPACE = 2;

/**
 * A page set in two columns as one column, read down the left, then the
 * right: the head across the top stays as it stands; every other line goes
 * to the column it is set in, a line the OCR ran across both parted at the
 * gutter. The columns are stacked on half the page's height, the right
 * set where the left is, so the page reads as one narrow column.
 */
function inColumns(lines: Line[], width: number, height: number): Line[] {
  // The gutter stands just left of where the right column's lines start,
  // which the scan's margins may set off the page's middle.
  const rightStarts = lines
    .map((line) => line.x)
    .filter((x) => x > width * 0.3 && x < width * 0.8);
  const gutter =
    rightStarts.length >= COLUMN_LINES
      ? median(rightStarts) - width * GUTTER
      : width / 2;
  const top = Math.min(...lines.map((line) => line.y));
  const rowHeight = median(lines.map((line) => line.bottom - line.y));
  // The left column ends where its lines mostly do; a line that starts
  // past it, though left of the gutter, is the right column's, set out.
  const leftEnds = lines
    .filter((line) => line.x < width * 0.3 && line.x + line.width < gutter)
    .map((line) => line.x + line.width);
  const leftEnd = leftEnds.length >= COLUMN_LINES ? median(leftEnds) : gutter;
  const crosses = (line: Line): boolean =>
    line.x < Math.min(gutter, leftEnd) && line.x + line.width > gutter;
  // The head's row: the topmost, where a line runs across the gutter or a
  // page number stands alone.
  const headRow = lines.filter(
    (line) =>
      line.y < top + rowHeight * SAME_LINE && line.y < height * HEAD_ZONE,
  );
  const head = headRow.some((line) => crosses(line) || /^\d+$/u.test(line.text))
    ? headRow
    : [];
  const parted = lines
    .filter((line) => !head.includes(line))
    .flatMap((line): Array<{ line: Line; right: boolean }> => {
      const words = line.text.split(" ");
      const starts = line.starts ?? [];
      const ends = line.wordEnds ?? [];
      // Where the scan sits askew, the right column may start left of the
      // gutter: a line parts at a space between words near the gutter well
      // wider than its others, else where a word starts past the gutter.
      const spaces = starts.map((start, index) => ({
        index,
        space: start - (ends[index - 1] ?? start),
      }));
      const usual = median(
        spaces.filter(({ index }) => index > 0).map(({ space }) => space),
      );
      const widest = spaces
        .filter(
          ({ index, space }) =>
            index > 0 &&
            space > usual * COLUMN_SPACE &&
            Math.abs((starts[index] ?? 0) - gutter) < width * GUTTER_NEAR,
        )
        .sort((a, b) => b.space - a.space)[0];
      const at = widest?.index ?? starts.findIndex((start) => start >= gutter);
      if (!crosses(line) || at <= 0 || starts.length !== words.length) {
        return [{ line, right: line.x + line.width / 2 >= gutter }];
      }
      const split = starts[at] ?? gutter;
      return [
        {
          line: {
            ...line,
            width: gutter - line.x,
            text: words.slice(0, at).join(" "),
            starts: starts.slice(0, at),
            wordEnds: ends.slice(0, at),
          },
          right: false,
        },
        {
          line: {
            ...line,
            x: split,
            width: line.x + line.width - split,
            text: words.slice(at).join(" "),
            starts: starts.slice(at),
            wordEnds: ends.slice(at),
          },
          right: true,
        },
      ];
    });
  const margin = (right: boolean): number =>
    Math.min(
      ...parted
        .filter((part) => part.right === right)
        .map((part) => part.line.x),
    );
  const shift = margin(true) - margin(false);
  const placed = (line: Line, right: boolean): Line => {
    const y = (value: number): number =>
      Math.round(value / 2 + (right ? height / 2 : 0));
    const x = (value: number): number => (right ? value - shift : value);
    return {
      ...line,
      x: x(line.x),
      y: y(line.y),
      bottom: y(line.bottom),
      ...(line.starts ? { starts: line.starts.map(x) } : {}),
      ...(line.wordEnds ? { wordEnds: line.wordEnds.map(x) } : {}),
    };
  };
  return [
    ...head.map((line) => placed(line, false)),
    ...parted.map(({ line, right }) => placed(line, right)),
  ];
}

/** The scan's pages, each with its lines, position and type size. */
export function readPages(hocr: string, columns = false): Page[] {
  const window = new Window();
  try {
    const document = window.document;
    return hocr
      .split(/(?=<div class=['"]ocr_page['"])/)
      .slice(1)
      .map((chunk) => {
        document.body.innerHTML = chunk;
        const page = document.querySelector(".ocr_page");
        const [, , width = 1, height = 1] = numbers(
          page?.getAttribute("title") ?? "",
          "bbox",
        );
        const read = Array.from(document.querySelectorAll(LINE_SELECTOR))
          .map((element) => {
            const title = element.getAttribute("title") ?? "";
            const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = numbers(title, "bbox");
            const read = Array.from(element.querySelectorAll(".ocrx_word"));
            const kept = read.filter(
              (word, index) => !isEdgeShadow(word, index, read, width),
            );
            // A stray mark beside the line would move its edges; its words
            // of letters and digits place it.
            const words = kept
              .filter((word) => /[\p{L}\d]/u.test(word.textContent))
              .map((word) => numbers(word.getAttribute("title") ?? "", "bbox"));
            const left = Math.min(...words.map(([x = x0]) => x), x1);
            const right = Math.max(...words.map(([, , x = x1]) => x), x0);
            const placed = words.length > 0 && right > left;
            return {
              x: placed ? left : x0,
              y: y0,
              bottom: y1,
              width: placed ? right - left : x1 - x0,
              size: numbers(title, "x_size")[0] ?? 0,
              starts: kept
                .filter((word) => word.textContent.trim() !== "")
                .map(
                  (word) =>
                    numbers(word.getAttribute("title") ?? "", "bbox")[0] ?? x0,
                ),
              wordEnds: kept
                .filter((word) => word.textContent.trim() !== "")
                .map(
                  (word) =>
                    numbers(word.getAttribute("title") ?? "", "bbox")[2] ?? x1,
                ),
              text: (kept.length < read.length
                ? kept.map((word) => word.textContent).join(" ")
                : element.textContent
              )
                .replace(/\s+/g, " ")
                .trim(),
            };
          })
          .filter((line) => line.text.length > 0);
        const stated = (
          document.querySelector(".ocr_pageno")?.textContent ?? ""
        ).trim();
        const pageno = Number.parseInt(stated, 10);
        const columned = columns && read.length > 0;
        return {
          leaf: Number(/(\d+)$/.exec(page?.id ?? "")?.[1] ?? Number.NaN),
          pageno: Number.isNaN(pageno) ? null : pageno,
          frontPageno: /^[IVXLC]+$/u.test(stated) ? romanValue(stated) : null,
          width: columned ? width / 2 : width,
          height,
          lines: joinSplitLines(
            columned ? inColumns(read, width, height) : read,
          ),
        };
      });
  } finally {
    // Closing only releases the window's timers; parsing is already done.
    void window.happyDOM.close();
  }
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}
/**
 * The middle of the page's text column, where its full lines centre: the
 * scan may set the column off its own middle, the more so on a facing page.
 */
export function middleOf(page: Page): number {
  const full = page.lines.filter((line) => line.width > page.width / 2);
  return full.length > 0
    ? median(full.map((line) => line.x + line.width / 2))
    : page.width / 2;
}
