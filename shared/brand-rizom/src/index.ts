/// <reference types="./types.d.ts" />

import tokensCSS from "./tokens.css" with { type: "text" };
import fontsCSS from "./fonts.css" with { type: "text" };
import studioCSS from "./studio.css" with { type: "text" };
import mark from "../assets/mark.svg" with { type: "text" };
import markInverse from "../assets/mark-inverse.svg" with { type: "text" };
import markMono from "../assets/mark-mono.svg" with { type: "text" };
import wordmark from "../assets/wordmark.svg" with { type: "text" };
import wordmarkInverse from "../assets/wordmark-inverse.svg" with { type: "text" };
import favicon from "../assets/favicon.svg" with { type: "text" };
import socialCard from "../assets/social-card.svg" with { type: "text" };

import { RIZOM_GLYPHS } from "./glyphs";

export { RIZOM_GLYPHS, type RizomGlyph } from "./glyphs";
export { RIZOM_CLIMATE_BACKGROUNDS } from "./colors";

// Studio may run without a site builder or a public /brand route.
const markURL = (svg: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
export const RIZOM_STUDIO_CSS: string = `
[data-console-host="studio"] { --rizom-studio-mark: ${markURL(mark)}; }
[data-theme="dark"] [data-console-host="studio"] { --rizom-studio-mark: ${markURL(markInverse)}; }
${studioCSS}`;

/** A pictogram as a standalone image: its ink and signal paths in two inks. */
const glyphSVG = (
  [ink, signal]: readonly [string, string],
  inkColor: string,
): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-width="2.25" stroke-linejoin="round"><path d="${ink}" stroke="${inkColor}"/><path d="${signal}" stroke="#ef4627"/></svg>`;

const glyphRoles = (inkColor: string): string =>
  Object.entries(RIZOM_GLYPHS)
    .map(
      ([name, drawing]) =>
        `  --brand-glyph-${name}: ${markURL(glyphSVG(drawing, inkColor))};`,
    )
    .join("\n");

/**
 * The brand's drawings and fields as theme roles, for printed and media
 * pages such as a pamphlet: the signature, the symbol and the pictograms as
 * images (a standalone image does not inherit currentColor, so each theme
 * mode states its own), and acid and vermilion as the highlight and artwork
 * fields with their inks.
 */
export const RIZOM_PRINT_CSS: string = `:root {
  --brand-wordmark: ${markURL(wordmark)};
  --brand-mark: ${markURL(mark)};
${glyphRoles("#20231f")}
  --color-highlight: var(--rizom-highlight);
  --color-on-highlight: var(--rizom-on-highlight);
  --color-artwork: var(--rizom-artwork);
  --color-on-artwork: var(--rizom-on-artwork);
}
:root[data-theme="dark"] {
  --brand-wordmark: ${markURL(wordmarkInverse)};
  --brand-mark: ${markURL(markInverse)};
${glyphRoles("#f5f3eb")}
}`;

/** Inert CSS string. Requires data-brand="rizom" on the document root. */
export const RIZOM_BRAND_CSS: string = tokensCSS;

/** Opt-in Latin WOFF2 faces; no remote requests or automatic injection. */
export const RIZOM_BRAND_FONTS_CSS: string = fontsCSS;

/** SVG source, not URLs. Standalone files are also exposed under /assets/*. */
export const RIZOM_BRAND_ASSETS: Readonly<{
  mark: string;
  markInverse: string;
  markMono: string;
  wordmark: string;
  wordmarkInverse: string;
  favicon: string;
  socialCard: string;
}> = Object.freeze({
  mark,
  markInverse,
  markMono,
  wordmark,
  wordmarkInverse,
  favicon,
  socialCard,
});
