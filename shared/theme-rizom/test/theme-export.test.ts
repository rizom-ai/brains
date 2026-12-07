import { describe, expect, test } from "bun:test";
import defaultThemeCSS from "@rizom/theme-default";
import themeCSS, { themeCSSOnly } from "../src/index";

describe("theme-rizom export", () => {
  test("layers rizom overrides on top of theme-default", () => {
    expect(themeCSS.startsWith(defaultThemeCSS)).toBe(true);
    expect(themeCSS).toContain(themeCSSOnly);
    expect(themeCSS).not.toBe(themeCSSOnly);
  });

  test("leaves the .reveal container reveal.js decks render in unstyled", () => {
    // A theme rule on .reveal (such as a hidden-until-scrolled fade) hides
    // every deck: reveal.js names its own container .reveal.
    expect(themeCSSOnly).not.toMatch(/(^|[\s,}])\.reveal\b/);
  });

  // Words on the accent, and the accent as words, at 4.5:1 or better.
  describe("contrast", () => {
    const dark = themeCSSOnly.slice(themeCSSOnly.indexOf(":root {"));
    const light = themeCSSOnly.slice(
      themeCSSOnly.indexOf('[data-theme="light"] {'),
    );
    const block = (css: string): string => css.slice(0, css.indexOf("\n  }"));
    const hexOf = (css: string, token: string): string => {
      const value = new RegExp(`${token}: (#[0-9a-f]{6})`).exec(css)?.[1];
      if (!value) throw new Error(`no ${token}`);
      return value;
    };
    const luminance = (color: string): number => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5]
        .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string): number => {
      const [low = 0, high = 0] = [luminance(a), luminance(b)].sort(
        (x, y) => x - y,
      );
      return (high + 0.05) / (low + 0.05);
    };

    test("sets the deep ground's ink on the dark mode's amber", () => {
      expect(block(dark)).toContain(
        "--color-on-accent: var(--palette-bg-deep);",
      );
      expect(
        contrast(
          hexOf(dark, "--palette-bg-deep"),
          hexOf(dark, "--palette-amber"),
        ),
      ).toBeGreaterThan(4.6);
    });

    test("keeps white words on a light accent that also reads as text", () => {
      const accent = hexOf(block(light), "--color-accent");
      expect(block(light)).toContain(
        "--color-on-accent: var(--palette-white);",
      );
      for (const surface of ["#ffffff", "#f2eee8", "#eae5dd", "#f0ece5"])
        expect(contrast(accent, surface)).toBeGreaterThan(4.6);
    });
  });
});
