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

  // The red is a stage light too: small words in it read at 2.9:1 on paper.
  // They take a deeper red of the same hue; fills, buttons, borders and
  // large type keep the red. The instrument climate's lifted red already
  // reads on ink, so its words take that red.
  describe("the accent as small text", () => {
    const channels = (color: string): number[] =>
      [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255);
    const luminance = (color: string): number => {
      const [r = 0, g = 0, b = 0] = channels(color).map((c) =>
        c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string): number => {
      const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
        (x, y) => x - y,
      );
      return (high + 0.05) / (low + 0.05);
    };
    const hue = (color: string): number => {
      const [r = 0, g = 0, b = 0] = channels(color);
      const max = Math.max(r, g, b);
      const span = max - Math.min(r, g, b);
      const sector =
        max === r
          ? (g - b) / span
          : max === g
            ? (b - r) / span + 2
            : (r - g) / span + 4;
      return (sector * 60 + 360) % 360;
    };
    const hex = (name: string): string => {
      const value = new RegExp(
        `--palette-${name}:\\s*(#[0-9a-f]{6})`,
        "i",
      ).exec(themeCSS)?.[1];
      if (!value) throw new Error(`no ${name}`);
      return value;
    };
    const block = (selector: string): string => {
      const start = themeCSS.indexOf(selector);
      return themeCSS.slice(start, themeCSS.indexOf("}", start));
    };
    // The paper and the white card; Studio's paper climate shares them.
    const papers = ["#f4efe6", "#ffffff"];
    // The instrument climate's ink grounds.
    const inks = ["#232323", "#2d2c2a", "#282726", "#161616", "#1a1a1a"];

    test("reads at 4.5:1 on paper and card, where the red itself does not", () => {
      for (const paper of papers) {
        expect(contrast(hex("red-text"), paper)).toBeGreaterThan(4.6);
        expect(contrast(hex("red"), paper)).toBeLessThan(4.5);
      }
    });

    test("stays the red: the same hue, only deeper", () => {
      expect(Math.abs(hue(hex("red-text")) - hue(hex("red")))).toBeLessThan(1);
      expect(luminance(hex("red-text"))).toBeLessThan(luminance(hex("red")));
    });

    test("sets small accent words in it, and leaves the red itself as it is", () => {
      const site = block(":root,");
      expect(site).toContain("--color-accent-text: var(--palette-red-text);");
      expect(site).toContain("--color-accent: var(--palette-red);");
      expect(site).toContain("--color-brand: var(--palette-red);");
    });

    // The base darkens a hovered fill, which would drop the ink to 3.1:1 on
    // the deep red; the red lifts instead.
    test("lifts a hovered red fill, where the ink keeps reading", () => {
      expect(block(":root,")).toContain(
        "--color-brand-hover: var(--palette-red-light);",
      );
      expect(contrast(hex("ink"), hex("red-light"))).toBeGreaterThan(4.6);
      expect(contrast(hex("ink"), hex("red-dark"))).toBeLessThan(4.5);
    });

    test("sets the instrument climate's small words in its lifted red, which reads on ink", () => {
      expect(block('[data-climate="instrument"]')).toContain(
        "--color-accent-text: var(--color-accent);",
      );
      for (const ink of inks)
        expect(contrast(hex("red-light"), ink)).toBeGreaterThan(4.6);
    });
  });
});
