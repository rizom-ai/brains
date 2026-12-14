import { AI_JOB_SLOTS } from "./slots";
import {
  outlineHeadings,
  outlineWords,
  parsePaperstage,
  plainLabel,
  tidiedOutlineSchema,
  tidyOutlineInputSchema,
  tidyOutlineJobContract,
  type TidiedOutline,
  type TidyOutlineInput,
} from "@brains/paperstage-format";
import type {
  EntityEvalContext,
  EntityJobDeclaration,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { outlineChecks } from "../lib/generation";

/**
 * Tidying an outline into layers: a deck imported slide by slide carries
 * everything on each slide's face. Tidying moves its words into a
 * paperstage's layers, screen by screen, and changes none of them.
 */
const TIDY = `You tidy a paperstage outline into layers. A paperstage is a talk written as a markdown outline: "##" starts a screen, and the stage plays each screen's words as layers. This outline came from a slide deck, one slide a screen, so every screen carries everything on its face.

Every screen stays a screen. Keep every "##" heading word for word, in the same order, each still a "##" heading. Never merge two screens: a heading never becomes a bold line, and a slide that follows on from the one before stays its own screen. Never split a screen: add no "##" heading and no "---". A screen with no words under its heading stays as it is. Every line stays on its own screen.

Inside each screen, rearrange it so a room sees one idea at a time:
- Keep on the screen the one or two lines that carry its idea. Every screen that has words keeps at least one line on its face: never move all of a screen's lines behind it.
- Move figures and evidence behind their screen as detail: a "###" heading under the screen, the moved lines under it. A line that is mostly numbers (percentages, amounts, counts, durations) goes behind, unless that number is the screen's whole point. Give detail to the screens that need it, not to every screen.
- A list moves as one: keep a list of two or three short points on the screen, or move it behind whole. Never split a list of reasons, steps or points between the face and the detail. A table (lines like "- Region · Growth") is a list. A list or table that is all a screen says stays on its face: moving it behind would leave the screen empty.
- Where a screen's own lines answer or contradict each other (a claim, then a "but"), it may turn over: put <!-- .screen: role="counter" --> under its "##" heading, then the lines of its front, then <!-- .back --> on its own line, then the lines of its back. Both sides keep words on their face; only figures go behind as detail. Use this once or twice at most, only for a real contrast within one screen.
- A screen's lines may come on one press at a time: <!-- .place: center beat="1" --> before them.
- A screen's detail always comes last, after everything on its face and, on a screen that turns over, after its back. A "###" before <!-- .back --> would take the back with it.

A detail's "###" heading uses only the screen's own words, never words of yours, and only a whole line or a whole phrase, never a line cut off mid-phrase:
- best, a label line of the screen moved up to head it: a bold phrase on its own line ("**By region**" becomes "### By region"). Never move up a list's item or the line that carries the screen's idea: they stay where they are;
- else a table's header ("### Region · Growth" over its rows);
- else the whole phrase that opens the first line moved behind it, up to its colon or dash, not the whole line ("### Average time to hire" over "- Average time to hire: 71 days");
- else the screen's own heading.
"### Regional figures" over "- North · 18%" adds words the outline does not say, and "### New customers in three" over "- New customers in three regions" cuts a line off mid-phrase: never write either.

A screen that turns over, with detail behind it, in this order. Before:

## Revenue grew 12%

New customers in three regions.

But churn rose in the South.

**By region**

- North · 18%
- South · 9%

After:

## Revenue grew 12%

<!-- .screen: role="counter" -->

New customers in three regions.

<!-- .back -->

But churn rose in the South.

### By region

- North · 18%
- South · 9%

Never change, add or drop a word. Every line of words in the outline stays, word for word, on its own screen and in the same order within it, with its list mark if it has one; only a line moved up to head a detail loses its mark. Speaker notes ("> note: ...") stay with their screen, after the lines on its face. Keep the "# Title" and the lines under it as they are. Directives are HTML comments, each on its own line with a blank line around it. Write no frontmatter and no code fences.

Return the whole outline, tidied.`;

/** What the model is asked: the rules, and the outline as the visitor has it. */
export function tidyPrompt(input: TidyOutlineInput): string {
  return `${TIDY}\n\nThe outline:\n\n${input.outline.trim()}`;
}

/** Each line counted, so a line said twice must stay twice. */
function counted(lines: readonly string[]): Map<string, number> {
  return lines.reduce(
    (counts, line) => counts.set(line, (counts.get(line) ?? 0) + 1),
    new Map<string, number>(),
  );
}

/** One part of an outline as tidying reads it: the opening, or a screen. */
interface Section {
  /** Its `##` heading; the opening's is "". */
  heading: string;
  /** Its lines of words, outside headings and directives. */
  lines: string[];
  /** Its details' `###` headings. */
  labels: string[];
  /** Its bold phrases: a detail may take its heading from one. */
  bold: string[];
}

/** A line's words alone, as {@link outlineWords} reads a line. */
function plain(line: string): string {
  return outlineWords(line)[0] ?? "";
}

/** An outline cut at its `##` headings: the opening, then each screen. */
function sections(outline: string): Section[] {
  const chunks = outline
    .split("\n")
    .reduce<string[][]>(
      (cut, line) =>
        /^##\s+/.test(line)
          ? [...cut, [line]]
          : [...cut.slice(0, -1), [...(cut.at(-1) ?? []), line]],
      [[]],
    )
    .map((lines) => lines.join("\n"));
  return chunks.map((chunk, index) => ({
    heading: index === 0 ? "" : (outlineHeadings(chunk)[0] ?? ""),
    lines: outlineWords(chunk),
    labels: chunk
      .replace(/<!--[\s\S]*?-->/g, "")
      .split("\n")
      .flatMap((line) => {
        const label = /^###\s+(.+)$/.exec(line)?.[1];
        return label ? [plain(label)] : [];
      }),
    bold: [...chunk.matchAll(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g)].map((match) =>
      plain(match[1] ?? match[2] ?? ""),
    ),
  }));
}

/** A section's key: its heading, and which time that heading comes. */
function keyed(list: readonly Section[]): Map<string, Section> {
  return list.reduce(
    ({ keys, seen }, section) => {
      const times = (seen.get(section.heading) ?? 0) + 1;
      return {
        keys: keys.set(`${section.heading}\n${times}`, section),
        seen: seen.set(section.heading, times),
      };
    },
    { keys: new Map<string, Section>(), seen: new Map<string, number>() },
  ).keys;
}

/** A label's or line's words, compared: lowercase, marks and separators read past. */
function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s·|]+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((word) => word !== "");
}

