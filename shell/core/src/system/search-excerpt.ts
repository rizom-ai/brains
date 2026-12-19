import { selectTextProvider } from "@brains/ai-service";

/**
 * The most of an entity's text a search result carries. A longer entity's
 * result carries the sections that match the query instead, so a search over
 * long documents costs the agent what it asked about, not every page whole.
 */
export const MAX_SEARCH_CONTENT_CHARS = 3_000;

/** How much of the index one search hands the model. */
export interface SearchBudget {
  /** Hits when the model names no limit. */
  limit: number;
  /** Most hits, whatever limit the model names; absent leaves its limit. */
  maxLimit?: number | undefined;
  /** Longest body a hit carries whole; a longer one becomes its matching sections. */
  excerptChars: number;
}

export const DEFAULT_SEARCH_BUDGET: SearchBudget = {
  limit: 10,
  excerptChars: MAX_SEARCH_CONTENT_CHARS,
};

/**
 * A local text model reads results at a few hundred tokens a second: ten
 * 3,000-character hits cost it half a minute before it answers. Five hits of
 * 800 characters each keep the answer grounded; system_get reads the rest.
 */
export const LOCAL_MODEL_SEARCH_BUDGET: SearchBudget = {
  limit: 5,
  maxLimit: 5,
  excerptChars: 800,
};

/** The search budget for the brain's text model. */
export function searchBudgetFor(model: string | undefined): SearchBudget {
  return model !== undefined && selectTextProvider(model) === "local"
    ? LOCAL_MODEL_SEARCH_BUDGET
    : DEFAULT_SEARCH_BUDGET;
}

const GAP = "\n\n…\n\n";
const STOP_WORDS = new Set([
  "about",
  "and",
  "are",
  "can",
  "does",
  "for",
  "from",
  "how",
  "into",
  "the",
  "this",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with",
  "you",
  "your",
]);

const WORD = /[\p{L}\p{N}]+/gu;

/** Use the same terms for ranking a section and locating the match inside it. */
function term(token: string): string | undefined {
  const word = token.toLowerCase();
  if (word.length < 3 || STOP_WORDS.has(word)) return undefined;
  return word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
}

function words(text: string): Set<string> {
  return new Set(
    Array.from(text.matchAll(WORD), ([token]) => term(token)).filter(
      (word): word is string => word !== undefined,
    ),
  );
}

interface Section {
  index: number;
  heading: string;
  text: string;
  paragraph?: string;
}

