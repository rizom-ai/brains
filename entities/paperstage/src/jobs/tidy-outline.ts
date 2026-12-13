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
 * paperstage's layers, and changes none of them.
 */
const TIDY = `You tidy a paperstage outline into layers. A paperstage is a talk written as a markdown outline: "##" starts a screen, and the stage plays each screen's words as layers. This outline came from a slide deck, one slide a screen, so every screen carries everything on its face.

Rearrange it so a room sees one idea at a time:
- Keep on the screen the one or two lines that carry its idea. Every screen keeps at least one line on its face: never move all of a screen's lines behind it.
- Move figures and evidence behind their screen as detail: a "### Short label" under the screen, the moved lines under it. A line that is mostly numbers (percentages, amounts, counts, durations) goes behind, unless that number is the screen's whole point. Give detail to the screens that need it, not to every screen.
- A list moves as one: keep a list of two or three short points on the screen, or move it behind whole. Never split a list of reasons, steps or points between the face and the detail.
- Where one slide answers or contradicts the one before, make them one screen that turns over: under the first screen's "##" heading put <!-- .screen: role="counter" -->, then the first slide's lines, then <!-- .back --> on its own line, then the second slide's lines. Its heading may go on the back as a bold line. Both sides keep words on their face: the front at least the first slide's main line, the back the second slide's; only their figures go behind as detail. Use this once or twice at most, only for a real contrast.
- Where a slide only continues the one before, you may bring its lines on with a press: <!-- .place: center beat="1" --> before them.
- A screen's detail always comes last, after everything on its face and, on a screen that turns over, after its back. A "###" before <!-- .back --> would take the back with it.

A screen that turns over, with detail behind it, in this order:

## Revenue grew 12%

<!-- .screen: role="counter" -->

- New customers in three regions

<!-- .back -->

**But hiring lagged**

Hiring took twice as long as planned.

### By region

- North 18%, South 9%

Never change, add or drop a word. Every line of words in the outline stays, word for word, in the same order within its screen, with its list mark if it has one. Speaker notes ("> note: ...") stay with their screen, after the lines on its face. Keep every "##" heading you keep word for word; add no new "##" heading. The "### " labels for detail are the only words you may write, two to four words each. Keep the "# Title" and the lines under it as they are. Directives are HTML comments, each on its own line with a blank line around it. Write no frontmatter and no code fences.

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
 * What tidying got wrong: the parser's warnings, a line of words dropped or
 * written anew, a screen named anew. A heading may become a bold line on a
 * turned screen's back; nothing else is new but the detail's labels.
 */
export function tidyFaults(original: string, tidied: string): string[] {
  return [...tidyBreaks(original, tidied), ...emptiedFaces(original, tidied)];
}

/**
 * What would make a tidied outline wrong to hand back: the parser's
 * warnings, words dropped or added, screens named anew.
 */
export function tidyBreaks(original: string, tidied: string): string[] {
  const headings = outlineHeadings(original);
  const said = counted(outlineWords(original));
  const kept = counted(outlineWords(tidied));
  const dropped = [...said].flatMap(([line, times]) =>
    (kept.get(line) ?? 0) < times
      ? [`It drops "${line}": keep every line, only move it.`]
      : [],
  );
  const added = [...kept].flatMap(([line, times]) =>
    times > (said.get(line) ?? 0) && !headings.includes(line)
      ? [
          `It adds "${line}", which the outline does not say: add no words, only move them.`,
        ]
      : [],
  );
  const renamed = outlineHeadings(tidied)
    .filter((heading) => !headings.includes(heading))
    .map(
      (heading) =>
        `It adds the screen "${heading}": keep the screens' own headings.`,
    );
  return [
    ...parsePaperstage(tidied).warnings,
    ...dropped,
    ...added,
    ...renamed,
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
        layered: hasDetail || counters > 0,
      };
    },
    (error: unknown) => ({
      tidied: false,
      attempts: tries.length,
      error: getErrorMessage(error),
      clean: false,
      wordsKept: false,
    }),
  );
};
