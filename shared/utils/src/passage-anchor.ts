/**
 * A passage of a text, kept by its words and not by its place, so it can be
 * found again after the text around it, or the passage itself, has changed.
 * Places are UTF-16 offsets, as editors count them.
 */
export interface PassageAnchor {
  /** The words of the passage. */
  quote: string;
  /** What stood directly before it, at most `PASSAGE_CONTEXT` long. */
  before: string;
  /** What stood directly after it, at most `PASSAGE_CONTEXT` long. */
  after: string;
}

/** Where a passage is in a text: from `from` up to, not including, `to`. */
export interface PassageRange {
  from: number;
  to: number;
}

/** How much of the text on either side of a passage an anchor keeps. */
export const PASSAGE_CONTEXT = 48;
/** The longest passage an anchor holds. */
export const PASSAGE_LENGTH = 2000;

/** The share of a passage that may differ and still be that passage. */
const TOLERANCE = 0.34;
/** Below this many characters a passage is only found word for word. */
const SHORTEST_CHANGED = 12;
/** The most work a search for a changed passage does: text × passage. */
const SEARCH_BUDGET = 40_000_000;
/** The shortest run of shared text that splits a change in two. */
const SHARED_RUN = 4;
/** The most work spent comparing two versions of a text: old × new. */
const FOLLOW_BUDGET = 60_000_000;
/** What a passage replaced where it stood may grow to, beyond its own size. */
const REPLACED_GROWTH = 3;
const REPLACED_SLACK = 80;
/** The share of a passage and its surroundings an edit must leave standing. */
const KEPT_AROUND = 0.4;

/**
 * The anchor of the passage at `range`. The range is narrowed to its words:
 * a passage does not begin or end in white space.
 */
export function makePassageAnchor(
  text: string,
  range: PassageRange,
): PassageAnchor {
  const narrowed = narrowToWords(text, range);
  if (!narrowed) throw new Error("The passage holds no words");
  if (narrowed.to - narrowed.from > PASSAGE_LENGTH) {
    throw new Error(`A passage is at most ${PASSAGE_LENGTH} characters`);
  }
  return {
    quote: text.slice(narrowed.from, narrowed.to),
    before: text.slice(
      Math.max(0, narrowed.from - PASSAGE_CONTEXT),
      narrowed.from,
    ),
    after: text.slice(narrowed.to, narrowed.to + PASSAGE_CONTEXT),
  };
}

/** The range without white space at its ends, or nothing if that is all. */
export function narrowToWords(
  text: string,
  range: PassageRange,
): PassageRange | undefined {
  if (
    !Number.isInteger(range.from) ||
    !Number.isInteger(range.to) ||
    range.from < 0 ||
    range.to > text.length ||
    range.from >= range.to
  ) {
    return undefined;
  }
  const words = text.slice(range.from, range.to);
  const lead = words.length - words.trimStart().length;
  const trail = words.length - words.trimEnd().length;
  const from = range.from + lead;
  const to = range.to - trail;
  return from < to ? { from, to } : undefined;
}

/**
 * Where the passage is in `text` now. Word for word if it is there, told
 * apart from the same words elsewhere by what stood around it; else the
 * nearest stretch that differs from it by no more than a third. Nothing when
 * the passage is gone.
 */
export function locatePassage(
  text: string,
  anchor: PassageAnchor,
): PassageRange | undefined {
  const { quote } = anchor;
  if (!quote || !text) return undefined;
  const exact = exactPassage(text, anchor);
  if (exact) return exact;
  const changed = changedPassage(text, quote);
  return changed && wholeMarks(text, changed);
}

/**
 * A stretch found by nearness can stop inside Markdown emphasis, when the
 * passage was read off the page without its marks: the range then takes in
 * the mark directly beside it that it opens or closes.
 */
function wholeMarks(text: string, range: PassageRange): PassageRange {
  const inside = text.slice(range.from, range.to);
  const unpaired = (run: string | undefined): run is string =>
    run !== undefined && inside.split(run).length % 2 === 0;
  const after = /^[*_~`]+/.exec(text.slice(range.to))?.[0];
  const before = /[*_~`]+$/.exec(text.slice(0, range.from))?.[0];
  return {
    from: unpaired(before) ? range.from - before.length : range.from,
    to: unpaired(after) ? range.to + after.length : range.to,
  };
}

