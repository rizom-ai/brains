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
