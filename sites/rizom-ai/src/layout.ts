import {
  createSiteLayout,
  threeSiteFooter,
  type SiteLayout,
} from "./site-layout";
import { brainOrganism } from "./story/brain-organism";

/**
 * rizom.ai's chrome: one of the three sites, the platform's, in its brass,
 * its homepage told beside the Brain's drawing.
 */
export const AiLayout: SiteLayout = createSiteLayout({
  site: "ai",
  room: "brain",
  barLinks: [
    { label: "Docs", href: "/docs" },
    { label: "Ask", href: "/ask" },
    { label: "GitHub ↗", href: "https://github.com/rizom-ai/brains" },
  ],
  cta: { label: "Get started", href: "/#quickstart" },
  footerColumns: threeSiteFooter("ai"),
  footerNote:
    "Open source, held by the Rizom Foundation. Runtime AGPL-3.0, SDK and contracts Apache-2.0.",
  // The Ask room brings its own drawing and has no figure.
  figures: {
    "/": { className: "brain-org", organism: brainOrganism },
    "/ask": null,
  },
});
