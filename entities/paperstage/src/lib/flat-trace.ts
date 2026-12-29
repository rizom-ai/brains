import {
  ColorMode,
  Hierarchical,
  PathSimplifyMode,
  optimizeSync,
  vectorizeRawSync,
  type Config,
} from "@neplex/vectorizer";
import { flatFill, nearestFlatTone } from "@brains/paperstage-format";
import type { Pixels } from "./key-out";

/**
 * Every pixel snapped to the nearest of the four tones; a pixel less than
 * half shown is made clear, so the tracer sees hard edges only.
 */
export function snapToFlatTones(data: Uint8Array): Uint8Array {
  const snapped = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i + 3] ?? 0) < 128) continue;
    const tone = nearestFlatTone(
      data[i] ?? 0,
      data[i + 1] ?? 0,
      data[i + 2] ?? 0,
    );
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
  return flatFill(
    nearestFlatTone(value >> 16, (value >> 8) & 255, value & 255),
  );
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
