import {
  ColorMode,
  Hierarchical,
  PathSimplifyMode,
  optimizeSync,
  vectorizeRawSync,
  type Config,
} from "@neplex/vectorizer";
import type { Pixels } from "./key-out";

/**
 * The four tones a flat drawing is drawn in, dark to light: each becomes a
 * CSS variable the stage sets, with the tone itself as the fallback.
 */
export const FLAT_TONES: readonly {
  variable: string;
  hex: string;
  rgb: readonly [number, number, number];
}[] = [
  { variable: "--ps-flat-ink", hex: "#18132A", rgb: [0x18, 0x13, 0x2a] },
  { variable: "--ps-flat-mid", hex: "#5B556B", rgb: [0x5b, 0x55, 0x6b] },
  { variable: "--ps-flat-accent", hex: "#B8410C", rgb: [0xb8, 0x41, 0x0c] },
  { variable: "--ps-flat-light", hex: "#E8D8BC", rgb: [0xe8, 0xd8, 0xbc] },
];

/** The nearest tone to a color, weighted as the eye weighs red, green and blue. */
function nearestTone(r: number, g: number, b: number): number {
  const distances = FLAT_TONES.map(({ rgb: [tr, tg, tb] }) => {
    const dr = r - tr;
    const dg = g - tg;
    const db = b - tb;
    return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
  });
  return distances.indexOf(Math.min(...distances));
}

/**
 * Every pixel snapped to the nearest of the four tones; a pixel less than
 * half shown is made clear, so the tracer sees hard edges only.
 */
export function snapToFlatTones(data: Uint8Array): Uint8Array {
  const snapped = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const tone = FLAT_TONES[
      nearestTone(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)
    ] ?? { rgb: [0, 0, 0] };
    snapped.set([...tone.rgb, 255], i);
  }
  return snapped;
}

/** How the tracer draws the tones: stacked shapes, smooth curves, no specks. */
const TRACING: Config = {
  colorMode: ColorMode.Color,
  hierarchical: Hierarchical.Stacked,
  filterSpeckle: 6,
  colorPrecision: 8,
  layerDifference: 8,
  mode: PathSimplifyMode.Spline,
  cornerThreshold: 60,
  lengthThreshold: 4,
  maxIterations: 10,
  spliceThreshold: 45,
  pathPrecision: 1,
};

/** A fill's tone as its variable, with the tone as the fallback. */
function toneFill(hex: string): string {
  const full =
    hex.length === 4
      ? [...hex.slice(1)].map((c) => c + c).join("")
      : hex.slice(1);
  const value = Number.parseInt(full, 16);
  const tone =
    FLAT_TONES[nearestTone(value >> 16, (value >> 8) & 255, value & 255)];
  return tone ? `var(${tone.variable}, ${tone.hex})` : hex;
}

/**
 * A keyed flat drawing as an SVG: its pixels snapped to the four tones,
 * traced, and each fill made its tone's variable, so a stage colors it.
 * Sized by its viewBox alone. Throws when nothing was drawn.
 */
export function traceFlat({ width, height, data }: Pixels): string {
  const snapped = snapToFlatTones(data);
  if (!snapped.some((value, index) => index % 4 === 3 && value > 0))
    throw new Error("The picture came back empty: nothing was drawn");
  const traced = optimizeSync(
    vectorizeRawSync(Buffer.from(snapped), { width, height }, TRACING),
  );
  return traced
    .replace(
      /fill="?(#[0-9a-fA-F]{3,6})"?/g,
      (_, hex: string) => `fill="${toneFill(hex)}"`,
    )
    .replace(/<svg\b([^>]*?)\s+width="\d+"\s+height="\d+"/, "<svg$1")
    .replace(/<svg\b/, `<svg viewBox="0 0 ${width} ${height}"`)
    .trim();
}
