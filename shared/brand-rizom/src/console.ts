import { withThemeBase } from "@brains/theme-base";
import { RIZOM_BRAND_CSS, RIZOM_BRAND_FONTS_CSS } from "./index";

/** Studio's self-contained identity, also used by dashboards without a site theme. */
export const RIZOM_CONSOLE_CSS: string = withThemeBase(
  `${RIZOM_BRAND_FONTS_CSS}\n${RIZOM_BRAND_CSS.replaceAll(':root[data-brand="rizom"]', ":root")}`,
);