function exactPassage(
  text: string,
  anchor: PassageAnchor,
): PassageRange | undefined {
  const { quote, before, after } = anchor;
  const starts = occurrences(text, quote);
  const best = starts.reduce<{ from: number; score: number } | undefined>(
    (found, from) => {
      const score =
        sharedEnd(text, from, before) +
        sharedStart(text, from + quote.length, after);
      return !found || score > found.score ? { from, score } : found;
    },
    undefined,
  );
  return best && { from: best.from, to: best.from + quote.length };
}

function occurrences(text: string, words: string): number[] {
  const literal = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...text.matchAll(new RegExp(literal, "g"))].map(
    (match) => match.index,
  );
}

/** How much of the end of `words` stands directly before `at` in `text`. */
function sharedEnd(text: string, at: number, words: string): number {
  return longest(Math.min(at, words.length), (length) =>
    text.endsWith(words.slice(words.length - length), at),
  );
}

/** How much of the start of `words` stands directly from `at` in `text`. */
function sharedStart(text: string, at: number, words: string): number {
  return longest(Math.min(text.length - at, words.length), (length) =>
    text.startsWith(words.slice(0, length), at),
  );
}

/** The largest length up to `most` that holds, when every shorter one does. */
function longest(most: number, holds: (length: number) => boolean): number {
  const within = (low: number, high: number): number => {
    if (low >= high) return low;
    const middle = Math.ceil((low + high) / 2);
    return holds(middle) ? within(middle, high) : within(low, middle - 1);
  };
  return within(0, most);
}

/**
 * The stretch of `text` nearest to `quote` by edits (a character added,
 * dropped or changed), if it is near enough. White space of any kind counts
 * as the same character, so a line break that became a space costs nothing.
 */
function changedPassage(text: string, quote: string): PassageRange | undefined {
  if (
    quote.length < SHORTEST_CHANGED ||
    text.length * quote.length > SEARCH_BUDGET
  ) {
    return undefined;
  }
  const allowed = Math.floor(quote.length * TOLERANCE);
  const haystack = codes(text);
  const needle = codes(quote);
  const end = nearestEnd(haystack, needle, allowed);
  if (end === undefined) return undefined;
  // The same search backwards from where it ends finds where it begins.
  const reach = Math.min(end, needle.length + allowed);
  const start = nearestEnd(
    haystack.subarray(end - reach, end).reverse(),
    needle.reverse(),
    allowed,
  );
  if (start === undefined) return undefined;
  return narrowToWords(text, wholeWords(text, { from: end - start, to: end }));
}

const WORD_START = /^[\p{L}\p{N}]+/u;
const WORD_END = /[\p{L}\p{N}]+$/u;
/** The longest word a found passage is widened by. */
const WORD_REACH = 64;

/**
 * The range widened so it neither begins nor ends inside a word: a word that
 * replaced another is taken whole, however little the two share.
 */
function wholeWords(text: string, range: PassageRange): PassageRange {
  const inside = text.slice(range.from, range.to);
  const lead = WORD_START.test(inside)
    ? (WORD_END.exec(
        text.slice(Math.max(0, range.from - WORD_REACH), range.from),
      )?.[0].length ?? 0)
    : 0;
  const trail = WORD_END.test(inside)
    ? (WORD_START.exec(text.slice(range.to, range.to + WORD_REACH))?.[0]
        .length ?? 0)
    : 0;
  return { from: range.from - lead, to: range.to + trail };
}

/** Characters as numbers, every kind of white space as one and the same. */
function codes(text: string): Uint16Array {
  return units(text).map((unit) =>
    unit === 10 || unit === 13 || unit === 9 || unit === 160 ? 32 : unit,
  );
}

/** Characters as numbers. */
function units(text: string): Uint16Array {
  return Uint16Array.from({ length: text.length }, (_, index) =>
    text.charCodeAt(index),
  );
}

/**
 * Where the stretch of `text` nearest to `words` ends, if it is within
 * `allowed` edits: the first such end among the nearest. Sellers' search,
 * one column of the table at a time.
 */
function nearestEnd(
  text: Uint16Array,
  words: Uint16Array,
  allowed: number,
): number | undefined {
  const size = words.length;
  let column = Uint32Array.from({ length: size + 1 }, (_, row) => row);
  let next = new Uint32Array(size + 1);
  let best = allowed + 1;
  let bestEnd: number | undefined;
  for (const [at, unit] of text.entries()) {
    next[0] = 0;
    for (const [row, word] of words.entries()) {
      const same = (column[row] ?? 0) + (word === unit ? 0 : 1);
      const dropped = (column[row + 1] ?? 0) + 1;
      const added = (next[row] ?? 0) + 1;
      next[row + 1] = Math.min(same, dropped, added);
    }
    const distance = next[size] ?? best;
    if (distance < best) {
      best = distance;
      bestEnd = at + 1;
    }
    [column, next] = [next, column];
  }
  return bestEnd;
}

