import { describe, expect, test } from "bun:test";
import themeCSS, { themeCSSOnly } from "../src/index";

describe("theme-default export", () => {
  test("exports only its own theme CSS", () => {
    expect(themeCSS).toBe(themeCSSOnly);
    expect(themeCSS).toContain("Default theme");
    // The shared base is prepended once by the shell's withThemeBase, never
    // inlined here. Its utilities are the only source of @layer theme-base,
    // so that is the marker — not a package name, which prose may mention.
    expect(themeCSS).not.toContain("@layer theme-base");
  });

  // The amber is small text on paper: tag labels on its own 10% tint, and
  // links on every paper surface, at 4.5:1 or better.
  test("reads the amber as small text on every paper surface", () => {
    const hexOf = (token: string): number[] => {
      const value = new RegExp(`${token}: #([0-9a-f]{6})`).exec(themeCSS)?.[1];
      if (!value) throw new Error(`no ${token}`);
      return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
    };
    const luminance = (rgb: number[]): number => {
      const [r = 0, g = 0, b = 0] = rgb
        .map((c) => c / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: number[], b: number[]): number => {
      const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
        (x, y) => x - y,
      );
      return (high + 0.05) / (low + 0.05);
    };
    const tint = (fg: number[], bg: number[], alpha: number): number[] =>
      fg.map((c, i) => Math.round(c * alpha + (bg[i] ?? 0) * (1 - alpha)));
    const amber = hexOf("--palette-amber");
    for (const paper of ["paper", "paper-soft", "paper-muted", "paper-deep"])
      expect(contrast(amber, hexOf(`--palette-${paper}`))).toBeGreaterThan(4.6);
    // Tags sit on the page's paper, never on the deeper wells.
    for (const paper of ["paper", "paper-soft"]) {
      const surface = hexOf(`--palette-${paper}`);
      expect(contrast(amber, tint(amber, surface, 0.1))).toBeGreaterThan(4.6);
    }
  });
});
