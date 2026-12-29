import type { SiteSlotContribution } from "@brains/site-composition";
import { createElement, Fragment, type ReactElement } from "react";
import {
  PAPER_CSS,
  barContents,
  barSlotName,
  type BarOptions,
  type BarPage,
} from "./paper";

/**
 * The bar on the Pricing page: no primary of its own, as the page's one
 * primary is its "Tell me when it opens".
 */
export const PRICING_BAR_SLOT = "paperstage-bar:pricing";

/**
 * The one bar as the site's layout draws it, from the slot for the page it
 * marks, with the paper it is drawn on: one bar for the site and the pages
 * the plugin serves.
 */
function siteBar(options: BarOptions): ReactElement {
  return createElement(
    Fragment,
    null,
    createElement("style", { dangerouslySetInnerHTML: { __html: PAPER_CSS } }),
    createElement("header", {
      className: "ps-bar",
      dangerouslySetInnerHTML: { __html: barContents(options) },
    }),
  );
}

/** The bar's slots: one for a page it marks as none, one per page it marks, and Pricing's. */
export function barSlots(pluginId: string): SiteSlotContribution[] {
  return [
    ...[undefined, "gallery" as const, "mine" as const].map(
      (current: BarPage | undefined) => ({
        pluginId,
        slotName: barSlotName(current),
        render: (): ReactElement => siteBar({ current }),
      }),
    ),
    {
      pluginId,
      slotName: PRICING_BAR_SLOT,
      render: (): ReactElement => siteBar({ primary: false }),
    },
  ];
}
