import { PNG } from "pngjs";

/**
 * How far green stands above red and blue. Over KEYED it is the ground and
 * goes; between SOFT and KEYED it is a fringe, kept in part and with its
 * green taken out; under SOFT it is the piece's own colour.
 */
const SOFT = 60;
const KEYED = 140;

/** How much a pixel shows, and its green once the ground's spill is out. */
function keyed(
  r: number,
  g: number,
  b: number,
): { alpha: number; green: number } {
  const lift = g - Math.max(r, b);
  if (lift > KEYED) return { alpha: 0, green: g };
  if (lift <= SOFT) return { alpha: 255, green: g };
  return {
    alpha: Math.round(((KEYED - lift) / (KEYED - SOFT)) * 255),
    green: Math.max(r, b),
  };
}

/** The smallest box holding every pixel that shows, if any does. */
function inkBox(
  data: Uint8Array,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number } | undefined {
  const shows = (x: number, y: number): boolean =>
    (data[(y * width + x) * 4 + 3] ?? 0) > 0;
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => shows(x, y)).some(Boolean),
  );
  const columns = Array.from({ length: width }, (_, x) =>
    Array.from({ length: height }, (__, y) => shows(x, y)).some(Boolean),
  );
  const top = rows.indexOf(true);
  const left = columns.indexOf(true);
  if (top === -1 || left === -1) return undefined;
  const bottom = rows.lastIndexOf(true);
  const right = columns.lastIndexOf(true);
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/** A picture as RGBA pixels. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

/**
 * A picture drawn on flat chroma green with the ground made clear and the
 * fringe softened and its green taken out, at its full size.
 */
export function keyGreen(drawn: Uint8Array): Pixels {
  const source = PNG.sync.read(Buffer.from(drawn));
  const pixels = source.data;
  const data = Uint8Array.from(pixels, (value, index) => {
    const base = index - (index % 4);
    const result = keyed(
      pixels[base] ?? 0,
      pixels[base + 1] ?? 0,
      pixels[base + 2] ?? 0,
    );
    const channel = index % 4;
    if (channel === 3) return Math.min(value, result.alpha);
    if (channel === 1) return result.green;
    return value;
  });
  return {
    width: source.width,
    height: source.height,
    data: despillEdges(data, source.width, source.height),
  };
}

/** How far in from a clear pixel the ground's green can bleed into an edge. */
const EDGE = 2;
/** Green this bright at an edge is the ground's, not the piece's own. */
const SPILL = 200;

/**
 * The edges of what shows, with the ground's green taken out where it bled
 * into a pale colour at full strength. A piece's own darker greens, and
 * everything away from an edge, keep their colour.
 */
function despillEdges(
  data: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const alpha = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 255
      : (data[(y * width + x) * 4 + 3] ?? 0);
  const reach = Array.from({ length: EDGE * 2 + 1 }, (_, i) => i - EDGE);
  const nearClear = (x: number, y: number): boolean =>
    reach.some((dy) => reach.some((dx) => alpha(x + dx, y + dy) < 255));
  return Uint8Array.from(data, (value, index) => {
    if (index % 4 !== 1 || value < SPILL) return value;
    const pixel = Math.floor(index / 4);
    const other = Math.max(data[index - 1] ?? 0, data[index + 1] ?? 0);
    if (value <= other || (data[index + 2] ?? 0) === 0) return value;
    return nearClear(pixel % width, Math.floor(pixel / width)) ? other : value;
  });
}

/** Pixels as a PNG. */
export function encodePng({ width, height, data }: Pixels): Uint8Array {
  const out = new PNG({ width, height });
  out.data = Buffer.from(data);
  return new Uint8Array(PNG.sync.write(out));
}

/**
 * A piece drawn on flat chroma green, as a cut-out: the ground made clear,
 * the fringe softened and its green taken out, and the picture trimmed to
 * the piece. Throws when nothing but ground was drawn.
 */
export function keyOutGreen(drawn: Uint8Array): Uint8Array {
  return encodePng(trimToInk(keyGreen(drawn)));
}

/**
 * Keyed pixels trimmed to what shows. Throws when nothing but ground was
 * drawn.
 */
export function trimToInk({ width, height, data: clear }: Pixels): Pixels {
  const box = inkBox(clear, width, height);
  if (!box) throw new Error("The picture came back empty: nothing was drawn");
  return {
    width: box.w,
    height: box.h,
    data: new Uint8Array(
      Buffer.concat(
        Array.from({ length: box.h }, (_, row) => {
          const start = ((box.y + row) * width + box.x) * 4;
          return Buffer.from(clear.subarray(start, start + box.w * 4));
        }),
      ),
    ),
  };
}
