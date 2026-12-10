// Types for CSS imports are defined in types.d.ts
/// <reference types="./types.d.ts" />

import defaultThemeCSS, { paperstageStageCSS } from "@rizom/theme-default";
import ownCSS from "./theme.css" with { type: "text" };

/**
 * Consolidated rizom.ai theme — the rev-5 design system from the site
 * consolidation mockups (docs/rizom-site-mockups.html): deep indigo
 * ground, brass accent with ruby/moss room variants, warm off-white
 * light mode as a first-class peer, Fraunces display over IBM Plex
 * Sans/Mono.
 *
 * Rooms switch accents via `[data-room="work"]` / `[data-room="foundation"]`
 * attributes that the site layout sets per route.
 */
/**
 * The base theme's Google-font imports (Barlow, JetBrains Mono, a partial
 * Fraunces slice) are its own register — dead requests here. Stripped at
 * composition; theme.css imports the full rev-5 set itself. scripts/build.ts
 * serializes this same regex into the dist module.
 */
export const FONT_IMPORT_RE: RegExp =
  /^@import url\("https:\/\/fonts\.googleapis\.com[^"]*"\);\r?\n?/gm;

/**
 * rizom.ai plays a paperstage that names no stage on the rizom stage: the
 * base theme's rules for `stage: rizom`, answering to no stage as well.
 * Its fonts are theme.css's own imports already.
 */
const defaultStageCSS: string = paperstageStageCSS
  .replace(FONT_IMPORT_RE, "")
  .replaceAll(
    '.paperstage[data-stage="rizom"]',
    ".paperstage:not([data-stage])",
  );

const themeCSSOnly: string = `${ownCSS}\n${defaultStageCSS}`;

const themeCSS: string = `${defaultThemeCSS.replace(FONT_IMPORT_RE, "")}\n\n${themeCSSOnly}`;

export default themeCSS;
export { themeCSS, themeCSSOnly };
