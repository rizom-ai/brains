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

/** Where the bar leads: the gallery, My paperstages, and the editor. */
const GALLERY = "/paperstages";
const MINE = "/paperstage/mine";
const WRITE = "/write";

const current = (path: string, href: string): "page" | undefined =>
  path === href || path.startsWith(`${href}/`) ? "page" : undefined;

/**
 * The site's one bar, as the paperstage pages around the editor draw it
 * (`siteBar` in @brains/paperstage-intake): the mark home, the gallery, My
 * paperstages (Mine on a phone) and Write one.
 */
function SiteBar({
  title,
  path,
}: {
  title: string;
  path: string;
}): JSX.Element {
  return (
    <header className="ps-editor__bar">
      <a className="ps-editor__home" href="/">
        {title}
      </a>
      <nav className="ps-editor__nav" aria-label="Paperstage">
        <a href={GALLERY} aria-current={current(path, GALLERY)}>
          Gallery
        </a>
        <a href={MINE} aria-current={current(path, MINE)}>
          <span className="ps-editor__long">My paperstages</span>
          <span className="ps-editor__short">Mine</span>
        </a>
        <a
          className="ps-editor__try"
          href={WRITE}
          aria-current={current(path, WRITE)}
        >
          Write one
        </a>
      </nav>
    </header>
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
    <SiteBar title={siteInfo.title} path={path} />
    <main className="paperstage-main">{sections}</main>
    <footer className="paperstage-foot">
      {(slots?.getSlot(SIGNUP_SLOT) ?? []).map((entry) => (
        <div className="paperstage-signup" key={entry.pluginId}>
          {entry.render()}
        </div>
      ))}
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
/* The site's one bar, the same rules as the paperstage pages' (PAPER_CSS in @brains/paperstage-intake). */
.ps-editor__bar { display: flex; align-items: center; gap: 0.7rem; min-width: 0; height: 3.25rem; box-sizing: border-box;
  padding: 0 0.4rem 0 1.1rem; border-bottom: 1px solid var(--color-border, rgb(127 127 127 / 0.25)); }
.ps-editor__home { flex: none; margin: 0; padding: 0; font-family: var(--font-heading, Georgia, serif); font-size: 1.2rem;
  font-weight: 800; color: inherit; text-decoration: none; letter-spacing: -0.01em; }
.ps-editor__nav { display: flex; align-items: center; gap: 0.15rem; margin-left: auto; font: 500 0.95rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-editor__nav a { display: inline-grid; place-items: center; height: 2.5rem; padding: 0 0.6rem; border-radius: 0.6rem;
  color: var(--color-text-muted, #443c54); text-decoration: none; white-space: nowrap; }
.ps-editor__nav a:hover { color: inherit; background: var(--color-bg-subtle, #faf4e6); }
.ps-editor__nav a[aria-current="page"] { color: inherit; box-shadow: inset 0 -2px var(--color-accent, #b8410c); border-radius: 0; }
.ps-editor__nav .ps-editor__try { margin-left: 0.4rem; padding: 0 1rem; border-radius: 0.6rem; background: var(--color-accent, #b8410c);
  color: var(--color-on-accent, var(--color-bg, #fff)); font-weight: 700; box-shadow: none; }
.ps-editor__nav .ps-editor__try:hover { background: var(--color-accent, #b8410c); color: var(--color-on-accent, var(--color-bg, #fff)); }
.ps-editor__long { display: none; }
@media (min-width: 701px) {
  .ps-editor__bar { gap: 0.6rem; height: 3.75rem; padding: 0 0.9rem 0 1.6rem; }
  .ps-editor__home { font-size: 1.35rem; }
  .ps-editor__long { display: inline; }
  .ps-editor__short { display: none; }
}
.paperstage-foot-nav { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; margin-bottom: 1.25rem; }
.paperstage-foot-nav a { color: var(--color-text-muted); text-decoration: none; padding: 3px 0; }
.paperstage-foot-nav a:hover { color: var(--color-text); }
.paperstage-main { flex: 1; width: 100%; max-width: 72rem; margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
.paperstage-signup { margin-bottom: 1.5rem; }
.paperstage-signup button { border-radius: 0; }
.paperstage-credit { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 1.5rem; margin: 0; }
.paperstage-credit a { color: var(--color-text-muted); text-decoration: underline; text-underline-offset: 3px; }
.paperstage-credit a:hover { color: var(--color-text); }
.paperstage-foot { font-family: var(--font-mono); font-size: var(--text-label-sm); color: var(--color-text-light); padding: 1.5rem clamp(1rem, 4vw, 3rem) 2rem; margin-top: 3rem; border-top: 1px solid var(--color-rule-strong); }
/* The editor brings its own bar; on a phone, where it flows in the page, the site's would sit above it. */
body:has(.ps-editor) .paperstage-site > .ps-editor__bar { display: none; }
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
