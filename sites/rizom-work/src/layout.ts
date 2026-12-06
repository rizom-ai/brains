import {
  chromeLayoutCopy,
  createSiteLayout,
  otherSiteColumns,
  ownColumns,
  type ChromeWords,
  type SiteLayout,
} from "@rizom/site-rizom-ai";
import { workOrganism } from "./organism";

/**
 * rizom.work's chrome words, its brain's from its first start: the bar's
 * way into each part of the home, the one call to action, its own footer
 * column and the note on how the company works under license.
 */
const WORK_WORDS: ChromeWords = {
  bar: [
    { label: "For hubs", href: "/#hubs" },
    { label: "For teams", href: "/#teams" },
    { label: "Public bodies", href: "/#public" },
    { label: "Partners", href: "/#partners" },
  ],
  cta: [{ room: "work", label: "Talk to us", short: "", href: "/contact" }],
  columns: ownColumns("work"),
  note: "Rizom B.V. runs hosting and client work under license from the Rizom Foundation and pays 25% of every engagement back to the commons.",
  signup: null,
};

/** rizom.work's chrome words as the layout copy its brain starts from. */
export const workLayoutCopy: ReturnType<typeof chromeLayoutCopy> =
  chromeLayoutCopy(WORK_WORDS);

/**
 * rizom.work's chrome: one of the three sites, in the practice's light, its
 * home told beside Rizom Work's drawing. Its footer leads with rizom.ai's
 * columns, which link the two sites, then its own.
 */
export const WorkLayout: SiteLayout = createSiteLayout({
  site: "work",
  room: "work",
  words: WORK_WORDS,
  footer: (own) => [...otherSiteColumns("work"), ...own],
  figures: {
    "/": { className: "work-org", organism: workOrganism },
  },
});
