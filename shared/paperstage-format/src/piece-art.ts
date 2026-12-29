import { cutoutArt, cutoutPalette } from "paperstage";
import { drawFamily } from "./pieces";

/** One of the four tones a flat picture is drawn in. */
export interface FlatTone {
  /** The CSS variable a stage sets it by. */
  variable: string;
  /** The tone itself, the variable's fallback. */
  hex: string;
  rgb: readonly [number, number, number];
  /** The color a pixel or an art color is matched to it by. */
  near: readonly [number, number, number];
}

/**
 * The four tones flat pictures are drawn in, dark to light: each a CSS
 * variable a stage sets, with the tone itself as the fallback. The second
 * tone is shown lighter than the slate it is matched by, so it reads
 * against the ink and the paper alike, while the night's browns and a
 * drawing's mid strokes still land on it rather than on the accent.
 */
export const FLAT_TONES: readonly FlatTone[] = [
  {
    variable: "--ps-flat-ink",
    hex: "#18132A",
    rgb: [0x18, 0x13, 0x2a],
    near: [0x18, 0x13, 0x2a],
  },
  {
    variable: "--ps-flat-mid",
    hex: "#8A84A0",
    rgb: [0x8a, 0x84, 0xa0],
    near: [0x5b, 0x55, 0x6b],
  },
  {
    variable: "--ps-flat-accent",
    hex: "#B8410C",
    rgb: [0xb8, 0x41, 0x0c],
    near: [0xb8, 0x41, 0x0c],
  },
  {
    variable: "--ps-flat-light",
    hex: "#E8D8BC",
    rgb: [0xe8, 0xd8, 0xbc],
    near: [0xe8, 0xd8, 0xbc],
  },
];

/** The nearest tone to a color, weighted as the eye weighs red, green and blue. */
export function nearestFlatTone(r: number, g: number, b: number): FlatTone {
  const distance = ({ near: [tr, tg, tb] }: FlatTone): number =>
    2 * (r - tr) ** 2 + 4 * (g - tg) ** 2 + 3 * (b - tb) ** 2;
  return FLAT_TONES.reduce((best, tone) =>
    distance(tone) < distance(best) ? tone : best,
  );
}

/** A tone as an SVG fill: its variable, with the tone as the fallback. */
export function flatFill(tone: FlatTone): string {
  return `var(${tone.variable}, ${tone.hex})`;
}

/** The palette the built-in pieces are printed in on `stage`: flat on a flat stage. */
export function piecePalette(stage: string | undefined): string {
  return stage !== undefined && drawFamily(stage) === "flat"
    ? "flat"
    : cutoutPalette(stage);
}

/**
 * A built-in piece's SVG in a palette, or undefined for an id that is no
 * piece. The flat palette is the night's art in the four flat tones, its
 * glows left out: flat has no light of its own.
 */
export function pieceArt(id: string, palette: string): string | undefined {
  if (palette !== "flat") return cutoutArt(id, palette);
  const night = cutoutArt(id, "night");
  if (night === undefined) return undefined;
  return night
    .replace(/<[^>]*\bfilter="url\(#[^"]*\)"[^>]*\/>\s*/g, "")
    .replace(/fill="#([0-9a-fA-F]{6})"/g, (_, hex: string) => {
      const value = Number.parseInt(hex, 16);
      const tone = nearestFlatTone(
        value >> 16,
        (value >> 8) & 255,
        value & 255,
      );
      return `fill="${flatFill(tone)}"`;
    });
}
