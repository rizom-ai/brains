import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { DEPTHS, IMAGE_ID, STAGE_NAME, stageFamily } from "paperstage";

type Depth = (typeof DEPTHS)[number];

/** What can be drawn: a cut-out piece, or a strip of scenery for a layered scene. */
export const DRAWN_KINDS = ["piece", "strip"] as const;
export type DrawnKind = (typeof DRAWN_KINDS)[number];

/** The families a piece is drawn in: one ink has no drawings of its own. */
export const DRAWN_FAMILIES = ["cut-paper", "print", "flat"] as const;
export type DrawnFamily = (typeof DRAWN_FAMILIES)[number];

/** How far back a strip of scenery stands: the stage's own depths. */
export const STRIP_DEPTHS: typeof DEPTHS = DEPTHS;
export type StripDepth = Depth;

/** A drawn piece's id: `drawn-` and a random tail, never a name a visitor picks. */
export const DRAWN_PIECE_ID: RegExp = /^drawn-[a-z0-9]{12,32}$/;

/**
 * What a drawn piece records: the file, which its bytes always tell again,
 * and what was asked for which stage, in which family, which a piece read back from its file
 * alone no longer knows.
 */
export const paperstagePieceMetadataSchema: z.ZodObject<{
  prompt: z.ZodOptional<z.ZodString>;
  stage: z.ZodOptional<z.ZodString>;
  family: z.ZodOptional<
    z.ZodEnum<{ "cut-paper": "cut-paper"; print: "print"; flat: "flat" }>
  >;
  from: z.ZodOptional<z.ZodString>;
  kind: z.ZodOptional<z.ZodEnum<{ piece: "piece"; strip: "strip" }>>;
  depth: z.ZodOptional<z.ZodEnum<{ [D in Depth]: D }>>;
  mediaType: z.ZodString;
  format: z.ZodString;
  width: z.ZodNumber;
  height: z.ZodNumber;
}> = z.object({
  prompt: z.string().min(1).optional(),
  stage: z.string().regex(STAGE_NAME).optional(),
  /** The family it was drawn in, which every stage of that family shows. */
  family: z.enum(DRAWN_FAMILIES).optional(),
  /** The piece it is a drawing of, in another family, when it is one. */
  from: z.string().regex(IMAGE_ID).optional(),
  kind: z.enum(DRAWN_KINDS).optional(),
  depth: z.enum(STRIP_DEPTHS).optional(),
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
  kind: z.ZodDefault<z.ZodEnum<{ piece: "piece"; strip: "strip" }>>;
  depth: z.ZodOptional<z.ZodEnum<{ [D in Depth]: D }>>;
  spendLeaseId: z.ZodOptional<z.ZodString>;
}>;

/** A draw: a piece, or a strip, which always stands at a depth. */
export const drawPieceInputSchema: DrawPieceInputSchema = z
  .object({
    id: z.string().regex(DRAWN_PIECE_ID),
    prompt: z.string().trim().min(3).max(300),
    stage: z.string().regex(STAGE_NAME),
    kind: z.enum(DRAWN_KINDS).default("piece"),
    depth: z.enum(STRIP_DEPTHS).optional(),
    /** The reservation in the brain's budget the draw settles once drawn. */
    spendLeaseId: z.string().min(1).max(100).optional(),
  })
  .refine((draw) => (draw.kind === "strip") === (draw.depth !== undefined), {
    message: "A strip stands at a depth; a piece has none",
    path: ["depth"],
  });

export type DrawPieceInput = z.output<typeof drawPieceInputSchema>;

/** Draw one piece, or one strip of scenery, in a stage's family from what a visitor described, as a cut-out. */
export const drawPieceJobContract: JobContract<DrawPieceInputSchema> =
  defineJobContract({
    type: "paperstage-piece:draw",
    input: drawPieceInputSchema,
  });

const GROUND =
  "The piece stands alone, centered, whole and uncropped, on a completely flat, uniform pure chroma-green background (#00FF00) that fills the whole frame; no green anywhere on the piece itself.";
const STRIP_GROUND =
  "The strip spans the full width of the frame edge to edge, its bottom edge is perfectly straight and horizontal along the bottom of the frame, and everything above its cut top edge is a completely flat, uniform pure chroma-green background (#00FF00); no green anywhere on the scenery itself.";
/**
 * The style a stage's pieces are drawn in: its family's, or Theatre's own.
 * Theatre is cut paper like the rest of its family, drawn in its indigo
 * palette so its pictures keep its colors.
 */
export const DRAW_STYLES = ["cut-paper", "theatre", "print", "flat"] as const;
export type DrawStyle = (typeof DRAW_STYLES)[number];

/** The stages drawn in a style of their own rather than their family's. */
const STAGE_STYLES: ReadonlyMap<string, DrawStyle> = new Map([
  ["theatre", "theatre"],
]);

/** A style's material and palette, as a prompt asks for them. */
export interface DrawStyleText {
  material: string;
  palette: string;
}

/**
 * How each style's pieces are drawn: its material and its palette.
 * Style is drawn, color is filtered: every stage in a family shares these
 * drawings and lays its own inks and texture on them.
 */
export const DRAW_STYLE_TEXTS: Readonly<Record<DrawStyle, DrawStyleText>> = {
  "cut-paper": {
    material:
      "cut from paper: flat matte shapes with crisp scissor-cut edges and a faint paper grain, layered paper giving slight depth, no outlines, no gradients, no text, no cast shadow.",
    palette:
      "Palette: deep umber ink #1D1611, umber #4A3A2C, lamp red #A8281E, ochre #C27A2C, cream #F1E3C6, and for plants only an olive #6D7A38.",
  },
  theatre: {
    material:
      "cut from paper for a toy paper theatre, in flat woodblock colors: matte shapes with crisp scissor-cut edges, each shape key-lined with a thin indigo edge, a faint paper grain, layered paper giving slight depth, no gradients, no text, no cast shadow.",
    palette:
      "Palette: indigo ink #1F1B3D, soft indigo #4D4770, vermilion #E2553A, deep vermilion #C4432B, marigold #E3A63A, cornflower blue #7E9BD1, pale sky blue #A9BEE3, warm paper #FFF8EA, and for plants only a deep green #1F6F5C.",
  },
  print: {
    material:
      "printed by risograph and cut out: flat overprinted spot colors with slight misregistration and a fine halftone grain, crisp cut edges, no outlines, no text, no cast shadow.",
    palette:
      "Only these inks: fluorescent pink #FF48B0, yellow #FFE800, blue #0078BF, navy #23356B, and white paper #F4F0E6.",
  },
  flat: {
    material:
      "a flat vector illustration: three or four solid tones, crisp clean shapes, no texture, no gradients, no outlines, no text, no cast shadow.",
    palette:
      "Only three or four of these tones: ink #18132A, burnt orange #B8410C, sand #E8D8BC, lavender gray #8A84A0.",
  },
};

/**
 * The family a stage's pieces are drawn in: its own, or cut paper for a
 * one-ink stage, whose ink does the rest.
 */
export function drawFamily(stage: string): DrawnFamily {
  const family = stageFamily(stage);
  return family === "one-ink" ? "cut-paper" : family;
}

/** The style a stage's pieces are drawn in: its own where it has one, else its family's. */
export function drawStyle(stage: string): DrawStyle {
  return STAGE_STYLES.get(stage) ?? drawFamily(stage);
}

const styleOf = (stage: string): DrawStyleText =>
  DRAW_STYLE_TEXTS[drawStyle(stage)];

/**
 * The prompt a piece is drawn from: its stage family's material and palette,
 * then what the visitor asked for.
 */
export function drawPrompt(stage: string, prompt: string): string {
  const { material, palette } = styleOf(stage);
  const style = `A single stage piece, ${material} ${GROUND} ${palette}`;
  return `${style.trim()}\n\nThe piece: ${prompt.trim()}`;
}

/** How much of the frame a strip fills at each depth, and how it is shaped. */
const STRIP_FRAMING: Readonly<Record<Depth, string>> = {
  far: "It is seen from far away: large, simple shapes in pale colors, filling the lower half of the frame.",
  back: "It fills the lower third of the frame with broad, simple shapes.",
  middle:
    "It fills the lower third of the frame, its shapes close together so they form one continuous strip.",
  near: "It fills the lower quarter of the frame, its shapes close together so they form one continuous strip.",
  front:
    "It fills only the lowest eighth of the frame, with a lively uneven top edge.",
};

/**
 * The prompt a strip of scenery is drawn from: a full-width band on the
 * green with a straight bottom, filling as much of the frame as its depth
 * asks, in its stage family's material and palette.
 */
export function drawStripPrompt(
  stage: string,
  depth: Depth,
  prompt: string,
): string {
  const { material, palette } = styleOf(stage);
  const style = `A single wide strip of scenery for a stage, ${material} ${STRIP_GROUND} ${STRIP_FRAMING[depth]} ${palette}`;
  return `${style.trim()}\n\nThe scenery: ${prompt.trim()}`;
}

/** Where the brain serves its drawn pieces, as `<id>.webp`. */
export const DRAWN_PIECE_PATH: string = "/paperstage/drawn";

/** The file a drawn piece is served as. */
export function drawnPieceUrl(id: string): string {
  return `${DRAWN_PIECE_PATH}/${id}.webp`;
}
