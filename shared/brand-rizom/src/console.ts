import { withThemeBase } from "@brains/theme-base";
import accents from "./accents.css" with { type: "text" };
import { RIZOM_BRAND_CSS, RIZOM_BRAND_FONTS_CSS } from "./index";

/** Studio and Dashboard share a self-contained identity, not a site's CSS. */
export const RIZOM_CONSOLE_CSS: string = withThemeBase(
  `${RIZOM_BRAND_FONTS_CSS}\n${RIZOM_BRAND_CSS.replaceAll(':root[data-brand="rizom"]', ":root")}\n${accents}`,
);
