import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { IMAGE_ID, STAGE_NAME } from "paperstage";
import { FLAT_TONES } from "./piece-art";
import {
  DRAW_STYLE_TEXTS,
  DRAWN_FAMILIES,
  DRAWN_PIECE_PATH,
  drawFamily,
  drawStyle,
  type DrawStyle,
  type DrawnFamily,
} from "./pieces";

/**
 * The family a stage's pictures are drawn in. A one-ink stage, and no stage
 * at all, show cut paper.
 */
export function pictureFamily(stage: string | null | undefined): DrawnFamily {
  return stage ? drawFamily(stage) : "cut-paper";
}

const FAMILY_SUFFIX = new RegExp(`^(.+)--(${DRAWN_FAMILIES.join("|")})$`);

/** The id of a piece's drawing in a family: the piece's id and the family. */
export function familyDrawingId(from: string, family: DrawnFamily): string {
  return `${from}--${family}`;
}

/** The piece and family a drawing's id names, if it names one. */
export function familyDrawingFrom(
  id: string,
): { from: string; family: DrawnFamily } | undefined {
  const match = FAMILY_SUFFIX.exec(id);
  const from = match?.[1];
  const family = DRAWN_FAMILIES.find((one) => one === match?.[2]);
  return from && family && IMAGE_ID.test(from) ? { from, family } : undefined;
}

/** Where a family drawing is served: as SVG when flat, as WebP otherwise. */
export function familyDrawingUrl(id: string): string {
  const flat = familyDrawingFrom(id)?.family === "flat";
  return `${DRAWN_PIECE_PATH}/${id}.${flat ? "svg" : "webp"}`;
}

/** A piece a drawing is made from: an image or a drawn piece, never another family's drawing. */
const fromSchema: z.ZodString = z
  .string()
  .max(120)
  .regex(IMAGE_ID)
  .refine((id) => familyDrawingFrom(id) === undefined, {
    message: "A drawing is made from the piece, not from another drawing",
  });

type RedrawPieceInputSchema = z.ZodObject<{
  from: typeof fromSchema;
  family: z.ZodEnum<{ "cut-paper": "cut-paper"; print: "print"; flat: "flat" }>;
  stage: z.ZodOptional<z.ZodString>;
  spendLeaseId: z.ZodOptional<z.ZodString>;
}>;

/** A redraw: which piece, in which family, for which stage, and the reservation it settles. */
export const redrawPieceInputSchema: RedrawPieceInputSchema = z.object({
  from: fromSchema,
  family: z.enum(DRAWN_FAMILIES),
  /** The stage it was asked from, whose own style a drawing in its family takes. */
  stage: z.string().regex(STAGE_NAME).optional(),
  /** The reservation in the brain's budget the redraw settles once drawn. */
  spendLeaseId: z.string().min(1).max(100).optional(),
});

export type RedrawPieceInput = z.output<typeof redrawPieceInputSchema>;

/** Draw one piece again in another family, from the piece itself. */
export const redrawPieceJobContract: JobContract<RedrawPieceInputSchema> =
  defineJobContract({
    type: "paperstage-piece:redraw",
    input: redrawPieceInputSchema,
  });

const GROUND =
  "The piece stands alone, centered, whole and uncropped, on a completely flat, uniform pure chroma-green background (#00FF00) that fills the whole frame; no green anywhere on the piece itself.";

const flatHex = (variable: string): string =>
  FLAT_TONES.find((tone) => tone.variable === variable)?.hex ?? "";

/** A cut-paper style as a redraw asks for it: material, ground, palette. */
const cutPaper = (style: "cut-paper" | "theatre"): string =>
  `a single stage piece for a paper theatre, ${DRAW_STYLE_TEXTS[style].material} ${GROUND} ${DRAW_STYLE_TEXTS[style].palette}`;

/** Each style's technique, as a redraw asks for it: material, ground, palette. */
const REDRAW_STYLES: Readonly<Record<DrawStyle, string>> = {
  "cut-paper": cutPaper("cut-paper"),
  theatre: cutPaper("theatre"),
  // Redrawn from cut paper, a print kept its layers and shadows: it is told
  // what a risograph print is, and what of the picture not to keep.
  print: `a single stage piece as a two-ink risograph print, not cut paper: printed flat onto the paper, with no paper layers, no cut edges, no lifted shapes and no shadows of any kind; keep only the picture's shapes, not its paper. Each color is a flat area of solid spot ink with a visible grainy riso texture and slight speckle where the ink runs thin; mid tones are coarse, clearly visible halftone dots; two inks overprint slightly out of register, so a thin sliver of one shows beside the other along the edges, and where they overlap they mix into a darker third color. No outlines, no gradients, no text. Only these inks: fluorescent pink #FF48B0 and blue #0078BF, with touches of yellow #FFE800 and navy #23356B, on white paper #F4F0E6. ${GROUND}`,
  // Exactly the four tones a flat drawing is traced in.
  flat: `a single stage piece for a paper theatre, a flat vector illustration: 3 to 4 solid tones only (a very dark tone, a mid tone, one accent tone, and a light tone), large simple shapes with clean smooth edges, no gradients, no texture, no grain, no shading, no outlines thinner than a finger, no text, no shadow. Use exactly these flat colors: dark ${flatHex("--ps-flat-ink")}, mid ${flatHex("--ps-flat-mid")}, accent ${flatHex("--ps-flat-accent")}, light ${flatHex("--ps-flat-light")}. ${GROUND}`,
};

/**
 * The style a redraw in `family` asks for: the stage's own when the stage
 * is of that family (Theatre's indigo cut paper), else the family's.
 */
function redrawStyle(
  family: DrawnFamily,
  stage: string | undefined,
): DrawStyle {
  return stage !== undefined && drawFamily(stage) === family
    ? drawStyle(stage)
    : family;
}

/**
 * The prompt a piece is redrawn from, with the piece itself as the picture:
 * keep everything it shows, change only the technique. Without the picture
 * the model draws a different piece.
 */
export function redrawPrompt(family: DrawnFamily, stage?: string): string {
  return `Redraw this exact piece in a different technique. Keep the subject, its pose, proportions, silhouette and composition identical — same parts in the same places, same framing — and change only the technique and colors. The new technique: ${REDRAW_STYLES[redrawStyle(family, stage)]}`;
}

/** Each piece's drawings by family, as served. */
export type FamilyDrawings = Readonly<
  Record<string, Partial<Record<DrawnFamily, string>>>
>;

/**
 * The pictures a stage shows: each piece's drawing in the stage's family
 * where it has one, else the piece as it was drawn.
 */
export function resolveFamilyImages(
  images: Readonly<Record<string, string>>,
  drawings: FamilyDrawings,
  stage: string | null | undefined,
): Record<string, string> {
  const family = pictureFamily(stage);
  return Object.fromEntries(
    Object.entries(images).map(([id, url]) => [
      id,
      drawings[id]?.[family] ?? url,
    ]),
  );
}
