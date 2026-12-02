import {
  createSiteLayout,
  rizomFooter,
  type SiteBarLink,
  type SiteLayout,
} from "./site-layout";
import { brainOrganism } from "./story/brain-organism";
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
const isFoundationPage = (path: string): boolean => FOUNDATION_PAGES.has(path);

/**
 * One bar for the whole site: the platform the Foundation holds and the
 * Foundation's own pages. The code is linked from the footer and the docs.
 */
const BAR: SiteBarLink[] = [
  { label: "Docs", href: "/docs" },
  { label: "Ask", href: "/ask" },
  { label: "Writing", href: "/writing" },
  { label: "Events", href: "/events" },
  { label: "Foundation", href: "/foundation", room: "foundation" },
];

/**
 * rizom.ai's chrome: the Rizom Foundation's own site, the platform it holds
 * among its pages. It has no strip naming rizom.work and links nowhere on
 * the company's site. Every page carries the same bar; the platform's pages
 * wear brass and offer to get started, the Foundation's own wear moss and
 * ask for founding support. The homepage is told beside the Brain's drawing,
 * the Foundation's home beside its own.
 */
export const AiLayout: SiteLayout = createSiteLayout({
  site: "ai",
  strip: false,
  room: (path) => (isFoundationPage(path) ? "foundation" : "brain"),
  barLinks: BAR,
  cta: (path) =>
    isFoundationPage(path)
      ? {
          label: "Become a founding supporter",
          short: "Pledge",
          href: "/support",
        }
      : { label: "Get started", href: "/#quickstart" },
  footerColumns: rizomFooter("ai"),
  // The newsletter carries the essays, so it is offered where one ends, and
  // quietly in the footer everywhere else.
  signup: {
    after: (path) => /^\/essays\/[^/]+\/?$/.test(path),
    heading: "The next essay, by email",
    line: "New essays from Rizom, sent when they're published.",
    label: "Essays by email",
  },
  footerNote:
    "Published by the Rizom Foundation, which holds the code: open source, runtime AGPL-3.0, SDK and contracts Apache-2.0.",
  // The Ask room brings its own drawing and has no figure.
  figures: {
    "/": { className: "brain-org", organism: brainOrganism },
    "/foundation": { className: "commons-org", organism: foundationOrganism },
    "/ask": null,
  },
});
