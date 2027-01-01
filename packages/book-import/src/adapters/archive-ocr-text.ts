import type { Line, Page } from "./archive-ocr-scan";

/**
 * No type is set this small: a short line the OCR measures so is a rule or
 * an ornament read as scraps, at most this share of the text's size. A full
 * line measured so is text on a curved page.
 */
export const MARK_SIZE = 0.4;
/** So many tokens without a word among them are scraps, not a short last line. */
const SCRAP_TOKENS = 3;
/** A citation's token: an abbreviation, a numeral or a page number, with its brackets. */
const CITATION_TOKEN =
  /^[([„“]*(?:\p{L}{1,2}\.|[IVXLC]+\.?|\d+(?:[.,—–-]\d+)*[.,;:]?)[)\]“”.,;:]*$/u;

/** A note's mark opening its line: a superscript figure, bracketed or not, or a figure or asterisks before a bracket. */
const LEADING_NOTE_MARK = /^(?:[¹²³⁴⁵⁶⁷⁸⁹⁰]+\)?|ı\)|\d{1,2}\)|\*+\))\s+/u;

/**
 * A citation set alone, all abbreviations and numbers: (l. c. S. 114, 115.),
 * or a note that only refers back, after its mark: ¹ l. c.; ² A. a. O. A
 * number without an abbreviation is a margin's page number.
 */
function isCitation(text: string): boolean {
  const marked = LEADING_NOTE_MARK.test(text);
  const rest = text.replace(LEADING_NOTE_MARK, "");
  return (
    (marked || /\d/.test(rest)) &&
    /(?<![\p{L}\d])\p{L}{1,2}\./u.test(rest) &&
    rest.split(" ").every((token) => CITATION_TOKEN.test(token))
  );
}

/**
 * A token that reads as a word: a roman numeral or an abbreviation (USW.),
 * or three letters running,
 * a small one among them or four capitals; one letter over and over (EEE)
 * is a rule the OCR read as letters.
 */
function isWordToken(token: string): boolean {
  const run = token.match(/\p{L}{3,}/u)?.[0];
  if (run === undefined) return false;
  if (/^[IVXLCDM]+$/u.test(run) || /^\p{L}+\.$/u.test(token)) return true;
  return (
    !/^(\p{L})\1*$/iu.test(run) && (/\p{Ll}/u.test(run) || run.length >= 4)
  );
}

/** A row of metrical signs, as a scheme above verse sets them: – ⏑ ⏑ –́. */
const METRICAL = /[⏑⏒⏓]|–\u0301/u;

/** A line of marks without words, citations or metrical signs. */
export function isWordless(text: string): boolean {
  return (
    !text.split(/\s+/u).some(isWordToken) &&
    !isCitation(text) &&
    !METRICAL.test(text)
  );
}

/** A line of several tokens and no word among them: a rule read as letters. */
export function isScraps(text: string): boolean {
  return isWordless(text) && text.split(" ").length >= SCRAP_TOKENS;
}

/** A page whose lines are mostly not words holds a picture, not text. */
const CLEAN_LINES = 0.5;
/**
 * The printer's signature at a sheet's foot: the volume by its authors'
 * names, a comma after the first or more names after it, and numeral
 * (Freud, XIII; Marx, Engels, Lassalle. II; Marx-Engels' Schriften. II;
 * Freud's with its sheet number read as a scrap: Freud, XI. ß),
 * the sheet's number after it, the
 * numeral and the number however misread. A single word with a stop and a stray mark
 * (Gesetz. |) is a line's end.
 */
export const SIGNATURE: RegExp =
  /^(?:\p{Lu}\s+)?Freud\s*[,.]?\s*[IVXLlx1|J\]EitU]{1,5}\.?[,.]?\s*\S{0,3}\s*$|^(?:Freud\s*[,.]?|\p{Lu}\p{L}*\s*,(?:\s*\p{Lu}\p{L}*\s*[,.]){0,3}|\p{Lu}\p{L}*\s*\.(?:\s*\p{Lu}\p{L}*\s*[,.]){1,3}|\p{Lu}[\p{L}'’-]*-[\p{L}'’-]+\s+\p{Lu}\p{L}*\s*\.)\s*[IVXLl1|J]+\.?[,.]?\s*[\dIl|]*\s*$/u;
