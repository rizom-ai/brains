import {
  createSiteLayout,
  isPublication,
  ownColumns,
  type SiteLayout,
} from "./site-layout";
import { chromeLayoutCopy, type ChromeWords } from "./chrome-words";
import { foundationOrganism } from "./foundation/organism";

/**
 * The Foundation's pages on rizom.ai: its home, its two reading pages, its
 * activities, its labs and its writing.
 */
const FOUNDATION_PAGES = new Set([
  "/",
  "/common-sense",
  "/support",
  "/activities",
  "/labs/digital-autonomy",
  "/writing",
]);
const isFoundationPage = (path: string): boolean =>
  FOUNDATION_PAGES.has(path) || isPublication(path);

/**
 * rizom.ai's chrome words, its brain's from its first start: one bar for the
 * whole site, the Foundation first and the code one link away; every page
 * asks for founding support; the newsletter is its own monthly letter,
 * offered at the foot of every page and as the homepage's closing chapter.
 */
const AI_WORDS: ChromeWords = {
  bar: [
    { label: "Foundation", href: "/" },
    { label: "Hubs", href: "/hubs" },
    { label: "Ask", href: "/ask" },
    { label: "Method", href: "/method" },
    { label: "Activities", href: "/activities" },
    { label: "GitHub", href: "https://github.com/rizom-ai/brains" },
  ],
  cta: [
    {
      room: "brain",
      label: "Become a founding supporter",
      short: "Pledge",
      href: "/support",
    },
    {
      room: "foundation",
      label: "Become a founding supporter",
      short: "Pledge",
      href: "/support",
    },
  ],
  columns: ownColumns("ai"),
  note: "Published by the Rizom Foundation, which holds the code: open source, runtime AGPL-3.0, SDK and contracts Apache-2.0.",
  signup: { label: "Newsletter", line: "The Rizom newsletter, once a month." },
};

/** rizom.ai's chrome words as the layout copy its brain starts from. */
export const aiLayoutCopy: ReturnType<typeof chromeLayoutCopy> =
  chromeLayoutCopy(AI_WORDS);

/**
 * rizom.ai's chrome: the Rizom Foundation's own site, the platform it holds
 * among its pages. It has no strip naming rizom.work and links nowhere on
 * the company's site. Every page carries the same bar and shared identity;
 * room selection still chooses the appropriate call to action. The homepage
 * and the Foundation retain their scroll-led stories and original drawings.
 */
export const AiLayout: SiteLayout = createSiteLayout({
  site: "ai",
  strip: false,
  barSuffix: false,
  signupChapter: ["/"],
  room: (path) => (isFoundationPage(path) ? "foundation" : "brain"),
  words: AI_WORDS,
  barRooms: { "/": "foundation" },
  // The Ask room brings its own drawing and has no figure.
  figures: {
    "/": { className: "commons-org", organism: foundationOrganism },
    "/ask": null,
  },
});
