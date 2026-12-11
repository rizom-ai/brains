import type { SiteSlotContribution } from "@brains/site-composition";
import { createElement, Fragment, type ReactElement } from "react";
import { PAPER_CSS, barContents, barSlotName, type BarPage } from "./paper";

/**
 * The one bar as the site's layout draws it, from the slot for the page it
 * marks, with the paper it is drawn on: one bar for the site and the pages
 * the plugin serves.
 */
function siteBar(current: BarPage | undefined): ReactElement {
  return createElement(
    Fragment,
    null,
    createElement("style", { dangerouslySetInnerHTML: { __html: PAPER_CSS } }),
    createElement("header", {
      className: "ps-bar",
      dangerouslySetInnerHTML: { __html: barContents({ current }) },
    }),
  );
}

/** The bar's slots: one for a page it marks as none, one per page it marks. */
export function barSlots(pluginId: string): SiteSlotContribution[] {
  return [undefined, "gallery" as const, "mine" as const].map((current) => ({
    pluginId,
    slotName: barSlotName(current),
    render: (): ReactElement => siteBar(current),
  }));
}
