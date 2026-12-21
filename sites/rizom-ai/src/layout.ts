import {
  createSiteLayout,
  isPublication,
  ownColumns,
  type SiteLayout,
} from "./site-layout";
import { brainOrganism } from "./story/brain-organism";
import { chromeLayoutCopy, type ChromeWords } from "./chrome-words";
import { foundationOrganism } from "./foundation/organism";

/**
 * The Foundation's pages on rizom.ai: its home, its two reading pages, its
 * writing and its events.
 */
const FOUNDATION_PAGES = new Set([
  "/foundation",
  "/common-sense",
  "/support",
  "/writing",
  "/events",
]);
const isFoundationPage = (path: string): boolean =>
  FOUNDATION_PAGES.has(path) || isPublication(path);

/**
 * rizom.ai's chrome words, its brain's from its first start: one bar for the
 * whole site, the platform the Foundation holds and the Foundation's own
 * pages (the code is linked from the footer and the docs); the platform's
 * pages offer to get started, the Foundation's own ask for founding support;
 * the newsletter is its own monthly letter, offered at the foot of every page.
 */
const AI_WORDS: ChromeWords = {
  bar: [
    { label: "The Brain", href: "/" },
    { label: "Method", href: "/method" },
    { label: "Foundation", href: "/foundation" },
    { label: "Writing", href: "/writing" },
    { label: "Docs", href: "https://docs.rizom.ai" },
  ],
  cta: [
    { room: "brain", label: "Get started", short: "", href: "/#quickstart" },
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
  room: (path) => (isFoundationPage(path) ? "foundation" : "brain"),
  words: AI_WORDS,
  barRooms: { "/foundation": "foundation" },
  // The Ask room brings its own drawing and has no figure.
  figures: {
    "/": { className: "brain-org", organism: brainOrganism },
    "/foundation": { className: "commons-org", organism: foundationOrganism },
    "/ask": null,
  },
});
