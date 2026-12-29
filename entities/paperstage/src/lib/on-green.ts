import { PNG } from "pngjs";

/** The square a piece is redrawn on, as the image model draws it. */
const SQUARE = 1024;
/** The piece's longer side on it: room around it, as a drawn piece has. */
const FILL = 900;

/**
 * A piece laid on a square of chroma green, centered, its longer side at
 * about nine tenths of the square, its clear parts showing the green: the
 * picture a redraw keeps the piece from, on the ground it is keyed out of.
 */
export async function onGreen(piece: Uint8Array): Promise<Uint8Array> {
  const scaled = PNG.sync.read(
    Buffer.from(
      await new Bun.Image(piece)
        .resize(FILL, FILL, { fit: "inside" })
        .png()
        .bytes(),
    ),
  );
  const left = Math.floor((SQUARE - scaled.width) / 2);
  const top = Math.floor((SQUARE - scaled.height) / 2);
  const out = new PNG({ width: SQUARE, height: SQUARE });
  for (let y = 0; y < SQUARE; y++) {
    for (let x = 0; x < SQUARE; x++) {
      const o = (y * SQUARE + x) * 4;
      const sx = x - left;
      const sy = y - top;
      const inside =
        sx >= 0 && sy >= 0 && sx < scaled.width && sy < scaled.height;
      const i = (sy * scaled.width + sx) * 4;
      const alpha = inside ? (scaled.data[i + 3] ?? 0) / 255 : 0;
      const over = (value: number, ground: number): number =>
        Math.round(value * alpha + ground * (1 - alpha));
      out.data[o] = over(inside ? (scaled.data[i] ?? 0) : 0, 0);
      out.data[o + 1] = over(inside ? (scaled.data[i + 1] ?? 0) : 0, 255);
      out.data[o + 2] = over(inside ? (scaled.data[i + 2] ?? 0) : 0, 0);
      out.data[o + 3] = 255;
    }
  }
  return new Uint8Array(PNG.sync.write(out));
}