export const NOTE_START: RegExp = /^(?:ı|\d+|\*+)\)/;
/** A note marked by asterisks: *) or **). */
export const STAR_NOTE_START: RegExp = /^\*+\)/;
/** A note's mark, its digit read as ½ or lost: ½) 1 Frank ist 8 Sgr. */
export const MARKED_NOTE_START: RegExp = /^(?:[ı½¹²³]|\d{1,2})?\)\s/u;
/** The OCR reads the superscript note marker 1) as a dotless i. */
const OCR_NOTE_MARKER = /ı\)|(?<![\p{L}\d])\\\)/gu;

/**
 * A rule: a line without letters, or one set as small as no type is, its
 * dashes read with a letter or two among them.
 */
export function isRule(line: Line, bodySize: number): boolean {
  const signs = line.text.match(/[\p{L}\d]/gu) ?? [];
  const dashes = line.text.match(/[—–-]/gu) ?? [];
  return (
    // A rule runs across the line; a speck of a mark stands no wider than tall.
    (signs.length === 0 && line.width > line.bottom - line.y) ||
    (line.size < bodySize * MARK_SIZE && dashes.length > signs.length * 2)
  );
}

/**
 * A line's text with the bars the OCR read made what they stand for: an l
 * before „. c.“ (l. c.), a 1 opening figures (1905), else a speck at the
 * line's edge, between words or inside one.
 */
function withoutBars(text: string): string {
  return text
    .replace(/(?<![\p{L}\d])\|[.,]\s?c\./gu, "l. c.")
    .replace(/(?<![\p{L}\d|])\|(?=\d{2,})/gu, "1")
    .replace(/(?<=\p{L})\|(?=\p{Ll})/gu, "")
    .replace(/\s*\|\s*/gu, " ")
    .replace(/\s{2,}/gu, " ")
    .trim();
}

/** A page's lines without the bars the OCR read, but in a table's rows read from the scan; a line of bars alone is gone. */
export function debarred(page: Page): Page {
  return {
    ...page,
    lines: page.lines.flatMap((line) => {
      if (isTableRow(line) || !line.text.includes("|")) return [line];
      const text = withoutBars(line.text);
      return text === "" ? [] : [{ ...line, text }];
    }),
  };
}

/** A table's row read from the scan, its cells parted by bars. */
export function isTableRow(line: Line): boolean {
  return line.corrected === true && /\s\|\s|^\[?\p{L}*\]? \|/u.test(line.text);
}

/** Capitals from the facing page can appear at the edge of the scan. */
export function isEdgeNoise(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const capitals = text.match(/\p{Lu}/gu) ?? [];
  return letters.length >= 6 && capitals.length / letters.length > 0.6;
}

