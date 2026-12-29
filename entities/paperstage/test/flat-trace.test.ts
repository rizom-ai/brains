import { describe, expect, it } from "bun:test";
import { FLAT_TONES } from "@brains/paperstage-format";
import { snapToFlatTones, traceFlat } from "../src/lib/flat-trace";

const DARK: [number, number, number] = [0x18, 0x13, 0x2a];
const ACCENT: [number, number, number] = [0xb8, 0x41, 0x0c];

/** A keyed flat drawing: a dark block over an accent block, a soft edge, clear around. */
function keyedFlat(): { width: number; height: number; data: Uint8Array } {
  const width = 24;
  const height = 24;
  const data = Uint8Array.from(
    Array.from({ length: width * height }, (_, index) => {
      const x = index % width;
      const y = Math.floor(index / width);
      if (x < 4 || x >= 20 || y < 4 || y >= 20) return [0, 0, 0, 0];
      // Near the requested tones, as a model's flat colors come back.
      if (y < 12) return [DARK[0] + 6, DARK[1] - 3, DARK[2] + 4, 255];
      // A half-clear fringe pixel row: clear once snapped.
      if (y === 19) return [ACCENT[0], ACCENT[1], ACCENT[2], 100];
      return [ACCENT[0] - 8, ACCENT[1] + 5, ACCENT[2], 255];
    }).flat(),
  );
  return { width, height, data };
}

describe("a flat drawing's tones", () => {
  it("snaps every shown pixel to the nearest of the four tones and clears the half-clear ones", () => {
    const { data } = keyedFlat();
    const snapped = snapToFlatTones(data);
    const at = (x: number, y: number): number[] => [
      ...snapped.subarray((y * 24 + x) * 4, (y * 24 + x) * 4 + 4),
    ];
    expect(at(8, 6)).toEqual([...DARK, 255]);
    expect(at(8, 15)).toEqual([...ACCENT, 255]);
    expect(at(8, 19)).toEqual([0, 0, 0, 0]);
    expect(at(0, 0)).toEqual([0, 0, 0, 0]);
  });

  it("names four tones, dark to light, each a variable with its color as fallback", () => {
    expect(FLAT_TONES.map((tone) => tone.variable)).toEqual([
      "--ps-flat-ink",
      "--ps-flat-mid",
      "--ps-flat-accent",
      "--ps-flat-light",
    ]);
  });
});

describe("tracing a flat drawing", () => {
  it("traces it to an SVG whose fills are the tones' variables, keeping its size as the viewBox", () => {
    const svg = traceFlat(keyedFlat());
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(svg).not.toMatch(/\swidth="\d+"/);
    const fills = [...svg.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]);
    expect(fills.length).toBeGreaterThan(0);
    expect(new Set(fills)).toEqual(
      new Set([
        "var(--ps-flat-ink, #18132A)",
        "var(--ps-flat-accent, #B8410C)",
      ]),
    );
  });

  it("refuses a drawing with nothing on it", () => {
    expect(() =>
      traceFlat({ width: 4, height: 4, data: new Uint8Array(64) }),
    ).toThrow("nothing was drawn");
  });
});
