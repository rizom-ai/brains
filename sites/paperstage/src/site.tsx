import type { JSX } from "react";
import { defineSection, sectionGroup, z } from "@rizom/site";
import { createElement, Fragment } from "react";
import { askCSS, askDataSource, askSection } from "./ask";
import { aboutCSS, introContent, introSection } from "./about";
import favicon from "./favicon.svg" with { type: "text" };
import type {
  NavigationItem,
  RouteDefinitionInput,
  SiteDefinition,
  SiteLayoutCopy,
  SiteLayoutProps,
} from "@rizom/site";

/** The paperstage the home page plays: the brain's own, edited in its content. */
export const SHOWCASE_ID = "how-to-use-paperstage";

const routes: RouteDefinitionInput[] = [
  {
    id: "home",
    path: "/",
    title: "Paperstage",
    description: "Presentations in layers, written as markdown.",
    layout: "default",
    navigation: { show: false },
    // The detail template is full screen, so the page is the paperstage alone.
    sections: [
      {
        id: "showcase",
        template: "paperstage:paperstage-detail",
        dataQuery: { entityType: "paperstage", query: { id: SHOWCASE_ID } },
      },
    ],
  },
  {
    // About paperstage: the box with the brain's Ask copy, then the published
    // FAQs, which the faq plugin renders (see ./ask). Not at /ask, which the
    // brain's chat holds.
    id: "about",
    path: "/about",
    title: "About — Paperstage",
    description:
      "What paperstage is: ask how it works, and read what others asked.",
    layout: "default",
    navigation: { show: true, slot: "primary", label: "About", priority: 30 },
    sections: [
      { id: "intro", template: "paperstage:intro", content: introContent },
      { id: "ask", template: "paperstage:ask" },
      { id: "asked", template: "faq:faq-section", dataQuery: {} },
    ],
  },
];

/** The footer's own words, kept in the brain (`paperstage:words`). */
const wordsSchema = z.object({
  /** The credit that links to rizom.ai. */
  credit: z.string(),
});
type Words = z.infer<typeof wordsSchema>;
const WORDS: Words = { credit: "Made with a Rizom brain" };

const wordsOf = (copy: unknown): Words => {
  const kept = wordsSchema.safeParse(copy);
  return kept.success ? kept.data : WORDS;
};

/** The layout's starting words, written to the brain once. */
const layoutCopy: SiteLayoutCopy = {
  template: "paperstage:words",
  content: WORDS,
};

/* The brain's newsletter plugin offers its signup in this slot once it has a
   provider, so an empty slot means no newsletter. */
const SIGNUP_SLOT = "footer-top";

/** A menu entry is current on its own page and its subpages. */
function isCurrent(item: NavigationItem, path: string): boolean {
  return path === item.href || path.startsWith(`${item.href}/`);
}