/** A token that reads as a word of three letters or more, with its punctuation. */
const WORDLIKE = /^[„“"‚‘'(»«]*\p{L}{3,}[\p{L}-]*[.,;:!?“"'’)»«]*$/u;

/** A line mostly of words, or one a correction read from the scan: text or a heading, not a picture's scraps. */
function isClean(line: Line): boolean {
  const tokens = line.text.split(" ");
  return (
    line.corrected === true ||
    tokens.filter((token) => WORDLIKE.test(token)).length / tokens.length >= 0.5
  );
}

/** A page mostly of scraps: a picture printed among the pages. */
export function isPicture(lines: Line[]): boolean {
  return (
    lines.length > 0 &&
    lines.filter(isClean).length / lines.length < CLEAN_LINES
  );
}

/** The OCR reads a note marker, a 1 beside digits, and an i, as a dotless i. */
export function normalised(text: string): string {
  return (
    text
      // A dot the OCR set before a word inside the line is a speck.
      .replace(/(?<=\s)\.(?=\p{Ll})/gu, "")
      .replace(OCR_NOTE_MARKER, "¹)")
      // Some scans' OCR prints a line's closing hyphen as ¬.
      .replace(/(?<=\p{L})¬$/u, "-")
      // An apostrophe the OCR read twice, straight and curved: qu'’il.
      .replace(/(?<=\p{L})(?:'’|’')(?=\p{L})/gu, "’")
      .replace(/(?<=\d)ı|ı(?=\d)/g, "1")
      .replace(/ı/g, "i")
      // A capital umlaut the OCR read twice, small and capital: üÜber.
      .replace(/([äöü])([ÄÖÜ])/gu, (pair, small: string, capital: string) =>
        small.toUpperCase() === capital ? capital : pair,
      )
      // A year of the 1800s or 1900s the OCR read as i, g and o for 1, 9 and 0.
      .replace(/(?<![\p{L}\d])[1i][89g][\dgoi]{2}(?![\p{L}\d])/gu, (year) =>
        /\p{L}/u.test(year)
          ? year.replace(/i/g, "1").replace(/g/g, "9").replace(/o/g, "0")
          : year,
      )
      // A year read with a g between its century and its decade: 18g91.
      .replace(/(?<![\p{L}\d])(1[89])g(\d{2})(?![\p{L}\d])/gu, "$1$2")
      // Or with 19 read as ig and its 9 or 1 read twice: ig918, ig119.
      .replace(/(?<![\p{L}\d])ig[91](\d{2})(?![\p{L}\d])/gu, "19$1")
      // 11, 19 and 10 read as ii, ig and io before a span of time.
      .replace(
        /(?<![\p{L}\d])(?:ii|ig|io)(?= (?:Uhr|Monate|Monaten|Jahre|Jahren|Wochen|Tage|Tagen)\b)/gu,
        (figure) => ({ ii: "11", ig: "19", io: "10" })[figure] ?? figure,
      )
      // A first read as i before a month or a volume's part; d. i. is "that is".
      .replace(
        /(?<![\p{L}\d.] ?|d\. )i\.(?= (?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Aufl|Teil|Bd|Band|Halbbd|Heft|Jahrg)\b)/gu,
        "1.",
      )
      // A double quotation mark read as two single ones, or two commas.
      .replace(/‚‚|,,(?=[\p{L}\d])/gu, "„")
      .replace(/‘‘/g, "“")
      // A „ quotation closed with a single mark, where no single quotation
      // opened inside or just before it and no double mark closes it later
      // in the line.
      .replace(/(?<!‚)„([^“‘‚„]*?)‘(?![\p{L}])(?![^„]*“)/gu, "„$1“")
      // Loco citato read with a figure one, a capital I or J, or a capital C;
      // J. C. is a name's initials. A page's p. read with a dash.
      .replace(
        /(?<![\p{L}\d])(?:[1I]\.( ?)[cC]|l\.( ?)C|J\.( ?)c)\.(?!\p{L})/gu,
        (_, a = "", b = "", c = "") => `l.${a}${b}${c}c.`,
      )
      .replace(/(?<![\p{L}\d])p- (?=[\dIVXLC])/gu, "p. ")
      // dgl. read without its stop, and an initial O read with a zero.
      .replace(/(?<![\p{L}])dgl(?![.\p{L}])/gu, "dgl.")
      .replace(/(?<![\p{L}\d])O0\.(?!\d)/gu, "O.")
      // Sch split from the rest of its word: Sch wierigkeiten.
      .replace(/(?<![\p{L}])Sch (?=w\p{Ll})/gu, "Sch")
      // A W read as a backslash and a V, or as \WV; a backslash before a word
      // is a speck.
      .replace(/\\W?V(?=\p{L})/gu, "W")
      .replace(/\\(?=\p{L})/gu, "")
      // Es read as Fs, und as nnd or uud, wir as wif;
      .replace(/(?<![\p{L}])Fs(?= \p{Ll})/gu, "Es")
      .replace(/(?<![\p{L}])(?:nnd|uud)(?![\p{L}])/gu, "und")
      .replace(/(?<![\p{L}])wif(?![\p{L}])/gu, "wir")
      // sei, und, aus, zu, auf, ab and als read with a speck: sel, ünd, äus,
      // zü, äuf, äb, äls.
      .replace(
        /(?<= )(?:sel|ünd|äus|zü|äuf|äb|äls)(?![\p{L}])/gu,
        (word) =>
          ({
            sel: "sei",
            ünd: "und",
            äus: "aus",
            zü: "zu",
            äuf: "auf",
            äb: "ab",
            äls: "als",
          })[word] ?? word,
      )
      // Freud's italic Vbw, the Gradiva's Zoë, and daß and muß, which the OCR misreads.
      .replace(/(?<![\p{L}\d])[YF/7](?=bw(?![\p{L}]))/gu, "V")
      .replace(/(?<![\p{L}\d])(?:YD|vd)w(?![\p{L}])/gu, (word) =>
        word === "YDw" ? "Vbw" : "vbw",
      )
      // The italic W of W-Bw read with a #; Ich read with an l before it.
      .replace(/(?<![\p{L}\d])W#/gu, "W")
      .replace(/(?<![\p{L}])lI(?=ch)/gu, "I")
      // An enumeration's β read as ß, which never stands alone.
      .replace(/(?<![\p{L}] ?)ß\)/gu, "β)")
      .replace(/(?<![\p{L}])Zo(?:6?&|@|£|ë@)/gu, "Zoë")
      .replace(/(?<![\p{L}])(?:da[bl]|dal3)(?= [\p{Ll}„]|$)/gu, "daß")
      .replace(/(?<![\p{L}])mub(?=[ ,.;]|$)/gu, "muß")
      // An umlaut standing alone is a speck the facing page left.
      .replace(/^[öů][‚,]?\s+|\s+[öů][‚,]?(?=\s|$)/gu, "")
      // So is an underscore standing alone, and a backslash: a pencil mark.
      .replace(/^_+\s+|\s+_+(?=\s|$)/gu, "")
      .replace(/^\\+\s+|\s+\\+(?=\s|$)|^\\+$/gu, "")
      // So is one letter over and over standing between words (EEE, nn).
      .replace(
        /^(?:[Ee]{2,}|[Nn]{2,}|R{2,}|T{2,}|o{2,})[,.;:]?\s+|\s+(?:[Ee]{2,}|[Nn]{2,}|R{2,}|T{2,}|o{2,})[,.;:]?(?=\s|$)/gu,
        "",
      )
      // A double hyphen inside a word is its hyphen, the Fraktur one.
      .replace(/(?<=\S)-?⸗+-?(?=\S)/gu, "-")
      // A double hyphen between spaces before a figure is an equals sign; before
      // a word it is a ditto mark, and at the line's end a break.
      .replace(/(?<=\S) ⸗ (?=[\d½¼¾⅓⅔⅛⅕])/gu, " = ")
      // The Fraktur model reads a plus and an equals sign at full width,
      // and a pound after a figure as an ampersand,
      .replace(/＋/g, "+")
      .replace(/＝/g, "=")
      .replace(/(?<=(?:^|[^\p{L}\d])[\d½¼¾⅓⅔⅛⅕⅖⅗⅙⅚⅐⁄¹²³⁰-⁹₀-₉]+ ?)&/gu, "£")
      // and as a quotation mark standing apart after a figure, before no word.
      .replace(
        /(?<=(?:^|[^\p{L}\d])[\d½¼¾⅓⅔⅛⅕⅖⅗⅙⅚⅐⁄¹²³⁰-⁹₀-₉]+ )[«„“](?=[\s,.;:)\]]|$)/gu,
        "£",
      )
  );
}