const HEADING = /^#{1,6}\s/;
const FENCE = /^\s*(```|~~~)/;

/** A Markdown body cut at its headings; a fenced block never splits. */
function sections(body: string): Section[] {
  const lines = body.split("\n");
  // One pass, so a long text costs its length: the lines that open a section.
  const { starts } = lines.reduce<{ inFence: boolean; starts: number[] }>(
    (state, line, index) => {
      if (!state.inFence && index > 0 && HEADING.test(line)) {
        state.starts.push(index);
      }
      if (FENCE.test(line)) state.inFence = !state.inFence;
      return state;
    },
    { inFence: false, starts: [] },
  );
  const bounds = [0, ...starts, lines.length];
  return bounds
    .slice(0, -1)
    .map((from, position) =>
      lines
        .slice(from, bounds[position + 1])
        .join("\n")
        .trim(),
    )
    .filter((text) => text.length > 0)
    .map((text, index) => ({
      index,
      heading: HEADING.test(text) ? (text.split("\n")[0] ?? "") : "",
      text,
    }));
}

/** A heading counts twice. Break ties by distinct terms: a title with
 * one matching word shouldn't hide a passage containing both. */
function relevance(
  query: Set<string>,
  section: Section,
): { score: number; coverage: number } {
  const heading = words(section.heading);
  const text = words(section.text);
  const asked = [...query];
  const coverage = asked.filter((word) => text.has(word)).length;
  const bonus = asked.filter((word) => heading.has(word)).length;
  return { score: coverage + bonus, coverage };
}

/** The start of a text within `maxChars`, cut at a word and marked. */
function cut(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 0) return "";
  const head = text.slice(0, maxChars - 1);
  // Lists and transcripts need not have spaces. Don't lose the entire
  // passage to a long final token, or split a surrogate pair at the cut.
  const boundary = Math.max(head.lastIndexOf(" "), head.lastIndexOf("\n"));
  const end = boundary >= head.length * 0.75 ? boundary : head.length;
  return `${head
    .slice(0, end)
    .replace(/[\uD800-\uDBFF]$/u, "")
    .trimEnd()}…`;
}

/**
 * The sections of a Markdown body that best match a query, within
 * `maxChars`, in document order with the gaps between them marked. With no
 * matching section, the body's start.
 */
export function matchingSections(
  body: string,
  query: string,
  maxChars: number = MAX_SEARCH_CONTENT_CHARS,
): string {
  return bestOf(body, sections(body), query, maxChars);
}

/** A passage of plain text runs about this long before it is split. */
const PASSAGE_CHARS = 600;

/**
 * Plain text cut into passages: its paragraphs, and a long paragraph, such
 * as a PDF page read as one line, at sentence ends near the passage length.
 */
function passages(text: string): Section[] {
  return text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter((paragraph) => paragraph.length > 0)
    .flatMap((paragraph) =>
      paragraph
        .split(/(?<=[.!?])\s+/)
        .reduce<string[]>((pieces, sentence) => {
          const last = pieces.at(-1);
          return last !== undefined && last.length < PASSAGE_CHARS
            ? [...pieces.slice(0, -1), last ? `${last} ${sentence}` : sentence]
            : [...pieces, sentence];
        }, [])
        .map((passage) => ({ paragraph, passage })),
    )
    .map(({ paragraph, passage }, index) => ({
      index,
      heading: "",
      text: passage,
      paragraph,
    }));
}

/**
 * The passages of a plain text, such as the text read from a file, that
 * best match a query, within `maxChars`, in reading order with the gaps
 * between them marked. With no matching passage, the text's start.
 */
export function matchingPassages(
  text: string,
  query: string,
  maxChars: number = MAX_SEARCH_CONTENT_CHARS,
): string {
  return bestOf(text, passages(text), query, maxChars);
}

/** A single section can be an entire note. Find the cluster with the most
 * distinct query terms, reserving half the window for surrounding context.
 * The heading identifies the section, not the location of the answer. */
function matchingWindow(
  section: Section,
  asked: Set<string>,
  maxChars: number,
): string {
  const { heading } = section;
  // A synthetic passage break can separate a question from its answer.
  // Use the original paragraph for context when only one passage fits.
  const text = section.paragraph ?? section.text;
  if (text.length <= maxChars) return text;
  const label = heading.length + GAP.length < maxChars / 4 ? heading : "";
  const prefix = label ? label + GAP : "… ";
  const room = maxChars - prefix.length;
  const body = text.slice(label.length);
  const { count, center } = Array.from(body.matchAll(WORD)).reduce<{
    recent: Map<string, number>;
    count: number;
    center: number;
  }>(
    (state, match) => {
      const word = term(match[0]);
      if (!word || !asked.has(word)) return state;
      const end = match.index + match[0].length;
      // The last occurrence per word, ordered by position, within half the
      // room of this match. Positions only grow, so the far ones lead.
      const recent = new Map(
        [
          ...[...state.recent].filter(([key]) => key !== word),
          [word, match.index] as const,
        ].filter(([, start]) => end - start <= room / 2),
      );
      return recent.size > state.count
        ? {
            recent,
            count: recent.size,
            center: Math.floor(
              ((recent.values().next().value ?? match.index) + end) / 2,
            ),
          }
        : { ...state, recent };
    },
    { recent: new Map(), count: 0, center: 0 },
  );
  const from = center - Math.floor(room / 2);
  if (from <= 0 || !count) return cut(text, maxChars);
  // Prefer a complete sentence or line, without skipping the match itself.
  const margin = body.slice(from, from + Math.floor(room / 4));
  const boundary = margin.search(/\n|(?<=[.!?])\s/u);
  const space = boundary >= 0 ? boundary : margin.search(/\s/u);
  const start = from + Math.max(0, space);
  const rest = body
    .slice(start)
    .replace(/^[\uDC00-\uDFFF]/u, "")
    .trimStart();
  return prefix + cut(rest, room);
}

/** The parts of a text that best match a query, within `maxChars`. */
function bestOf(
  body: string,
  parts: Section[],
  query: string,
  maxChars: number,
): string {
  if (body.length <= maxChars) return body;
  const asked = words(query);
  const ranked = parts
    .map((section) => ({ section, ...relevance(asked, section) }))
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.coverage - a.coverage ||
        a.section.index - b.section.index,
    )
    .map(({ section }) => section);
  const [best] = ranked;
  if (!best) return cut(body.trim(), maxChars);
  if (best.text.length > maxChars) return matchingWindow(best, asked, maxChars);

  // Each kept section costs its text and, at most, the gap before it.
  const { kept } = ranked.reduce<{ used: number; kept: Section[] }>(
    (state, section) => {
      const cost =
        section.text.length + (state.kept.length > 0 ? GAP.length : 0);
      return state.used + cost <= maxChars
        ? { used: state.used + cost, kept: [...state.kept, section] }
        : state;
    },
    { used: 0, kept: [] },
  );
  if (kept.length === 1 && best.paragraph) {
    return matchingWindow(best, asked, maxChars);
  }
  return kept
    .sort((a, b) => a.index - b.index)
    .map((section, position, ordered) => {
      const previous = ordered[position - 1];
      if (!previous) return section.text;
      const joint = section.index === previous.index + 1 ? "\n\n" : GAP;
      return `${joint}${section.text}`;
    })
    .join("");
}
