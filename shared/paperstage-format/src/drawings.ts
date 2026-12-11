import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { IMAGE_ID } from "paperstage";
import { DRAWN_PIECE_PATH } from "./pieces";

/**
 * The families a piece has drawings of its own in. Style is drawn, color is
 * filtered: every stage of a family shows its drawing; one ink has none and
 * recolors the cut-paper drawing.
 */
export const REDRAWN_FAMILIES = ["cut-paper", "print", "flat"] as const;
export type RedrawnFamily = (typeof REDRAWN_FAMILIES)[number];

/** The family of the stages the format ships whose pictures are not cut paper. */
export const STAGE_PICTURES: Readonly<Record<string, RedrawnFamily>> = {
  riso: "print",
  grocer: "print",
  flat: "flat",
  site: "flat",
};

/**
 * The family a stage's pictures are drawn in. A one-ink stage, a site's own
 * stage, and no stage at all show cut paper.
 */
export function pictureFamily(stage: string | null | undefined): RedrawnFamily {
  return (stage ? STAGE_PICTURES[stage] : undefined) ?? "cut-paper";
}

const FAMILY_SUFFIX = new RegExp(`^(.+)--(${REDRAWN_FAMILIES.join("|")})$`);

/** The id of a piece's drawing in a family: the piece's id and the family. */
export function familyDrawingId(from: string, family: RedrawnFamily): string {
  return `${from}--${family}`;
}

/** The piece and family a drawing's id names, if it names one. */
export function familyDrawingFrom(
  id: string,
): { from: string; family: RedrawnFamily } | undefined {
  const match = FAMILY_SUFFIX.exec(id);
  const from = match?.[1];
  const family = REDRAWN_FAMILIES.find((one) => one === match?.[2]);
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
  spendLeaseId: z.ZodOptional<z.ZodString>;
}>;

/** A redraw: which piece, in which family, and the reservation it settles. */
export const redrawPieceInputSchema: RedrawPieceInputSchema = z.object({
  from: fromSchema,
  family: z.enum(REDRAWN_FAMILIES),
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

/** Each family's technique, as a redraw asks for it: material, ground, palette. */
const REDRAW_STYLES: Readonly<Record<RedrawnFamily, string>> = {
  "cut-paper": `cut from paper: flat matte shapes with crisp scissor-cut edges and a faint paper grain, layered paper giving slight depth, no outlines, no gradients, no text, no cast shadow. ${GROUND} Palette: deep umber ink #1D1611, umber #4A3A2C, lamp red #A8281E, ochre #C27A2C, cream #F1E3C6, and for plants only an olive #6D7A38.`,
  print: `printed by risograph and cut out: flat overprinted spot colors with slight misregistration and a fine halftone grain, crisp cut edges, no outlines, no text, no cast shadow. Only these inks: fluorescent pink #FF48B0, yellow #FFE800, blue #0078BF, navy #23356B, and white paper #F4F0E6. ${GROUND}`,
  // Exactly the four tones a flat drawing is traced in.
  flat: `a flat vector illustration: 3 to 4 solid tones only (a very dark tone, a mid tone, one accent tone, and a light tone), large simple shapes with clean smooth edges, no gradients, no texture, no grain, no shading, no outlines thinner than a finger, no text, no shadow. Use exactly these flat colors: dark #18132A, mid #5B556B, accent #B8410C, light #E8D8BC. ${GROUND}`,
};

/**
 * The prompt a piece is redrawn from, with the piece itself as the picture:
 * keep everything it shows, change only the technique. Without the picture
 * the model draws a different piece.
 */
export function redrawPrompt(family: RedrawnFamily): string {
  return `Redraw this exact piece in a different technique. Keep the subject, its pose, proportions, silhouette and composition identical — same parts in the same places, same framing — and change only the technique and colors. The new technique: a single stage piece for a paper theatre, ${REDRAW_STYLES[family]}`;
}

/** Each piece's drawings by family, as served. */
export type FamilyDrawings = Readonly<
  Record<string, Partial<Record<RedrawnFamily, string>>>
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
