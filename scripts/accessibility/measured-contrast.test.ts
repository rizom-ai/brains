import { describe, expect, it } from "bun:test";
import {
  contrastRatio,
  parseCssColor,
  requiredContrast,
  worstContrast,
} from "./measured-contrast";

describe("measured contrast", () => {
  it("reads computed colors, alpha included", () => {
    expect(parseCssColor("rgb(10, 20, 30)")).toEqual([10, 20, 30, 1]);
    expect(parseCssColor("rgba(255, 255, 255, 0.5)")).toEqual([
      255, 255, 255, 0.5,
    ]);
    expect(parseCssColor("transparent")).toEqual([0, 0, 0, 0]);
    expect(parseCssColor("color(srgb 1 0 0)")).toBeUndefined();
  });

  it("computes WCAG contrast", () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeCloseTo(
      4.48,
      2,
    );
  });

  it("takes the worst pixel behind the text, compositing translucent text over each", () => {
    const pixels = [
      [255, 255, 255],
      [200, 200, 200],
    ] as const;
    // Black text: the grey pixel is the worst background.
    expect(worstContrast([0, 0, 0, 1], pixels)).toBeCloseTo(
      contrastRatio([0, 0, 0], [200, 200, 200]),
      5,
    );
    // Half-transparent black over white reads as mid grey, not black.
    expect(worstContrast([0, 0, 0, 0.5], [[255, 255, 255]])).toBeCloseTo(
      contrastRatio([128, 128, 128], [255, 255, 255]),
      1,
    );
  });

  it("asks AA of body text, and 3:1 of large text and decorative glyphs", () => {
    expect(
      requiredContrast({ fontSize: 14, fontWeight: 400, hidden: false }),
    ).toBe(4.5);
    expect(
      requiredContrast({ fontSize: 24, fontWeight: 400, hidden: false }),
    ).toBe(3);
    expect(
      requiredContrast({ fontSize: 19, fontWeight: 700, hidden: false }),
    ).toBe(3);
    expect(
      requiredContrast({ fontSize: 12, fontWeight: 400, hidden: true }),
    ).toBe(3);
  });
});
