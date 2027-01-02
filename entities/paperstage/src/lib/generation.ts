import {
  z,
  type EntityEvalDeclaration,
  type EntityGenerationDeclaration,
  type EntityGenerationResult,
  type EntityReader,
} from "@brains/sdk/entities";
import {
  entityRuntime,
  readSourceMaterial,
} from "@brains/sdk/internal/entity-runtime";
import {
  STAGE_NAME,
  parsePaperstage,
  slugify,
  type Face,
  type paperstageMetadataSchema,
} from "@brains/paperstage-format";
import { imageShape } from "./image-shape";

/** What the model writes: a paperstage's outline, its title and its description. */
export const generatedPaperstageSchema: z.ZodObject<{
  title: z.ZodString;
  description: z.ZodString;
  content: z.ZodString;
}> = z.object({
  title: z
    .string()
    .max(80)
    .describe("A short, memorable title of 2 to 6 words"),
  description: z
    .string()
    .describe("One or two sentences on what the presentation argues"),
  content: z
    .string()
    .describe(
      "The paperstage's outline in markdown, following the format rules exactly, without frontmatter",
    ),
});

export type GeneratedPaperstage = z.output<typeof generatedPaperstageSchema>;

/** The format, as the model is taught it. */
export const PAPERSTAGE_GENERATION_PROMPT = `Write a paperstage: a presentation in layers, as a markdown outline. It reads as an ordinary document; the stage plays it as layers that slide in from the edge they are attached to and come off one at a time, as set pieces do in an old theatre.

Structure:
- Before the first "##": the curtain. A "# Title" and one opening line.
- Each "## Heading" is a screen on the main path: one idea, a few lines at most. 6 to 12 screens.
- A "### Heading" under a screen is detail behind it, opened only on request: put depth, evidence and technical detail there, not on the main path. Give at least two screens detail behind them; a paperstage without it has nowhere to go deeper.
- "> note: …" is a speaker note, never shown.

Layers (HTML comments; use them with purpose, most screens need one or two). A .place comes before the text it places, never after it: the text that follows it, up to the next directive, is that layer, and a .place with no text after it on its screen makes no layer. A .screen comment goes directly under its own "##" heading. Build a scene, not a row of slides: keep at least one named layer across several screens, so the later screens add to what stands instead of starting over, and take it off with .remove when its part is done.
- <!-- .place: top-left --> puts the text after it at a named anchor: top-left, top, top-right, left, center, right, bottom-left, bottom, bottom-right. Text slides in from its anchor's edge; centred text rises from below.
- beat="n" on a .place or .actor brings it in on the nth press of → within the screen, to build an argument step by step.
- keep on a .place or .actor keeps that layer on stage through the following screens, so the problem stays visible while the answers arrive. Give it a name: id="problem".
- <!-- .remove: problem --> on a later screen (optionally beat="2") takes that one layer off, revealing what stood behind it. Use this instead of repeating content.
- <!-- .screen: role="counter" --> with <!-- .back --> turns the screen over: the front states one side, the back the other. Use it once or twice for a real contrast; when the subject sets two sides against each other (this versus that), carry that contrast on a counter screen.
- <!-- .screen: role="context" --> keeps every layer of a screen on stage until removed.
- <!-- .recall: name --> brings a named screen (<!-- .screen: id="name" -->) back for one step, to compare. It names a screen, never a layer: give that screen the id first.
- <!-- .screen: heading="top-left" --> moves a screen's heading to an anchor, to leave room for other layers.
- <!-- .thread: from="you" to="team" --> draws a line between two named layers, growing stroke by stroke; it is a layer itself (beat, keep, id, .remove) and shows only while both layers stand. Add straight for a line of light (a constellation); without it the line sags like a root. Use threads to show what connects, not to decorate: join a kept layer from an earlier screen to one that arrives later, so the connection is made in front of the audience. A thread's from and to, and a .remove's name, must each be the id of a layer in this paperstage; give those layers ids first.
- depth="back" on a .place or .actor stands it behind the other layers, whatever order they came on in (also middle, the default, and front). Use it for scenery, or to take something out of the middle of the scene later with .remove.
- <!-- .screen: view="down" --> says where the stage looks: down into the ground, level (the default) or up into the sky; it holds until a later screen names another. Use it only for a story that moves from roots to sky, never to decorate.

A scene across three screens, with ids set on the layers themselves (a screen's id is not a layer's; never thread or remove a screen):

## Notes stay yours
<!-- .place: left keep id="notes" -->
Your notes, as plain files.

## A team joins
<!-- .place: right keep id="team" -->
The team's brain, owned by the team.
<!-- .thread: from="notes" to="team" beat="1" -->

## Nobody in the middle
<!-- .remove: notes -->
<!-- .remove: team -->
<!-- .place: center -->
The line holds without a platform.

Cut-outs:
- <!-- .actor: src="image-id" alt="what it shows" place="bottom-right" size="m" --> places an image with a transparent background. Sizes: xs, s, m, l, xl, full. Optional enter="drop|pop|stomp|hinge|grow|squash|wobble|raise|turn" for a cut-out move, keep, beat, id, from="left|right|top|bottom", depth, and on="id" to stand it on another actor (a branch on its trunk), even one from an earlier screen.
- Use only image ids from the list of available cut-outs below. If the list is empty, use no actors.

Writing:
- Build an argument, not a list of features. Open with a claim, a question or a tension, not an agenda.
- Real, specific material from the supplied brain context, in the owner's voice and per the style guide.
- No "Thank you" or "Questions?" screen. No agenda screen.`;

