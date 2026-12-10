import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { STAGE_NAME } from "paperstage";

/** A drawn piece's id: `drawn-` and a random tail, never a name a visitor picks. */
export const DRAWN_PIECE_ID: RegExp = /^drawn-[a-z0-9]{12,32}$/;

/**
 * What a drawn piece records: the file, which its bytes always tell again,
 * and what was asked for which stage, which a piece read back from its file
 * alone no longer knows.
 */
export const paperstagePieceMetadataSchema: z.ZodObject<{
  prompt: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  mediaType: z.ZodString;
  format: z.ZodString;
  width: z.ZodNumber;
  height: z.ZodNumber;
}> = z.object({
  prompt: z.string().min(1).optional(),
  stage: z.string().regex(STAGE_NAME).optional(),
  mediaType: z.string(),
  format: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export type PaperstagePieceMetadata = z.output<
  typeof paperstagePieceMetadataSchema
>;

type DrawPieceInputSchema = z.ZodObject<{
  id: z.ZodString;
  prompt: z.ZodString;
  stage: z.ZodString;
}>;

export const drawPieceInputSchema: DrawPieceInputSchema = z.object({
  id: z.string().regex(DRAWN_PIECE_ID),
  prompt: z.string().trim().min(3).max(300),
  stage: z.string().regex(STAGE_NAME),
});

export type DrawPieceInput = z.output<typeof drawPieceInputSchema>;

/** Draw one piece for a stage from what a visitor described, as a cut-out. */
export const drawPieceJobContract: JobContract<DrawPieceInputSchema> =
  defineJobContract({
    type: "paperstage-piece:draw",
    input: drawPieceInputSchema,
  });

const GROUND =
  "The piece stands alone, centered, whole and uncropped, on a completely flat, uniform pure chroma-green background (#00FF00) that fills the whole frame; no green anywhere on the piece itself.";
const CUT_PAPER =
  "A single stage piece for a paper theatre, cut from paper: flat matte shapes with crisp scissor-cut edges and a faint paper grain, layered paper giving slight depth, no outlines, no gradients, no text, no cast shadow.";

/** How each stage's pieces are drawn: its material and its palette. */
const STAGE_STYLES: Readonly<Record<string, string>> = {
  paper: `${CUT_PAPER} ${GROUND} Palette of the piece: deep umber ink #1D1611, umber #4A3A2C, lamp red #A8281E, ochre #C27A2C, cream #F1E3C6, and for plants only an olive #6D7A38.`,
  night: `A single stage piece for a paper theatre, cut from paper: flat matte colour shapes with crisp scissor-cut edges and a faint paper grain, a thin warm ember-orange rim along the top-left edges as if lit by a lamp, no outlines, no gradients, no text, no shadow. ${GROUND} Palette of the piece: near-black umber #0F0A06, dark umber #2A1D12, warm cream #F3E6CC, ember #E2763C.`,
  theatre: `${CUT_PAPER} ${GROUND} Palette of the piece: deep indigo #1F1B3D, soft indigo #4D4770, teal #1F6F5C, ochre #E3A63A, cornflower #7E9BD1, vermilion #E2553A, cream #F5ECDB.`,
  riso: `A single stage piece printed by risograph and cut out: flat overprinted spot colors with slight misregistration and a fine halftone grain, crisp cut edges, no outlines, no text, no cast shadow. ${GROUND} Only these inks: fluorescent pink #FF48B0, yellow #FFE800, blue #0078BF, navy #23356B, and white paper #F4F0E6.`,
};

/**
 * The prompt a piece is drawn from: the stage's material and palette, then
 * what the visitor asked for. A stage with no style of its own is drawn as
 * cut paper in its own colours.
 */
export function drawPrompt(stage: string, prompt: string): string {
  const style = STAGE_STYLES[stage] ?? `${CUT_PAPER} ${GROUND}`;
  return `${style}\n\nThe piece: ${prompt.trim()}`;
}

/** Where the brain serves its drawn pieces, as `<id>.webp`. */
export const DRAWN_PIECE_PATH: string = "/paperstage/drawn";

/** The file a drawn piece is served as. */
export function drawnPieceUrl(id: string): string {
  return `${DRAWN_PIECE_PATH}/${id}.webp`;
}
