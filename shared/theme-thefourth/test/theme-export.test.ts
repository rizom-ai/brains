import { describe, expect, test } from "bun:test";
import themeCSS, { themeCSSOnly } from "../src/index";

describe("theme-thefourth export", () => {
  test("exports only its own theme CSS", () => {
    expect(themeCSS).toBe(themeCSSOnly);
    expect(themeCSS).toContain("The Fourth theme");
    expect(themeCSS).not.toContain("@layer theme-base");
  });

  test("sets the paper theatre typefaces", () => {
    expect(themeCSS).toContain("Inter Tight");
    expect(themeCSS).toContain("Playfair Display");
  });

  test("names the palette: ink, paper, red, mint and mustard", () => {
    expect(themeCSS).toMatch(/--palette-ink:\s*#232323/i);
    expect(themeCSS).toMatch(/--palette-paper:\s*#f4efe6/i);
    expect(themeCSS).toMatch(/--palette-red:\s*#ef5959/i);
    expect(themeCSS).toMatch(/--palette-mint:\s*#61f2ad/i);
    expect(themeCSS).toMatch(/--palette-mustard:\s*#d6c91d/i);
    expect(themeCSS).toMatch(/--color-brand:\s*var\(--palette-red\)/);
  });

  // The design has one look; a visitor whose browser asks for dark mode
  // still gets paper and ink.
  test("keeps paper and ink in dark mode", () => {
    expect(themeCSS).toMatch(/\[data-theme="dark"\][^{]*\{/);
    const dark = themeCSS.slice(themeCSS.indexOf('[data-theme="dark"]'));
    expect(dark).toMatch(/--color-bg:\s*var\(--palette-paper\)/);
  });

  // Studio's climate toggle needs two looks. Only the console's instrument
  // climate turns the stage dark; the public site never carries the climate.
  test("gives Studio's instrument climate an ink ground", () => {
    const start = themeCSS.indexOf('[data-climate="instrument"]');
    expect(start).toBeGreaterThan(themeCSS.indexOf('[data-theme="dark"]'));
    const instrument = themeCSS.slice(start, themeCSS.indexOf("}", start));
    expect(instrument).toMatch(/color-scheme:\s*dark/);
    expect(instrument).toMatch(/--color-bg:\s*var\(--palette-ink\)/);
    expect(instrument).toMatch(/--color-text:\s*var\(--palette-paper\)/);
  });

  // The mint is a stage light, not an ink: on white it reads at 1.4:1. In
  // Studio's paper climate, where it marks small labels, a deeper mint of
  // the same hue stands in; the site keeps its mint.
  test("gives Studio's paper climate a mint that reads as small text", () => {
    const start = themeCSS.indexOf('[data-climate="paper"]');
    expect(start).toBeGreaterThan(themeCSS.indexOf('[data-theme="dark"]'));
    const paper = themeCSS.slice(start, themeCSS.indexOf("}", start));
    const mint = /--color-secondary:\s*(#[0-9a-f]{6})/i.exec(paper)?.[1];
    if (!mint) throw new Error("no paper-climate secondary");
    const luminance = (color: string): number => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5]
        .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const surface of ["#ffffff", "#f4efe6"])
      expect(
        (luminance(surface) + 0.05) / (luminance(mint) + 0.05),
      ).toBeGreaterThan(4.6);
    expect(themeCSS).toMatch(/--color-secondary:\s*var\(--palette-mint\)/);
  });

  // A name drawn in the secondary on the site (a constellation, a topic
  // territory) cannot be a stage light either: the site sets it in the same
  // deeper mint, while marks keep the mint.
  test("sets the secondary as text in a mint that reads on paper", () => {
    const text = /--color-secondary-text:\s*(#[0-9a-f]{6})/i.exec(
      themeCSS,
    )?.[1];
    if (!text) throw new Error("no secondary text color");
    const luminance = (color: string): number => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5]
        .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const surface of ["#ffffff", "#f4efe6"])
      expect(
        (luminance(surface) + 0.05) / (luminance(text) + 0.05),
      ).toBeGreaterThan(4.6);
  });
});