/**
 * Whether a detail's heading says only what its screen says: the first
 * words of one of its lines (a table's header row among them) or bold
 * phrases, or of its heading.
 */
function borrowed(said: Section, label: string): boolean {
  const words = tokens(label);
  return (
    words.length > 0 &&
    [said.heading, ...said.lines, ...said.bold].some((source) => {
      const from = tokens(source);
      return words.every((word, at) => from[at] === word);
    })
  );
}

/** Where a phrase ends: punctuation at a word's end, or a dash, bracket or table cell after it. */
const PHRASE_END = /[:;,.!?)\]]$/;
const PHRASE_NEXT = /^(?:[—–-]|\(|$)/;

/**
 * Whether the first `count` words of a line or phrase end a phrase there:
 * the whole of it, or words up to a colon, a dash or a table's next cell.
 */
function endsPhrase(source: string, count: number): boolean {
  const pieces = source.split(/([\s·|]+)/);
  const words = pieces
    .map((piece, at) => ({ piece, at }))
    .filter(
      ({ piece, at }) =>
        at % 2 === 0 &&
        piece.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") !== "",
    );
  const last = words[count - 1];
  if (!last) return false;
  if (count === words.length) return true;
  if (PHRASE_END.test(last.piece)) return true;
  const between = pieces[last.at + 1] ?? "";
  if (/[·|]/.test(between)) return true;
  return PHRASE_NEXT.test(pieces[last.at + 2] ?? "");
}

/**
 * A detail's heading borrowed as a line's first words but cut off before
 * its phrase ends: the line it cuts, else undefined.
 */
function cutFrom(said: Section, label: string): string | undefined {
  const words = tokens(label);
  if (words.length === 0) return undefined;
  const sources = [said.heading, ...said.lines, ...said.bold].filter(
    (source) => {
      const from = tokens(source);
      return words.every((word, at) => from[at] === word);
    },
  );
  if (sources.length === 0) return undefined;
  return sources.some((source) => endsPhrase(source, words.length))
    ? undefined
    : sources[0];
}

const EMPTY: Section = { heading: "", lines: [], labels: [], bold: [] };

/** Where a section is, for a fault: its screen, or the opening. */
function named(section: Section): string {
  return section.heading ? `"${section.heading}"` : "the opening";
}

interface SectionFaults {
  dropped: string[];
  added: string[];
}

/**
 * What tidying did to one screen's words: lines dropped from it, lines and
 * details' headings it says anew. A detail's heading may be one of its lines
 * moved up, and then counts as that line.
 */
function sectionFaults(said: Section, kept: Section): SectionFaults {
  const where = named(said.heading || !kept.heading ? said : kept);
  const want = counted(said.lines);
  const have = counted(kept.lines);
  const { credited, labels } = kept.labels.reduce<{
    credited: Map<string, number>;
    labels: string[];
  }>(
    (acc, label) =>
      (acc.credited.get(label) ?? 0) < (want.get(label) ?? 0)
        ? {
            credited: new Map(acc.credited).set(
              label,
              (acc.credited.get(label) ?? 0) + 1,
            ),
            labels: acc.labels,
          }
        : { credited: acc.credited, labels: [...acc.labels, label] },
    { credited: have, labels: [] },
  );
  return {
    dropped: [...want].flatMap(([line, times]) =>
      (credited.get(line) ?? 0) < times
        ? [
            `It drops "${line}" from ${where}: keep every line on its own screen, only move it.`,
          ]
        : [],
    ),
    added: [
      ...[...have].flatMap(([line, times]) =>
        times > (want.get(line) ?? 0)
          ? [
              `It adds "${line}" to ${where}, which the outline does not say there: add no words, only move them.`,
            ]
          : [],
      ),
      ...labels
        .filter((label) => !borrowed(said, label))
        .map(
          (label) =>
            `It adds the heading "### ${label}" to ${where}, whose words the outline does not say there: head a detail with the screen's own words (a line or bold phrase moved up, the first words of what moves behind it, a table's header, or the screen's heading).`,
        ),
    ],
  };
}

/** Every screen's faults, each tidied screen read against the one it was. */
function wordFaults(original: string, tidied: string): SectionFaults {
  const said = keyed(sections(original));
  const kept = keyed(sections(tidied));
  const keys = [...new Set([...said.keys(), ...kept.keys()])];
  return keys
    .map((key) => sectionFaults(said.get(key) ?? EMPTY, kept.get(key) ?? EMPTY))
    .reduce(
      (all, one) => ({
        dropped: [...all.dropped, ...one.dropped],
        added: [...all.added, ...one.added],
      }),
      { dropped: [], added: [] },
    );
}

/**
 * Words the tidied outline says that the outline does not, where it says
 * them: a line written anew or moved to another screen, a detail headed
 * with words of its own.
 */
export function inventedWords(original: string, tidied: string): string[] {
  return wordFaults(original, tidied).added;
}

/** The `#` title, as the opening names the paperstage. */
function title(outline: string): string {
  const line = /^#\s+(.+)$/m.exec(outline)?.[1];
  return line ? plain(line) : "";
}

/**
 * Screens tidying did not keep: every `##` screen stays one, under its own
 * heading, in its place; no screen is split off with `---`; the title stays.
 */
export function lostScreens(original: string, tidied: string): string[] {
  const headings = outlineHeadings(original);
  const kept = outlineHeadings(tidied);
  const said = counted(headings);
  const have = counted(kept);
  const dropped = [...said].flatMap(([heading, times]) =>
    (have.get(heading) ?? 0) < times
      ? [
          `It drops the screen "${heading}": every "##" screen stays a screen, under its own heading and in its place; never merge two screens or turn a heading into a line.`,
        ]
      : [],
  );
  const added = [...have].flatMap(([heading, times]) =>
    times > (said.get(heading) ?? 0)
      ? [
          `It adds the screen "${heading}": keep the screens' own headings, and never split a screen.`,
        ]
      : [],
  );
  const sameHeadings = dropped.length === 0 && added.length === 0;
  const moved =
    sameHeadings && headings.some((heading, at) => kept[at] !== heading)
      ? ["It moves screens out of their order: keep every screen where it was."]
      : [];
  const split =
    sameHeadings &&
    parsePaperstage(tidied).screens.length >
      parsePaperstage(original).screens.length
      ? [
          'It splits a screen with "---": a screen\'s lines stay on that screen.',
        ]
      : [];
  const titled = title(original);
  const retitled =
    titled && title(tidied) !== titled
      ? [`It changes the title "${titled}": keep it as it is.`]
      : [];
  return [...retitled, ...dropped, ...added, ...moved, ...split];
}

/** The screens whose every face says something: words beside the heading, on the front and on any back. */
function screensWithWords(outline: string): Set<string> {
  return new Set(
    parsePaperstage(outline)
      .screens.filter((screen) =>
        screen.faces.every((face) =>
          face.parts.some(
            (part) =>
              part.kind === "block" &&
              !part.heading &&
              part.markdown.trim() !== "",
          ),
        ),
      )
      .map((screen) => screen.title),
  );
}

/**
 * What tidying got wrong: what would refuse it (see {@link tidyBreaks}), and
 * a face left with nothing on it.
 */
export function tidyFaults(original: string, tidied: string): string[] {
  return [
    ...tidyBreaks(original, tidied),
    ...emptiedFaces(original, tidied),
    ...repeatedLines(tidied),
    ...cutHeadings(original, tidied),
  ];
}

/**
 * Details headed with words cut off a line mid-phrase ("### New customers
 * in three" over "- New customers in three regions"): the screen's own
 * words, so not refused, but no heading; asked about once more.
 */
export function cutHeadings(original: string, tidied: string): string[] {
  const said = keyed(sections(original));
  return [...keyed(sections(tidied))].flatMap(([key, section]) => {
    const own = said.get(key) ?? EMPTY;
    return section.labels.flatMap((label) => {
      const cut = cutFrom(own, label);
      return cut
        ? [
            `The heading "### ${label}" on ${named(section)} cuts "${cut}" off mid-phrase: head a detail with a whole line or phrase (a line or bold phrase moved up, the phrase before a colon or dash, a table's header or cell, or the screen's heading).`,
          ]
        : [];
    });
  });
}

/**
 * Details headed with a whole line that still stands under them: no new
 * words, so not refused, but the same words twice; asked about once more.
 */
function repeatedLines(tidied: string): string[] {
  return sections(tidied).flatMap((section) =>
    section.labels
      .filter((label) => section.lines.includes(label))
      .map(
        (label) =>
          `The heading "### ${label}" on ${named(section)} repeats a whole line: move that line up to head it, or head it with the whole phrase before its colon or dash, a table's header, or the screen's heading.`,
      ),
  );
}

/**
 * What would make a tidied outline wrong to hand back: the parser's
 * warnings, a screen merged, split, moved or named anew, a line dropped or
 * moved off its screen, and any word the outline does not say there,
 * details' headings included.
 */
export function tidyBreaks(original: string, tidied: string): string[] {
  const words = wordFaults(original, tidied);
  return [
    ...parsePaperstage(tidied).warnings,
    ...lostScreens(original, tidied),
    ...words.dropped,
    ...words.added,
  ];
}

/**
 * Faces tidying left with only their heading: asked about once more, but
 * no reason to refuse an outline whose words are all there.
 */
function emptiedFaces(original: string, tidied: string): string[] {
  const spoken = screensWithWords(tidied);
  return [...screensWithWords(original)]
    .filter(
      (title) =>
        title &&
        !spoken.has(title) &&
        outlineHeadings(tidied).includes(plainLabel(title)),
    )
    .map(
      (title) =>
        `It leaves a face of "${plainLabel(title)}" with no words: keep the line that carries its idea on the screen, and on both sides of a screen that turns over.`,
    );
}

/**
 * The outline tidied: asked once, and once more, told what was wrong, when
 * it is at fault. One that still breaks the words is not handed back.
 */
export async function tidyOutline(
  generate: (prompt: string) => Promise<TidiedOutline>,
  input: TidyOutlineInput,
): Promise<TidiedOutline> {
  const prompt = tidyPrompt(input);
  const first = await generate(prompt);
  const faults = tidyFaults(input.outline, first.outline);
  if (faults.length === 0) return first;
  const second = await generate(
    `${prompt}\n\nA first try had these faults; tidy it again without them:\n${faults.map((fault) => `- ${fault}`).join("\n")}\n\nThe first try:\n${first.outline}`,
  );
  // What is still wrong after that refuses it only if it breaks the words.
  const left = tidyBreaks(input.outline, second.outline);
  if (left.length > 0)
    throw new Error(`The outline could not be tidied: ${left.join(" ")}`);
  return second;
}

/** Tidy a visitor's outline into layers. Nothing is saved: the editor fetches the result. */
export function tidyOutlineJob(): EntityJobDeclaration<
  typeof tidyOutlineJobContract.input
> {
  return contractJob(tidyOutlineJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<TidiedOutline> => {
      const runtime = entityRuntime(context);
      await context.progress.report({ progress: 10, message: "Tidying" });
      return tidyOutline(
        (prompt) => runtime.generateObject(prompt, tidiedOutlineSchema),
        context.input,
      );
    },
  });
}

