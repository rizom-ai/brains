import { describe, expect, it } from "bun:test";
import { cutoutArt } from "paperstage";
import {
  FLAT_TONES,
  nearestFlatTone,
  pieceArt,
  piecePalette,
} from "../src/piece-art";

/** WCAG contrast between two hex colors. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const [r = 0, g = 0, bl = 0] = [1, 3, 5]
      .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort(
    (x, y) => y - x,
  );
  return (light + 0.05) / (dark + 0.05);
}

describe("the built-in pieces on each stage", () => {
  it("prints them in the stage's inks, and in the flat tones on a flat stage", () => {
    expect(piecePalette("riso")).toBe("riso");
    expect(piecePalette("paper")).toBe("night");
    expect(piecePalette("flat")).toBe("flat");
    expect(piecePalette("site")).toBe("flat");
    expect(piecePalette(undefined)).toBe("night");
    expect(piecePalette("flat-ish")).toBe("night");
  });

  it("draws a flat piece from the night's in the four tones, without a glow", () => {
    const art = pieceArt("landscape-moon", "flat") ?? "";
    expect(art).not.toContain("filter=");
    expect(art).not.toMatch(/fill="#/);
    expect(art).toContain('fill="var(--ps-flat-light, #E8D8BC)"');
    expect(pieceArt("landscape-moon", "riso")).toBe(
      cutoutArt("landscape-moon", "riso"),
    );
    expect(pieceArt("nothing", "flat")).toBeUndefined();
  });

  it("keeps the second tone clear of the ink, the paper and the light tone", () => {
    const tone = (variable: string): string =>
      FLAT_TONES.find((one) => one.variable === variable)?.hex ?? "";
    const mid = tone("--ps-flat-mid");
    expect(contrast(mid, tone("--ps-flat-ink"))).toBeGreaterThanOrEqual(4.5);
    // The flat stage's paper.
    expect(contrast(mid, "#FBFAF6")).toBeGreaterThanOrEqual(3);
    expect(contrast(mid, tone("--ps-flat-light"))).toBeGreaterThanOrEqual(2.4);
  });

  it("snaps a color to its nearest tone", () => {
    expect(nearestFlatTone(0x0f, 0x0a, 0x06).variable).toBe("--ps-flat-ink");
    expect(nearestFlatTone(0xe2, 0x76, 0x3c).variable).toBe("--ps-flat-accent");
    expect(nearestFlatTone(0xf3, 0xe6, 0xcc).variable).toBe("--ps-flat-light");
    // The night's mid browns stay the second tone, not the accent.
    expect(nearestFlatTone(0x6b, 0x4e, 0x33).variable).toBe("--ps-flat-mid");
    expect(nearestFlatTone(0x5e, 0x4a, 0x36).variable).toBe("--ps-flat-mid");
    // A drawing's second tone, drawn as asked, is found as itself.
    for (const tone of FLAT_TONES)
      expect(nearestFlatTone(...tone.rgb).variable).toBe(tone.variable);
  });
});
