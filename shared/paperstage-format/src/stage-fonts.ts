import { STAGE_FONTS as LIBRARY_STAGE_FONTS } from "paperstage";
import { WEBFONTS_PATH, fontFaceCSS, fontPreloadHrefs } from "@brains/webfonts";

/**
 * The typefaces a stage is set in. The library names them as a Google Fonts
 * address; a brain serves the same families itself (@brains/webfonts), so a
 * visitor's browser asks no font host. Read from the library's addresses, so
 * a stage it sets in a family the brain does not serve fails a test here.
 */
export const STAGE_FONT_FAMILIES: Readonly<Record<string, readonly string[]>> =
  Object.fromEntries(
    Object.entries(LIBRARY_STAGE_FONTS).map(([stage, address]) => [
      stage,
      new URL(address).searchParams
        .getAll("family")
        .map((family) => family.split(":")[0] ?? family),
    ]),
  );

/** Each stage's stylesheet on the site, by stage. */
export const STAGE_FONTS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.keys(STAGE_FONT_FAMILIES).map((stage) => [
    stage,
    `${WEBFONTS_PATH}/stage-${stage}.css`,
  ]),
);

/** The stylesheets themselves, by the path the site serves each at. */
export const STAGE_FONT_SHEETS: Readonly<Record<string, string>> =
  Object.fromEntries(
    Object.entries(STAGE_FONT_FAMILIES).map(([stage, families]) => [
      `${WEBFONTS_PATH}/stage-${stage}.css`,
      `${fontFaceCSS(families)}\n`,
    ]),
  );

/** The files a stage's first screen sets, to preload. */
export function stageFontPreloads(stage: string): string[] {
  return fontPreloadHrefs(STAGE_FONT_FAMILIES[stage] ?? []);
}