/** An image as the model is told of it. */
export interface CutoutImage {
  readonly id: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** The image entities a paperstage may use as cut-outs, as the model is told of them. */
export function describeCutouts(images: readonly CutoutImage[]): string {
  const lines = images.map((image) => {
    const described = [image.metadata["title"], image.metadata["alt"]].find(
      (value): value is string => typeof value === "string" && value.length > 0,
    );
    return `- ${image.id}${described ? `: ${described}` : ""}`;
  });
  return lines.length ? lines.join("\n") : "(none)";
}

async function listCutouts(
  entities: EntityReader,
): Promise<readonly CutoutImage[]> {
  return entities.list(imageShape, { limit: 40 }).catch(() => []);
}

/** Problems a generated outline has, as the parser reports them. */
export function outlineProblems(content: string): string[] {
  const model = parsePaperstage(content);
  const problems = [...model.warnings];
  const screens = model.screens.filter((screen) => screen.title);
  if (screens.length === 0) problems.push(NO_SCREENS);
  return problems;
}

const NO_SCREENS = "It has no ## screens.";

export const paperstageGenerationInputSchema: z.ZodObject<{
  prompt: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  event: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  sourceEntityType: z.ZodOptional<z.ZodString>;
  sourceEntityIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}> = z.object({
  prompt: z.string().optional(),
  title: z.string().optional(),
  event: z.string().optional(),
  stage: z.string().regex(STAGE_NAME).optional(),
  sourceEntityType: z.string().optional(),
  sourceEntityIds: z.array(z.string()).optional(),
});

export type PaperstageGenerationInput = z.output<
  typeof paperstageGenerationInputSchema
>;

/** What writing a paperstage asks of the model. */
export interface PaperstageWriter {
  generate(
    request: {
      template: string;
      prompt: string;
      representedIdentity?: "anchor";
      voice?: boolean;
    },
    schema: typeof generatedPaperstageSchema,
  ): Promise<GeneratedPaperstage>;
}

/**
 * The model's outline for a prompt, told of the cut-outs it may use and of the
 * text it is to be written from, if any. An outline the parser finds fault with
 * is written once more, the model told what was found.
 */
export async function writePaperstage(
  ai: PaperstageWriter,
  cutouts: string,
  input: PaperstageGenerationInput,
  sourceText?: string,
): Promise<GeneratedPaperstage> {
  const ask = [
    input.prompt ??
      "A presentation about an important idea from my knowledge base",
    input.title ? `Title it "${input.title}".` : "",
    input.event ? `It is for "${input.event}".` : "",
    sourceText
      ? `Write the paperstage from this source material:\n\n${sourceText}`
      : "",
    `Available cut-outs:\n${cutouts}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const request = {
    template: "generation",
    representedIdentity: "anchor" as const,
    voice: true,
  };
  const first = await ai.generate(
    { ...request, prompt: ask },
    generatedPaperstageSchema,
  );
  const problems = outlineProblems(first.content);
  if (problems.length === 0) return first;
  return ai.generate(
    {
      ...request,
      prompt: `${ask}\n\nA first draft had these problems; write it again without them:\n${problems.map((p) => `- ${p}`).join("\n")}\n\nThe draft:\n${first.content}`,
    },
    generatedPaperstageSchema,
  );
}

/** The record a written outline becomes: a draft, or a refusal with no screens. */
export function paperstageResult(
  written: GeneratedPaperstage,
  input: PaperstageGenerationInput,
): EntityGenerationResult<typeof paperstageMetadataSchema> {
  const problems = outlineProblems(written.content);
  if (problems.includes(NO_SCREENS)) {
    return { success: false, error: "The generated outline has no screens" };
  }
  const title = input.title ?? written.title;
  return {
    success: true,
    body: written.content.trim(),
    metadata: {
      title,
      slug: slugify(title),
      status: "draft" as const,
      description: written.description,
      ...(input.event !== undefined && { event: input.event }),
      ...(input.stage !== undefined && { stage: input.stage }),
    },
    resultExtras: { title, warnings: problems },
  };
}

/**
 * A paperstage's `paperstage:generation`: the outline, title and description from
 * the model, in the brain's voice and as the anchor, taught the format and
 * the cut-outs the brain holds, and drawing on the brain's notes. Saved as a
 * draft.
 */
export const paperstageGeneration: EntityGenerationDeclaration<
  typeof paperstageGenerationInputSchema,
  typeof paperstageMetadataSchema
> = {
  input: paperstageGenerationInputSchema,
  generate: async (context) => {
    const { input, ai, entities, progress } = context;
    const source = await readSourceMaterial(
      entityRuntime(context).anyEntities,
      input,
    );
    if ("error" in source) return { success: false, error: source.error };
    await progress.report({ progress: 10, message: "Writing the paperstage" });
    const cutouts = describeCutouts(await listCutouts(entities));
    const result = paperstageResult(
      await writePaperstage(ai, cutouts, input, source.text),
      input,
    );
    await progress.report({ progress: 90, message: "Paperstage written" });
    return result;
  },
};

/** The most words a screen's face may show and still read on stage. */
export const STAGE_WORDS = 40;

/** Words a face shows: its text layers, its heading aside. */
function faceWords(face: Face): number {
  return face.parts.reduce(
    (n, part) =>
      part.kind === "block" && !part.heading
        ? n +
          (part.markdown.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0)
        : n,
    0,
  );
}

export interface OutlineChecks {
  clean: boolean;
  hasCurtain: boolean;
  usesLayers: boolean;
  hasDetail: boolean;
  hasCounter: boolean;
  usesThreads: boolean;
  screensShort: boolean;
  hasNotes: boolean;
  screens: number;
  details: number;
  keptLayers: number;
  removals: number;
  counters: number;
  threads: number;
  longestScreenWords: number;
  warnings: string[];
}

/** Plain checks on an outline as the parser reads it, for evals. */
export function outlineChecks(content: string): OutlineChecks {
  const model = parsePaperstage(content);
  const main = model.screens.filter((screen) => screen.title);
  const parts = model.screens.flatMap((screen) =>
    screen.faces.flatMap((face) => face.parts),
  );
  const keptLayers = parts.filter((part) => part.keep).length;
  const removals = model.screens.reduce(
    (n, screen) =>
      n + screen.faces.reduce((m, face) => m + face.removes.length, 0),
    0,
  );
  const details = model.screens.reduce(
    (n, screen) => n + screen.details.length,
    0,
  );
  const counters = model.screens.filter(
    (screen) => screen.role === "counter" && screen.faces.length > 1,
  ).length;
  const threads = parts.filter((part) => part.kind === "thread").length;
  const longestScreenWords = Math.max(
    0,
    ...main.flatMap((screen) => screen.faces.map(faceWords)),
  );
  return {
    clean: model.warnings.length === 0,
    hasCurtain: !model.screens[0]?.title,
    usesLayers: keptLayers > 0 && removals > 0,
    hasDetail: details > 0,
    hasCounter: counters > 0,
    usesThreads: threads > 0,
    screensShort: longestScreenWords <= STAGE_WORDS,
    hasNotes: main.some((screen) => screen.notes.length > 0),
    screens: main.length,
    details,
    keptLayers,
    removals,
    counters,
    threads,
    longestScreenWords,
    warnings: model.warnings,
  };
}

/** What an eval case can require of a written outline, as plain checks. */
export function evalReport(
  written: GeneratedPaperstage,
): Record<string, unknown> {
  const checks = outlineChecks(written.content);
  return {
    ...written,
    ...checks,
    screensInRange: checks.screens >= 5 && checks.screens <= 14,
  };
}

const generateEvalInputSchema = z.object({
  prompt: z.string(),
  event: z.string().optional(),
});

/** The paperstage's evals: an outline generated from a prompt, and what the parser makes of it. */
export const paperstageEvals: EntityEvalDeclaration = {
  generatePaperstage: async (input, { ai, entities }) => {
    const parsed = generateEvalInputSchema.parse(input);
    const cutouts = describeCutouts(await listCutouts(entities));
    return evalReport(await writePaperstage(ai, cutouts, parsed));
  },
};
