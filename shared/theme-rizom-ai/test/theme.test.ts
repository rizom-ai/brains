import { describe, expect, it } from "bun:test";
import defaultThemeCSS from "@rizom/theme-default";
import {
  RIZOM_BRAND_ASSETS,
  RIZOM_BRAND_CSS,
  RIZOM_GLYPHS,
} from "@brains/brand-rizom";
import themeCSS, { themeCSSOnly, FONT_IMPORT_RE } from "../src";
import ownCSS from "../src/theme.css" with { type: "text" };

describe("Rizom / Independent by nature", () => {
  it("keeps the existing theme boundary and generic component defaults", () => {
    expect(
      themeCSS.startsWith(defaultThemeCSS.replace(FONT_IMPORT_RE, "")),
    ).toBe(true);
    expect(themeCSS).toContain(themeCSSOnly);
  });

  it("activates the shared kit for an explicitly configured theme, without client scripting", () => {
    expect(themeCSSOnly).toContain(
      RIZOM_BRAND_CSS.replaceAll(':root[data-brand="rizom"]', ":root"),
    );
    expect(themeCSSOnly).not.toContain(':root[data-brand="rizom"]');
    expect(themeCSSOnly).toContain(':root[data-theme="dark"]');
    expect(themeCSSOnly).not.toContain("--console-");
  });

  it("carries both Studio marks without relying on a public site or replacing generic chrome", () => {
    for (const mark of [
      RIZOM_BRAND_ASSETS.mark,
      RIZOM_BRAND_ASSETS.markInverse,
    ]) {
      expect(themeCSSOnly).toContain(encodeURIComponent(mark));
    }
    expect(themeCSSOnly).toContain("--studio-mark: var(--rizom-studio-mark)");
    expect(themeCSSOnly).toContain(
      "--studio-on-selected: var(--rizom-on-highlight)",
    );
    expect(themeCSSOnly).toContain(
      "[data-studio-home] [data-home-composer]:focus-within",
    );
    expect(themeCSSOnly).toContain(
      '[data-studio-editor] [data-body-mode="markdown"]',
    );
  });

  // Print and media pages (a pamphlet) sign with the brand and mark what
  // deserves a second look with its pigments, through the theme's roles.
  it("states the brand's drawings and fields as roles for printed pages", () => {
    expect(themeCSSOnly).toContain(
      `--brand-wordmark: url("data:image/svg+xml,${encodeURIComponent(RIZOM_BRAND_ASSETS.wordmark)}")`,
    );
    expect(themeCSSOnly).toContain(
      `--brand-mark: url("data:image/svg+xml,${encodeURIComponent(RIZOM_BRAND_ASSETS.mark)}")`,
    );
    for (const name of Object.keys(RIZOM_GLYPHS)) {
      expect(themeCSSOnly).toContain(`--brand-glyph-${name}: url(`);
    }
    expect(themeCSSOnly).toContain("--color-highlight: var(--rizom-highlight)");
    expect(themeCSSOnly).toContain(
      "--color-on-highlight: var(--rizom-on-highlight)",
    );
    expect(themeCSSOnly).toContain("--color-artwork: var(--rizom-artwork)");
    expect(themeCSSOnly).toContain(
      "--color-on-artwork: var(--rizom-on-artwork)",
    );
  });

  it("embeds the five brand faces once and opts out of remote console fonts", () => {
    expect(themeCSS).not.toMatch(/@import|url\(["']?https?:/);
    expect(themeCSS.match(/data:font\/woff2;base64,/g)).toHaveLength(5);
    expect(themeCSS).toContain("--font-source: embedded;");
  });

  it("uses a single brand across rooms, with flat grounds and no CTA glow", () => {
    expect(themeCSSOnly).not.toContain('[data-room="work"]');
    expect(themeCSSOnly).not.toContain('[data-room="foundation"]');
    expect(themeCSSOnly).toContain("--bg-noise: none;");
    expect(themeCSSOnly).toContain("--color-glow-cta: transparent;");
    expect(themeCSSOnly).toContain("--rizom-btn-primary-hover-shadow: none;");
  });

  it("skins the existing drawing without overriding its animation or geometry", () => {
    expect(ownCSS).toMatch(
      /:root \.o-flow \{\s*stroke: var\(--rizom-highlight\);\s*\}/,
    );
    expect(ownCSS).toMatch(
      /:root \.o-lantern \{\s*fill: var\(--rizom-highlight\);\s*\}/,
    );
    expect(ownCSS).not.toMatch(
      /(?:^|\n)[^{]*\.o-[\w-]+[^{]*\{[^}]*\b(?:animation|transition|transform|cx|cy|r|d)\s*:/,
    );
    expect(ownCSS).toContain("font-weight: var(--rizom-display-weight)");
    expect(ownCSS).toContain("font-family: var(--font-body)");
  });

  it("keeps buttons and prose on their readable semantic roles", () => {
    expect(themeCSS).toContain(
      "--rizom-btn-primary-color: var(--color-on-accent)",
    );
    expect(themeCSSOnly).toContain("color: var(--color-on-accent)");
    expect(themeCSSOnly).toContain("color: var(--color-accent-text)");
    expect(themeCSSOnly).toContain(".prose th");
  });

  it("uses fixed SVG masters in both appearances and offers mobile navigation", () => {
    expect(themeCSSOnly).toContain(".wordmark__image--positive");
    expect(themeCSSOnly).toContain(".wordmark__image--inverse");
    expect(themeCSSOnly).toContain("color-scheme: light");
    expect(themeCSSOnly).toContain("@media (max-width: 767px)");
    expect(themeCSSOnly).toContain("justify-content: space-between");
  });
});