/** A stretch that two versions of a text share, and where it is in each. */
interface SharedBlock {
  before: number;
  after: number;
  length: number;
}

/**
 * Where the passage at `range` in `before` is in `after`, followed through
 * the edit between the two. Words changed inside it are taken in; a passage
 * replaced where it stood becomes what replaced it. Nothing when it was
 * removed, or replaced by far more than it held.
 */
export function movePassage(
  before: string,
  after: string,
  range: PassageRange,
): PassageRange | undefined {
  return movePassages(before, after, [range])[0];
}

/** `movePassage` for several passages of one text, compared only once. */
export function movePassages(
  before: string,
  after: string,
  ranges: readonly PassageRange[],
): (PassageRange | undefined)[] {
  if (before === after) {
    return ranges.map((range) => narrowToWords(before, range));
  }
  const blocks = sharedBlocks(before, after);
  return ranges.map((range) => movedPassage(before, after, blocks, range));
}

function movedPassage(
  before: string,
  after: string,
  blocks: SharedBlock[],
  range: PassageRange,
): PassageRange | undefined {
  const passage = narrowToWords(before, range);
  if (!passage) return undefined;
  const from = moved(blocks, passage.from, "start", after.length);
  const to = moved(blocks, passage.to, "end", after.length);
  const found = narrowToWords(after, { from, to });
  if (!found) return undefined;
  // Little is left of it and of what stood around it: the text is another.
  const around = {
    from: Math.max(0, passage.from - PASSAGE_CONTEXT),
    to: Math.min(before.length, passage.to + PASSAGE_CONTEXT),
  };
  if (sharedWithin(blocks, around) < (around.to - around.from) * KEPT_AROUND) {
    return undefined;
  }
  // Nothing of it is left: it is what replaced it only if that is its size.
  const size = passage.to - passage.from;
  if (
    sharedWithin(blocks, passage) === 0 &&
    found.to - found.from > size * REPLACED_GROWTH + REPLACED_SLACK
  ) {
    return undefined;
  }
  return found;
}

/** How much of a stretch of the old text the new one still has. */
function sharedWithin(blocks: SharedBlock[], range: PassageRange): number {
  return blocks.reduce(
    (sum, block) =>
      sum +
      Math.max(
        0,
        Math.min(range.to, block.before + block.length) -
          Math.max(range.from, block.before),
      ),
    0,
  );
}

/**
 * Where a place in the old text is in the new one. Inside shared text it
 * moves along with it. Inside a change, the start of a passage goes to where
 * the change begins and its end to where the change ends, so the passage
 * takes in what changed within it.
 */
function moved(
  blocks: SharedBlock[],
  place: number,
  edge: "start" | "end",
  afterLength: number,
): number {
  const within = blocks.find((block) =>
    edge === "start"
      ? place >= block.before && place < block.before + block.length
      : place > block.before && place <= block.before + block.length,
  );
  if (within) return within.after + (place - within.before);
  if (edge === "start") {
    const earlier = blocks
      .filter((block) => block.before + block.length <= place)
      .at(-1);
    return earlier ? earlier.after + earlier.length : 0;
  }
  const later = blocks.find((block) => block.before >= place);
  return later ? later.after : afterLength;
}

/**
 * The stretches two versions share, in order: what they begin and end with,
 * then whole lines between those, then runs of characters within the lines
 * that changed. Each time the longest shared run is taken, and what lies on
 * either side of it is looked at the same way.
 */
function sharedBlocks(before: string, after: string): SharedBlock[] {
  const most = Math.min(before.length, after.length);
  const head = sharedStart(before, 0, after.slice(0, most));
  const tail = Math.min(sharedEnd(before, before.length, after), most - head);
  const old = { from: head, to: before.length - tail };
  const now = { from: head, to: after.length - tail };
  // One allowance for the whole comparison, spent run by run.
  const work = { left: FOLLOW_BUDGET };
  const lines = sharedLines(before, after, old, now, work);
  const text = { before: units(before), after: units(after) };
  // What lies between one run of shared lines and the next changed.
  const edges = [
    { before: old.from, after: now.from, length: 0 },
    ...lines,
    { before: old.to, after: now.to, length: 0 },
  ];
  const within = edges.slice(1).flatMap((next, index) => {
    const last = edges[index] ?? next;
    return [
      ...sharedRuns(
        text.before,
        text.after,
        { from: last.before + last.length, to: next.before },
        { from: last.after + last.length, to: next.after },
        SHARED_RUN,
        work,
      ),
      ...(next.length ? [next] : []),
    ];
  });
  return [
    ...(head ? [{ before: 0, after: 0, length: head }] : []),
    ...within,
    ...(tail
      ? [
          {
            before: before.length - tail,
            after: after.length - tail,
            length: tail,
          },
        ]
      : []),
  ];
}

