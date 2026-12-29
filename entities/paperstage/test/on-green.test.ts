import { describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import { onGreen } from "../src/lib/on-green";

/** A clear picture with one solid block across its middle. */
function cutout(width: number, height: number): Uint8Array {
  const png = new PNG({ width, height });
  png.data = Buffer.from(
    Array.from({ length: width * height }, (_, index) => {
      const y = Math.floor(index / width);
      return y >= height / 4 && y < (height * 3) / 4
        ? [200, 40, 30, 255]
        : [0, 0, 0, 0];
    }).flat(),
  );
  return new Uint8Array(PNG.sync.write(png));
}

describe("a piece laid on the green", () => {
  it("is centered on a square of chroma green, its longer side at about nine tenths", async () => {
    const square = PNG.sync.read(Buffer.from(await onGreen(cutout(200, 100))));
    const at = (x: number, y: number): number[] => [
      ...square.data.subarray((y * 1024 + x) * 4, (y * 1024 + x) * 4 + 4),
    ];

    expect([square.width, square.height]).toEqual([1024, 1024]);
    expect(at(0, 0)).toEqual([0, 255, 0, 255]);
    // The piece's clear parts show the green through them.
    expect(at(512, 300)).toEqual([0, 255, 0, 255]);
    expect(at(512, 512)).toEqual([200, 40, 30, 255]);
    // 200 wide → 900 wide, from x 62 to 962.
    expect(at(70, 512)).toEqual([200, 40, 30, 255]);
    expect(at(40, 512)).toEqual([0, 255, 0, 255]);
  });
});
