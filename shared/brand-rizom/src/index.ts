/// <reference types="./types.d.ts" />

import tokensCSS from "./tokens.css" with { type: "text" };
import fontsCSS from "./fonts.css" with { type: "text" };
import mark from "../assets/mark.svg" with { type: "text" };
import markInverse from "../assets/mark-inverse.svg" with { type: "text" };
import markMono from "../assets/mark-mono.svg" with { type: "text" };
import wordmark from "../assets/wordmark.svg" with { type: "text" };
import wordmarkInverse from "../assets/wordmark-inverse.svg" with { type: "text" };
import favicon from "../assets/favicon.svg" with { type: "text" };
import socialCard from "../assets/social-card.svg" with { type: "text" };

export { RIZOM_GLYPHS, type RizomGlyph } from "./glyphs";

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
