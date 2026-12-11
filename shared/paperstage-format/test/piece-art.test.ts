import { describe, expect, it } from "bun:test";
import { cutoutArt } from "paperstage";
import { nearestFlatTone, pieceArt, piecePalette } from "../src/piece-art";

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

  it("snaps a color to its nearest tone", () => {
    expect(nearestFlatTone(0x0f, 0x0a, 0x06).variable).toBe("--ps-flat-ink");
    expect(nearestFlatTone(0xe2, 0x76, 0x3c).variable).toBe("--ps-flat-accent");
    expect(nearestFlatTone(0xf3, 0xe6, 0xcc).variable).toBe("--ps-flat-light");
  });
});
