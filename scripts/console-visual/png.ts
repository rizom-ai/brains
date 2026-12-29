import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";

/** A capture fails when more than this share of its pixels changed. */
export const CHANGED_PIXEL_THRESHOLD = 0.002;
/** Largest per-channel difference that still counts as the same pixel. */
const CHANNEL_TOLERANCE = 12;
/** Brightness step to a neighbor that makes a pixel part of an edge. */
const EDGE_CONTRAST = 32;

interface Image {
  width: number;
  height: number;
  data: Buffer;
}

function brightness(image: Image, pixel: number): number {
  const offset = pixel * 4;
  return (
    (image.data.readUInt8(offset) +
      image.data.readUInt8(offset + 1) +
      image.data.readUInt8(offset + 2)) /
    3
  );
}

/** Whether a neighbor of the pixel differs from it in brightness by an edge's step. */
function onEdge(image: Image, pixel: number): boolean {
  const x = pixel % image.width;
  const y = Math.floor(pixel / image.width);
  const own = brightness(image, pixel);
  return [-1, 0, 1].some((dy) =>
    [-1, 0, 1].some((dx) => {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx === 0 && dy === 0) || nx < 0 || ny < 0) return false;
      if (nx >= image.width || ny >= image.height) return false;
      return (
        Math.abs(brightness(image, ny * image.width + nx) - own) > EDGE_CONTRAST
      );
    }),
  );
}

/**
 * Chrome smooths a glyph's edges in color (subpixel) or in grey depending on
 * how it layered the text, which the page does not decide: the same edge
 * pixel keeps its brightness and alpha either way. Such a pixel, on an edge
 * in both images, is the same pixel; a recolored flat area is not.
 */
function onlySmoothingDiffers(
  left: Image,
  right: Image,
  pixel: number,
): boolean {
  const offset = pixel * 4 + 3;
  return (
    Math.abs(left.data.readUInt8(offset) - right.data.readUInt8(offset)) <=
      CHANNEL_TOLERANCE &&
    Math.abs(brightness(left, pixel) - brightness(right, pixel)) <=
      CHANNEL_TOLERANCE &&
    onEdge(left, pixel) &&
    onEdge(right, pixel)
  );
}

/**
 * The share of pixels whose red, green, blue, or alpha channel moved by more
 * than the tolerance, a change of smoothing on an edge aside; 1 when the two
 * images differ in size.
 */
export function changedPixelRatio(actual: Buffer, baseline: Buffer): number {
  const left = PNG.sync.read(actual);
  const right = PNG.sync.read(baseline);
  if (left.width !== right.width || left.height !== right.height) return 1;
  let changed = 0;
  const pixels = left.width * left.height;
  for (let offset = 0; offset < left.data.length; offset += 4) {
    if (
      [0, 1, 2, 3].some(
        (channel) =>
          Math.abs(
            left.data.readUInt8(offset + channel) -
              right.data.readUInt8(offset + channel),
          ) > CHANNEL_TOLERANCE,
      ) &&
      !onlySmoothingDiffers(left, right, offset / 4)
    )
      changed += 1;
  }
  return changed / pixels;
}

export async function comparePng(
  actual: Buffer,
  baselinePath: string,
): Promise<number> {
  return changedPixelRatio(actual, await readFile(baselinePath));
}

/** A flat, single-color PNG encoded once for deterministic fixtures. */
export function solidPng(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
): Uint8Array<ArrayBuffer> {
  const png = new PNG({ width, height });
  png.data.set(Array.from({ length: width * height }, () => rgba).flat());
  // PNG.sync.write hands back a Node Buffer, whose ArrayBufferLike backing is
  // not a BodyInit. The view is the same bytes without a copy of the pixels.
  return new Uint8Array(PNG.sync.write(png));
}
