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

const FOUNDATION_LINK: SiteBarLink = {
  label: "Foundation",
  href: "/foundation",
  room: "foundation",
};

/** The platform's way around: its docs, the Ask room, the Foundation, the code. */
const PLATFORM_BAR: SiteBarLink[] = [
  { label: "Docs", href: "/docs" },
  { label: "Ask", href: "/ask" },
  FOUNDATION_LINK,
  { label: "GitHub ↗", href: "https://github.com/rizom-ai/brains" },
];

/** The Foundation's way around: its home, Common Sense, its writing, its events. */
const FOUNDATION_BAR: SiteBarLink[] = [
  FOUNDATION_LINK,
  { label: "Common Sense", href: "/common-sense" },
  { label: "Writing", href: "/writing" },
  { label: "Events", href: "/events" },
];

/**
 * rizom.ai's chrome: one of the two sites, published by the Rizom
 * Foundation. The platform's pages wear brass, carry the platform's links
 * and offer to get started; the Foundation's wear moss, carry its own links
 * and ask for founding support. The homepage is told beside the Brain's
 * drawing, the Foundation's home beside its own.
 */
export const AiLayout: SiteLayout = createSiteLayout({
  site: "ai",
  room: (path) => (isFoundationPage(path) ? "foundation" : "brain"),
  barLinks: (path) => (isFoundationPage(path) ? FOUNDATION_BAR : PLATFORM_BAR),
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
