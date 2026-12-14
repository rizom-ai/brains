// Types for CSS imports are defined in types.d.ts
/// <reference types="./types.d.ts" />

import defaultThemeCSS, { paperstageStageCSS } from "@rizom/theme-default";
import {
  RIZOM_BRAND_ASSETS,
  RIZOM_BRAND_CSS,
  RIZOM_BRAND_FONTS_CSS,
} from "@brains/brand-rizom";
import studioCSS from "./studio.css" with { type: "text" };
import ownCSS from "./theme.css" with { type: "text" };

/** The configured theme is the explicit brand opt-in. Activate the kit on
 * :root so public pages and authenticated consoles share it without a
 * script-dependent attribute or a different application palette. */
const brandTokens: string = RIZOM_BRAND_CSS.replaceAll(
  ':root[data-brand="rizom"]',
  ":root",
);

/** Strip the generic base's fonts, its Google Fonts imports or the faces it
 * serves from the brain's own /fonts; this theme owns its font requests.
 * The console fixture harness uses the same expression to omit remote fonts.
 * scripts/build.ts also serializes it into the published module. */
export const FONT_IMPORT_RE: RegExp =
  /^(?:@import url\("https:\/\/fonts\.googleapis\.com[^"]*"\);|@font-face \{[^}]*url\("\/fonts\/[^}]*\})\r?\n?/gm;

/**
 * Independently dressed Paperstage content keeps its existing default stage.
 * Its redesign is separate from the homepage review. Embed the stage rules,
 * but not another set of site-wide font requests.
 */
const defaultStageCSS: string = paperstageStageCSS
  .replace(FONT_IMPORT_RE, "")
  .replaceAll(
    '.paperstage[data-stage="rizom"]',
    ".paperstage:not([data-stage])",
  );

// Studio may run without a site builder or a public /brand route.
const markURL = (svg: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const studioMarks = `
[data-console-host="studio"] { --rizom-studio-mark: ${markURL(RIZOM_BRAND_ASSETS.mark)}; }
[data-theme="dark"] [data-console-host="studio"] { --rizom-studio-mark: ${markURL(RIZOM_BRAND_ASSETS.markInverse)}; }`;

const themeCSSOnly: string = `${RIZOM_BRAND_FONTS_CSS}\n${brandTokens}\n${ownCSS}\n${studioMarks}\n${studioCSS}\n${defaultStageCSS}`;

const themeCSS: string = `${defaultThemeCSS.replace(FONT_IMPORT_RE, "")}\n\n${themeCSSOnly}`;

export default themeCSS;
export { themeCSS, themeCSSOnly };