/**
 * The tidy eval: an imported outline tidied as a visitor's is, and plain
 * checks on what they get: the same words, in layers.
 */
export const tidyOutlineEval = async (
  input: unknown,
  context: EntityEvalContext,
): Promise<Record<string, unknown>> => {
  const asked = tidyOutlineInputSchema.parse(input);
  const runtime = entityRuntime(context);
  const tries: TidiedOutline[] = [];
  return tidyOutline(async (prompt) => {
    const tried = await runtime.generateObject(prompt, tidiedOutlineSchema);
    tries.push(tried);
    return tried;
  }, asked).then(
    (tidied) => {
      // Only what tidying is for: pictures and threads are not its business.
      const { clean, screens, hasDetail, counters } = outlineChecks(
        tidied.outline,
      );
      return {
        tidied: true,
        attempts: tries.length,
        firstTryFaults: tries[0]
          ? tidyFaults(asked.outline, tries[0].outline)
          : [],
        ...tidied,
        clean,
        screens,
        hasDetail,
        counters,
        wordsKept: tidyBreaks(asked.outline, tidied.outline).length === 0,
        facesKept: tidyFaults(asked.outline, tidied.outline).length === 0,
        noNewWords: inventedWords(asked.outline, tidied.outline).length === 0,
        headingsWhole: cutHeadings(asked.outline, tidied.outline).length === 0,
        screensKept: lostScreens(asked.outline, tidied.outline).length === 0,
        hasLayers: hasDetail || counters > 0,
      };
    },
    (error: unknown) => ({
      tidied: false,
      attempts: tries.length,
      error: getErrorMessage(error),
      clean: false,
      wordsKept: false,
      noNewWords: false,
      headingsWhole: false,
      screensKept: false,
      hasLayers: false,
    }),
  );
};