/** The site's primary navigation, in order, the current page marked. */
function MenuLinks({
  siteInfo,
  path,
}: Pick<SiteLayoutProps, "siteInfo" | "path">): JSX.Element {
  return (
    <>
      {[...siteInfo.navigation.primary]
        .sort((a, b) => a.priority - b.priority)
        .map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={isCurrent(item, path) ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
    </>
  );
}

const PaperstageLayout = ({
  sections,
  path,
  siteInfo,
  slots,
  copy,
}: SiteLayoutProps): JSX.Element => (
  <div className="paperstage-site" lang="en">
    <header className="paperstage-bar">
      <a className="paperstage-mark" href="/">
        {siteInfo.title}
      </a>
      <nav className="paperstage-nav" aria-label="Primary">
        <MenuLinks siteInfo={siteInfo} path={path} />
      </nav>
      <a className="paperstage-try" href="/write">
        Write one
      </a>
    </header>
    <main className="paperstage-main">{sections}</main>
    <footer className="paperstage-foot">
      {(slots?.getSlot(SIGNUP_SLOT) ?? []).map((entry) => (
        <div className="paperstage-signup" key={entry.pluginId}>
          {entry.render()}
        </div>
      ))}
      {/* On a phone the bar keeps only the name and Write one: the menu is here. */}
      <nav className="paperstage-foot-nav" aria-label="Site">
        <MenuLinks siteInfo={siteInfo} path={path} />
      </nav>
      <p className="paperstage-credit">
        <span>{siteInfo.copyright}</span>
        <a href="https://rizom.ai">{wordsOf(copy).credit}</a>
      </p>
    </footer>
  </div>
);

/** The frame around the pages that are not a paperstage, from the theme's tokens. */
const layoutCSS = `
.paperstage-site { min-height: 100vh; display: flex; flex-direction: column; background: var(--color-bg); color: var(--color-text); }
.paperstage-bar { display: flex; align-items: center; gap: 1rem 2rem; width: 100%; max-width: 72rem; margin: 0 auto; padding: 1rem clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
.paperstage-mark { font-family: var(--font-heading); font-size: 1.5rem; line-height: 1; color: var(--color-heading); text-decoration: none; margin-right: auto; }
.paperstage-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.5rem; font-family: var(--font-mono); font-size: var(--text-label-md); }
.paperstage-nav a, .paperstage-foot-nav a { color: var(--color-text-muted); text-decoration: none; padding: 3px 0; }
.paperstage-nav a:hover, .paperstage-foot-nav a:hover { color: var(--color-text); }
.paperstage-nav a[aria-current="page"] { color: var(--color-text); border-bottom: 1.5px solid var(--color-accent); }
.paperstage-try { flex: none; font-family: var(--font-mono); font-size: var(--text-label-md); font-weight: 600; text-decoration: none; padding: 0.55rem 1rem; background: var(--color-accent); color: var(--color-bg); border: 1.5px solid var(--color-accent); }
.paperstage-try:hover { background: transparent; color: var(--color-accent); }
.paperstage-foot-nav { display: none; flex-wrap: wrap; gap: 0.75rem 1.5rem; margin-bottom: 1.25rem; }
@media (max-width: 40rem) { .paperstage-bar .paperstage-nav { display: none; } .paperstage-foot-nav { display: flex; } .paperstage-mark { font-size: 1.3rem; } }
.paperstage-main { flex: 1; width: 100%; max-width: 72rem; margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
.paperstage-signup { margin-bottom: 1.5rem; }
.paperstage-signup button { border-radius: 0; }
.paperstage-credit { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 1.5rem; margin: 0; }
.paperstage-credit a { color: var(--color-text-muted); text-decoration: underline; text-underline-offset: 3px; }
.paperstage-credit a:hover { color: var(--color-text); }
.paperstage-foot { font-family: var(--font-mono); font-size: var(--text-label-sm); color: var(--color-text-light); padding: 1.5rem clamp(1rem, 4vw, 3rem) 2rem; margin-top: 3rem; border-top: 1px solid var(--color-rule-strong); }
/* The editor brings its own bar; on a phone, where it flows in the page, the site's would sit above it. */
body:has(.ps-editor) .paperstage-bar { display: none; }
`;

export const paperstageSite: SiteDefinition = {
  layouts: { default: PaperstageLayout },
  routes,
  entityDisplay: {
    // Every paperstage opens full screen at /paperstages/<slug>.
    paperstage: {
      label: "Paperstage",
      pluralName: "paperstages",
      layout: "default",
      paginate: false,
      navigation: { show: true, slot: "primary", priority: 20 },
    },
    // What a brain keeps beside its paperstages has its pages and no place in
    // the menu.
    note: { label: "Note", navigation: { show: false } },
    link: { label: "Link", navigation: { show: false } },
    topic: { label: "Topic", navigation: { show: false } },
    agent: { label: "Agent", navigation: { show: false } },
    skill: { label: "Skill", navigation: { show: false } },
    summary: { label: "Summary", navigation: { show: false } },
    // Issues go out by email; the signup is in the footer.
    newsletter: { label: "Newsletter", navigation: { show: false } },
  },
  sections: sectionGroup("paperstage", {
    intro: introSection,
    ask: askSection,
    // Drawn by the layout, not on a page.
    words: defineSection(wordsSchema, () => createElement(Fragment), {
      title: "Footer",
      description: "The footer's own words: the credit that links to rizom.ai.",
    }),
  }),
  layoutCopy,
  dataSources: [askDataSource],
  themeOverride: layoutCSS + aboutCSS + askCSS,
  // Two cut sheets in the riso inks, the navy where they overprint: the
  // layers a paperstage is made of.
  staticAssets: { "/favicon.svg": favicon },
};

export default paperstageSite;
