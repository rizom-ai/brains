import { AI_JOB_SLOTS } from "./slots";
import {
  CUTOUT_SETS,
  paperstageSetMetadataSchema,
  parsePaperstage,
  plainLabel,
  setPieces,
  type ActorPart,
  type Part,
  type PaperstageModel,
  type Screen,
  writeOutlineInputSchema,
  writeOutlineJobContract,
  writtenOutlineSchema,
  type WriteOutlineInput,
  type WrittenOutline,
} from "@brains/paperstage-format";
import type {
  EntityEvalContext,
  EntityJobDeclaration,
  EntityReader,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { cutoutIds } from "../lib/cutouts";
import { outlineChecks } from "../lib/generation";
import { getErrorMessage } from "@brains/utils/error";
import { imageShape } from "../lib/image-shape";
import { paperstageSet } from "../paperstage-set";

/** A piece the model may stage: its id, what it shows, and how its set places it. */
export interface OutlinePiece {
  id: string;
  alt: string;
  actor: string;
}

/** The fewest screens a written outline has. */
const MIN_SCREENS = 4;
/** The most pieces the model is told of: enough for two or three scenes. */
const MAX_PIECES = 60;

/**
 * The pieces a visitor's outline may use on a stage: those of the published
 * sets that suit it, whose image the brain has publicly. A brain with none
 * offers the drawn cut-outs every pasted paperstage shows.
 */
export async function stagePieces(
  entities: EntityReader,
  stage: string,
): Promise<OutlinePiece[]> {
  const sets = await entities.list(paperstageSet).catch(() => []);
  const suited = sets.flatMap((set) => {
    const metadata = paperstageSetMetadataSchema.safeParse(set.metadata);
    if (!metadata.success || metadata.data.status !== "published") return [];
    const { stages } = metadata.data;
    return stages.length === 0 || stages.includes(stage)
      ? setPieces(set.content)
      : [];
  });
  const shown = await Promise.all(
    suited.map(async (piece) =>
      (await entities.get(imageShape, piece.id)) ? [piece] : [],
    ),
  );
  const pieces = shown.flat().slice(0, MAX_PIECES);
  if (pieces.length > 0) return pieces;
  return CUTOUT_SETS.flatMap((set) =>
    set.pieces.map((piece) => ({
      id: piece.id,
      alt: piece.name,
      actor: piece.actor,
    })),
  );
}

/** The format as a visitor's outline is written in it: scenes of layered paper. */
const FORMAT = `You write paperstages: talks staged as scenes of layered cut paper, written as a markdown outline. The stage plays it in a browser: words and pictures slide in as layers and come off one at a time, as set pieces in a paper theatre.

The outline (write only its body: no frontmatter, no code fences):
- Everything before the first "##" is the curtain: the scene's opening pictures, a "# Title" and one line under it.
- "## Heading" starts a screen: one idea, one to three short lines. Write 6 to 9 screens.
- A line "---" on its own, with a blank line above it, starts a screen without a heading: for a picture or a quote that stands alone. Use it at most once or twice.
- "### Heading" under a screen is detail behind it, opened only on request: a short list of evidence or examples. Give two or three screens a detail.
- "> note: ..." under a screen is a speaker note for the presenter: one or two sentences of what to say. Give most screens one.

Directives are HTML comments, each on its own line, with a blank line around it:
- <!-- .place: left --> places the words after it, up to the next directive. Places: top-left, top, top-right, left, center, right, bottom-left, bottom, bottom-right. Pictures stand at the bottom of the stage, so put words at left, right, top-left, top or top-right, never bottom or center when a landscape stands.
- beat="1" (2, 3 ...) on a .place or .actor brings it on with that press of the arrow key: build a screen's point in two or three beats.
- <!-- .actor: src="id" alt="what it shows" place="bottom" size="full" depth="back" enter="rise" keep id="hills" --> puts a picture on stage. size: xs, s, m, l, xl, full. depth: far, back, middle, near, front; far and back stand in the haze, paler.
- keep holds a layer on stage through the following screens; give it an id. <!-- .remove: hills --> on a later screen takes it off (beat="1" to take it off on a press).
- <!-- .screen: clear --> directly under a "##" heading takes every kept layer off as that screen comes on: use it to change scene.
- <!-- .screen: role="counter" --> under a heading, then the front's words, then <!-- .back --> and the back's words, turns the screen over: use it once, for the turn in the argument. The front and the back carry their own words; never label them "Front" or "Back".
- Every id you .remove must be the id of a layer you placed earlier.

Staging, which is the point of a paperstage:
- A scene is built of full-width strips (size="full", place="bottom") at different depths: a far range or skyline at far, hills or buildings at back, a tree line at middle, a hedge or wall at near, grass at front. Raise them in the curtain with keep and ids, two to four strips, so the talk opens in a landscape.
- On the screens, bring smaller pictures (size xs to m, at a bottom corner, top-right or top-left for things in the sky) into that scene at middle, near or front, often on a beat, and take them off with .remove when their part is done.
- Change scene once or twice where the talk turns: a screen with <!-- .screen: clear --> raises new strips on that same screen, so no screen after the curtain stands without ground. When the strips make only one landscape, never clear: keep it through the talk and change it by taking a strip off with .remove or raising another, and by what comes into it. The last scene is where the talk lands.
- Strips whose ids share a stem (town-far, town-back, town-near) make one landscape: never mix two landscapes on one screen. To move from one to another, clear and raise the new one's strips.
- Let the scene move with the talk: at least twice after the curtain, a strip comes on, goes, or the scene clears, so the landscape is not the same on every screen.
- A large picture (size l or xl) takes its side of the stage for as long as it stands. At the bottom it takes the middle: put words at top-left or top-right. At bottom-left it takes the left: put words at right, top or top-right, never left or bottom-left; at bottom-right, the mirror. A kept one stands on the following screens too: take it off with .remove before words go back to its side.
- Words never stand where the pictures do.
- Use a piece's src and alt as listed, and its listed place, size and depth unless the scene needs another; use no picture that is not listed.

Writing:
- Write in the language the visitor wrote in.
- Build an argument or a story, not a list of topics: open with a tension, a question or a claim; no agenda screen, no "Thank you" or "Questions?" screen.
- Short, concrete lines a speaker can stand behind; details hold the depth.

An example scene, its curtain and two screens:

<!-- .actor: id="far" src="town-far" alt="A far skyline" place="bottom" size="full" depth="far" enter="rise" keep -->
<!-- .actor: id="sheds" src="town-back" alt="Factory sheds" place="bottom" size="full" depth="back" enter="rise" keep -->
<!-- .actor: id="wall" src="town-near" alt="A brick wall" place="bottom" size="full" depth="near" enter="rise" keep -->

<!-- .place: left -->

# Organizations as living systems

When intelligence gets cheap, hidden frictions get expensive.

## Most companies still run like machines

<!-- .actor: id="machine" src="machine" alt="A machine of cogs" place="bottom-right" size="m" depth="front" enter="rise" keep -->

<!-- .place: left -->

Built for control and repeatability.

<!-- .place: left beat="1" -->

Good at efficiency. Bad at adapting.

> note: Point at the machine: it is what we built.

## Living systems work differently

<!-- .screen: clear -->

<!-- .actor: id="hills" src="wood-far" alt="Wooded hills" place="bottom" size="full" depth="back" enter="rise" keep -->
<!-- .actor: id="grass" src="wood-front" alt="Tall grass" place="bottom" size="full" depth="front" enter="rise" keep -->

<!-- .place: right beat="1" -->

They learn from variation.`;

/** What the model is asked: the format, the pieces it may stage, and the talk. */
export function outlinePrompt(
  input: WriteOutlineInput,
  pieces: readonly OutlinePiece[],
): string {
  const strips = pieces.filter((piece) => piece.actor.includes('size="full"'));
  const others = pieces.filter((piece) => !strips.includes(piece));
  const list = (group: readonly OutlinePiece[]): string =>
    group.length > 0
      ? group.map((piece) => `- ${piece.actor}`).join("\n")
      : "(none)";
  return [
    FORMAT,
    `The pictures you may use, as their sets place them.\n\nStrips for scenery:\n${list(strips)}\n\nPieces to bring into a scene:\n${list(others)}`,
    strips.length > 0 && oneLandscape(strips)
      ? `The strips listed make one landscape: never use <!-- .screen: clear -->. Keep the landscape standing through the talk, and change it by taking a strip off with .remove, raising it again later, and by what comes into it.`
      : "",
    `The talk, as the speaker describes it:\n${input.prompt.trim()}`,
    `Return its title (2 to 6 words, the same as the outline's "# Title"), one sentence on what it argues, and the outline.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * What is wrong with a written outline: the parser's warnings, stray
 * pictures, too few screens, a clear that changes nothing, and words over a
 * large picture.
 */
export function outlineFaults(
  outline: string,
  pieces: readonly OutlinePiece[],
): string[] {
  const model = parsePaperstage(outline);
  const known = new Set(pieces.map((piece) => piece.id));
  const stray = cutoutIds(model).filter((id) => !known.has(id));
  const screens = model.screens.filter((screen) => screen.title).length;
  const faults = [
    ...model.warnings,
    ...stray.map((id) => `It uses the picture "${id}", which is not listed.`),
    ...(screens < MIN_SCREENS
      ? [`It has ${screens} screens; write at least ${MIN_SCREENS}.`]
      : []),
    ...idleClears(model).map(
      (title) =>
        `The screen "${title}" clears the scene only to raise the same strips again: keep them standing, and change the scene by taking a strip off or raising another.`,
    ),
    ...coveredWords(model).map(
      ({ title, place, picture }) =>
        `On "${title}", the words at ${place} stand over the large picture "${picture}": put them on the other side, or take the picture off first.`,
    ),
  ];
  return [...new Set(faults)];
}

/** The pictures of a screen that are scenery: full-width strips. */
function stripSources(screen: Screen): string[] {
  return screen.faces.flatMap((face) =>
    face.parts.flatMap((part) =>
      part.kind === "actor" && part.size === "full" ? [part.src] : [],
    ),
  );
}

/**
 * The screens that clear the scene and raise only strips that stood
 * before: the same landscape taken down and put up again.
 */
function idleClears(model: PaperstageModel): string[] {
  return model.screens.reduce<{ raised: Set<string>; idle: string[] }>(
    ({ raised, idle }, screen) => {
      const strips = stripSources(screen);
      const same =
        screen.clear &&
        strips.length > 0 &&
        strips.every((src) => raised.has(src));
      return {
        raised: new Set([...raised, ...strips]),
        idle: same ? [...idle, plainLabel(screen.title)] : idle,
      };
    },
    { raised: new Set(), idle: [] },
  ).idle;
}

/** The side of the stage an anchor at the edge stands on, where a large picture blocks words. */
const EDGE_SIDE: Readonly<Record<string, "left" | "right">> = {
  left: "left",
  "bottom-left": "left",
  right: "right",
  "bottom-right": "right",
};

interface CoveredWords {
  title: string;
  place: string;
  picture: string;
}

/** A large picture at a side of the stage, as it stands on a face. */
function largeAtSide(part: Part): part is ActorPart {
  return (
    part.kind === "actor" &&
    (part.size === "l" || part.size === "xl") &&
    EDGE_SIDE[part.place] !== undefined
  );
}

/**
 * Words placed on the side a large picture stands on: on its own screen,
 * or on a later one while it is kept and not yet taken off or cleared.
 */
function coveredWords(model: PaperstageModel): CoveredWords[] {
  return model.screens.reduce<{
    standing: ReadonlyMap<string, ActorPart>;
    covered: CoveredWords[];
  }>(
    ({ standing, covered }, screen) =>
      screen.faces.reduce(
        (state, face) => {
          const removed = new Set(face.removes.map((removal) => removal.name));
          const still = [...state.standing].filter(
            ([name]) => !removed.has(name),
          );
          const large = face.parts.filter(largeAtSide);
          const pictures = [...still.map(([, part]) => part), ...large];
          const found = face.parts.flatMap((part) => {
            const side =
              part.kind === "block" && !part.heading && EDGE_SIDE[part.place];
            const picture = side
              ? pictures.find((actor) => EDGE_SIDE[actor.place] === side)
              : undefined;
            return picture
              ? [
                  {
                    title: plainLabel(screen.title),
                    place: part.place,
                    picture: picture.id ?? picture.src,
                  },
                ]
              : [];
          });
          const kept = large
            .filter((part) => part.keep)
            .map((part): [string, ActorPart] => [part.id ?? part.src, part]);
          return {
            standing: new Map([...still, ...kept]),
            covered: [...state.covered, ...found],
          };
        },
        { standing: screen.clear ? new Map() : standing, covered },
      ),
    { standing: new Map(), covered: [] },
  ).covered;
}

/** Whether the strips offered make no more than one landscape: their ids share one stem. */
function oneLandscape(strips: readonly OutlinePiece[]): boolean {
  return (
    new Set(strips.map((piece) => piece.id.replace(/-[^-]*$/, ""))).size <= 1
  );
}

/**
 * The outline for a visitor's talk: written once, and once more, told what
 * was wrong, when the parser or the pieces find fault. An outline still at
 * fault is not handed back.
 */
export async function writeOutline(
  generate: (prompt: string) => Promise<WrittenOutline>,
  input: WriteOutlineInput,
  pieces: readonly OutlinePiece[],
): Promise<WrittenOutline> {
  const prompt = outlinePrompt(input, pieces);
  const first = await generate(prompt);
  const faults = outlineFaults(first.outline, pieces);
  if (faults.length === 0) return first;
  const second = await generate(
    `${prompt}\n\nA first draft had these faults; write it again without them:\n${faults.map((fault) => `- ${fault}`).join("\n")}\n\nThe draft:\n${first.outline}`,
  );
  const left = outlineFaults(second.outline, pieces);
  if (left.length > 0)
    throw new Error(`The outline could not be written: ${left.join(" ")}`);
  return second;
}

/**
 * Write a paperstage's outline for a visitor, staged with the pieces the
 * brain offers for their stage. Nothing is saved: the outline is the job's
 * result, which the editor fetches.
 */
export function writeOutlineJob(): EntityJobDeclaration<
  typeof writeOutlineJobContract.input
> {
  return contractJob(writeOutlineJobContract, {
    slots: AI_JOB_SLOTS,
    handle: async (context): Promise<WrittenOutline> => {
      const runtime = entityRuntime(context);
      await context.progress.report({ progress: 10, message: "Writing" });
      const pieces = await stagePieces(context.entities, context.input.stage);
      return writeOutline(
        (prompt) => runtime.generateObject(prompt, writtenOutlineSchema),
        context.input,
        pieces,
      );
    },
  });
}

/**
 * The write-it-for-me eval: an outline written as a visitor's is, with the
 * pieces their stage offers, and plain checks on what they would get. An
 * outline that could not be written is reported, not thrown: a visitor sees
 * it fail.
 */
export const writeOutlineEval = async (
  input: unknown,
  context: EntityEvalContext,
): Promise<Record<string, unknown>> => {
  const asked = writeOutlineInputSchema.parse(input);
  const pieces = await stagePieces(context.entities, asked.stage);
  const runtime = entityRuntime(context);
  const drafts: WrittenOutline[] = [];
  const tried = (): Record<string, unknown> => ({
    attempts: drafts.length,
    firstDraftFaults: drafts[0] ? outlineFaults(drafts[0].outline, pieces) : [],
  });
  return writeOutline(
    async (prompt) => {
      const draft = await runtime.generateObject(prompt, writtenOutlineSchema);
      drafts.push(draft);
      return draft;
    },
    asked,
    pieces,
  ).then(
    (written) => {
      const checks = outlineChecks(written.outline);
      return {
        written: true,
        ...tried(),
        ...written,
        ...checks,
        screensInRange: checks.screens >= 5 && checks.screens <= 12,
        staged: stagedCurtain(written.outline),
      };
    },
    (error: unknown) => ({
      written: false,
      ...tried(),
      error: getErrorMessage(error),
      clean: false,
    }),
  );
};

/** Whether the curtain raises scenery that stays: the talk opens in a landscape. */
function stagedCurtain(outline: string): boolean {
  const curtain = parsePaperstage(outline).screens[0];
  return Boolean(
    curtain &&
    !curtain.title &&
    curtain.faces.some((face) =>
      face.parts.some((part) => part.kind === "actor" && part.keep),
    ),
  );
}
