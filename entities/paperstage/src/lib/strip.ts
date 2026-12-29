import type { StripDepth } from "@brains/paperstage-format";
import { encodePng, keyGreen, type Pixels } from "./key-out";

/**
 * How each depth's strip is shaped: its height as a share of its width,
 * and whether it is drawn at half size and mirrored once across, so the
 * shapes of a shallow strip stay whole instead of being cut through.
 */
const STRIP_SHAPES: Readonly<
  Record<StripDepth, { height: number; tiled: boolean }>
> = {
  far: { height: 0.28, tiled: false },
  back: { height: 0.16, tiled: false },
  middle: { height: 0.16, tiled: false },
  near: { height: 0.11, tiled: true },
  front: { height: 0.06, tiled: true },
};

const at = (picture: Pixels, x: number, y: number, channel: number): number =>
  picture.data[(y * picture.width + x) * 4 + channel] ?? 0;

/** The picture at half its size, each pixel the four under it, weighed by how much they show. */
function halve(picture: Pixels): Pixels {
  const width = Math.floor(picture.width / 2);
  const height = Math.floor(picture.height / 2);
  const data = Uint8Array.from({ length: width * height * 4 }, (_, index) => {
    const pixel = Math.floor(index / 4);
    const channel = index % 4;
    const x = (pixel % width) * 2;
    const y = Math.floor(pixel / width) * 2;
    const under: Array<[number, number]> = [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ];
    const alphas = under.map(([ux, uy]) => at(picture, ux, uy, 3));
    const shown = alphas.reduce((sum, alpha) => sum + alpha, 0);
    if (channel === 3) return Math.round(shown / 4);
    if (shown === 0) return 0;
    const weighed = under.reduce(
      (sum, [ux, uy], corner) =>
        sum + at(picture, ux, uy, channel) * (alphas[corner] ?? 0),
      0,
    );
    return Math.round(weighed / shown);
  });
  return { width, height, data };
}

/** The picture twice side by side, the second mirrored, so its seams meet. */
function mirrored(picture: Pixels): Pixels {
  const { width, height } = picture;
  const data = Uint8Array.from(
    { length: width * 2 * height * 4 },
    (_, index) => {
      const pixel = Math.floor(index / 4);
      const x = pixel % (width * 2);
      const y = Math.floor(pixel / (width * 2));
      const source = x < width ? x : width * 2 - 1 - x;
      return at(picture, source, y, index % 4);
    },
  );
  return { width: width * 2, height, data };
}

/** The first row the scenery shows in: more than a stray speck of it. */
function topRow(picture: Pixels): number {
  const enough = Math.max(1, Math.ceil(picture.width / 200));
  const top = Array.from({ length: picture.height }, (_, y) =>
    Array.from({ length: picture.width }, (__, x) =>
      at(picture, x, y, 3),
    ).filter((alpha) => alpha >= 128),
  ).findIndex((row) => row.length >= enough);
  if (top === -1)
    throw new Error("The picture came back empty: nothing was drawn");
  return top;
}

/**
 * A strip of scenery drawn on flat chroma green, as a layer: the ground
 * made clear, the strip kept at its full width, and cut shallow from its
 * top edge down, to the height its depth asks; its bottom is the cut, so
 * it is straight. Near strips are drawn at half size and mirrored once
 * across first. Throws when nothing but ground was drawn.
 */
export function cutStrip(drawn: Uint8Array, depth: StripDepth): Uint8Array {
  const shape: { height: number; tiled: boolean } = STRIP_SHAPES[depth];
  const keyed = keyGreen(drawn);
  const picture = shape.tiled ? mirrored(halve(keyed)) : keyed;
  const top = topRow(picture);
  const height = Math.min(
    Math.max(1, Math.round(picture.width * shape.height)),
    picture.height - top,
  );
  const row = picture.width * 4;
  return encodePng({
    width: picture.width,
    height,
    data: picture.data.slice(top * row, (top + height) * row),
  });
}