/** A line of a text and where it begins. */
interface Line {
  text: string;
  at: number;
}

/** The lines of a stretch, each with the blank lines that follow it. */
function linesOf(text: string, range: PassageRange): Line[] {
  const lines =
    text.slice(range.from, range.to).match(/[^\n]*\n(?:[ \t\r]*\n)*|[^\n]+/g) ??
    [];
  return lines.reduce<Line[]>((found, line) => {
    const last = found.at(-1);
    found.push({
      text: line,
      at: last ? last.at + last.text.length : range.from,
    });
    return found;
  }, []);
}

/** The runs of whole lines two stretches share, as places in the texts. */
function sharedLines(
  before: string,
  after: string,
  old: PassageRange,
  now: PassageRange,
  work: Work,
): SharedBlock[] {
  const oldLines = linesOf(before, old);
  const nowLines = linesOf(after, now);
  // Every line gets a number, the same line the same one. A blank line is
  // like no other: it says nothing about where the lines around it went.
  const numbers = new Map<string, number>();
  const numberOf = (line: string): number => {
    const known = numbers.get(line);
    if (known !== undefined) return known;
    numbers.set(line, numbers.size + 1);
    return numbers.size;
  };
  const numbered = (lines: Line[], blank: number): Uint32Array =>
    Uint32Array.from(lines, (line, index) =>
      line.text.trim() ? numberOf(line.text) : blank - index,
    );
  return sharedRuns(
    numbered(oldLines, 0xffffffff),
    numbered(nowLines, 0x7fffffff),
    { from: 0, to: oldLines.length },
    { from: 0, to: nowLines.length },
    1,
    work,
  ).flatMap((run) => {
    const first = oldLines[run.before];
    const same = nowLines[run.after];
    const last = oldLines[run.before + run.length - 1];
    return first && same && last
      ? [
          {
            before: first.at,
            after: same.at,
            length: last.at + last.text.length - first.at,
          },
        ]
      : [];
  });
}

type Items = Uint16Array | Uint32Array;

/** What is left of the work a comparison may do. */
interface Work {
  left: number;
}

/**
 * The runs two stretches of items share, in order: the longest one of at
 * least `least` items, and the same again on either side of it.
 */
function sharedRuns(
  before: Items,
  after: Items,
  old: PassageRange,
  now: PassageRange,
  least: number,
  work: Work,
): SharedBlock[] {
  const run = longestRun(before, after, old, now, least, work);
  if (!run) return [];
  return [
    ...sharedRuns(
      before,
      after,
      { from: old.from, to: run.before },
      { from: now.from, to: run.after },
      least,
      work,
    ),
    run,
    ...sharedRuns(
      before,
      after,
      { from: run.before + run.length, to: old.to },
      { from: run.after + run.length, to: now.to },
      least,
      work,
    ),
  ];
}

/** The longest run two stretches share, if it has at least `least` items. */
function longestRun(
  before: Items,
  after: Items,
  old: PassageRange,
  now: PassageRange,
  least: number,
  work: Work,
): SharedBlock | undefined {
  const rows = old.to - old.from;
  const columns = now.to - now.from;
  if (rows < least || columns < least || rows * columns > work.left) {
    return undefined;
  }
  work.left -= rows * columns;
  const oldItems = before.subarray(old.from, old.to);
  const nowItems = after.subarray(now.from, now.to);
  let previous = new Uint32Array(columns + 1);
  let current = new Uint32Array(columns + 1);
  let best: SharedBlock | undefined;
  for (const [row, item] of oldItems.entries()) {
    for (const [column, other] of nowItems.entries()) {
      const length = item === other ? (previous[column] ?? 0) + 1 : 0;
      current[column + 1] = length;
      if (length > (best?.length ?? least - 1)) {
        best = {
          before: old.from + row + 1 - length,
          after: now.from + column + 1 - length,
          length,
        };
      }
    }
    [previous, current] = [current, previous];
  }
  return best;
}
