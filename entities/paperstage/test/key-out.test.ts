import { describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import { keyOutGreen } from "../src/lib/key-out";

/** A PNG of the given size on flat chroma green, with rectangles painted on it. */
function picture(
  width: number,
  height: number,
  paint: readonly {
    x: number;
    y: number;
    w: number;
    h: number;
    rgb: [number, number, number];
  }[],
): Uint8Array {
  const png = new PNG({ width, height });
  png.data = Buffer.from(
    Array.from({ length: width * height }, (_, index) => {
      const x = index % width;
      const y = Math.floor(index / width);
      const found = paint.find(
        (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h,
      );
      return [...(found?.rgb ?? [0, 255, 0]), 255];
    }).flat(),
  );
  return PNG.sync.write(png);
}

describe("keying out a drawn piece's green", () => {
  it("leaves only the piece, trimmed to it, on a clear ground", () => {
    const keyed = PNG.sync.read(
      Buffer.from(
        keyOutGreen(
          picture(20, 20, [{ x: 5, y: 8, w: 6, h: 4, rgb: [200, 40, 30] }]),
        ),
      ),
    );
    expect([keyed.width, keyed.height]).toEqual([6, 4]);
    expect([...keyed.data.subarray(0, 4)]).toEqual([200, 40, 30, 255]);
  });

  it("keeps a piece's own greens that are not the ground's", () => {
    const keyed = PNG.sync.read(
      Buffer.from(
        keyOutGreen(
          picture(10, 10, [{ x: 2, y: 2, w: 3, h: 3, rgb: [40, 110, 60] }]),
        ),
      ),
    );
    expect([keyed.width, keyed.height]).toEqual([3, 3]);
    expect(keyed.data[3]).toBe(255);
  });

  it("softens a fringe between piece and ground, and takes the green out of it", () => {
    const keyed = PNG.sync.read(
      Buffer.from(
        keyOutGreen(
          picture(10, 10, [
            { x: 2, y: 2, w: 4, h: 4, rgb: [200, 40, 30] },
            { x: 6, y: 2, w: 1, h: 4, rgb: [120, 200, 80] },
          ]),
        ),
      ),
    );
    expect([keyed.width, keyed.height]).toEqual([5, 4]);
    const fringe = keyed.data.subarray(16, 20);
    expect(fringe[3]).toBeGreaterThan(0);
    expect(fringe[3]).toBeLessThan(255);
    expect(fringe[1]).toBeLessThanOrEqual(
      Math.max(fringe[0] ?? 0, fringe[2] ?? 0),
    );
  });

  it("takes the ground's green out of a pale edge, and leaves a piece's own greens inside", () => {
    const keyed = PNG.sync.read(
      Buffer.from(
        keyOutGreen(
          picture(12, 12, [
            { x: 2, y: 2, w: 7, h: 7, rgb: [40, 110, 60] },
            { x: 9, y: 2, w: 1, h: 7, rgb: [235, 250, 215] },
          ]),
        ),
      ),
    );
    expect([keyed.width, keyed.height]).toEqual([8, 7]);
    const at = (x: number, y: number): number[] => [
      ...keyed.data.subarray((y * 8 + x) * 4, (y * 8 + x) * 4 + 4),
    ];
    const edge = at(7, 3);
    expect(edge[3]).toBe(255);
    expect(edge[1]).toBeLessThanOrEqual(Math.max(edge[0] ?? 0, edge[2] ?? 0));
    expect(at(3, 3)).toEqual([40, 110, 60, 255]);
  });

  it("refuses a picture with nothing on its ground", () => {
    expect(() => keyOutGreen(picture(8, 8, []))).toThrow("nothing was drawn");
  });
});
