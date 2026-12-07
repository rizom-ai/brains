import type { JSX } from "react";
import type {
  NavigationItem,
  RouteDefinitionInput,
  SiteDefinition,
  SiteLayoutProps,
} from "@rizom/site";

/** The storyfold the home page plays: the brain's own, edited in its content. */
export const SHOWCASE_ID = "how-to-use-storyfold";

const routes: RouteDefinitionInput[] = [
  {
    id: "home",
    path: "/",
    title: "Storyfold",
    description: "Presentations in layers, written as markdown.",
    layout: "default",
    navigation: { show: false },
    // The detail template is full screen, so the page is the storyfold alone.
    sections: [
      {
        id: "showcase",
        template: "storyfold:storyfold-detail",
        dataQuery: { entityType: "storyfold", query: { id: SHOWCASE_ID } },
      },
    ],
  },
];

/** A menu entry is current on its own page and its subpages. */
function isCurrent(item: NavigationItem, path: string): boolean {
  return path === item.href || path.startsWith(`${item.href}/`);
}

const StoryfoldLayout = ({
  sections,
  path,
  siteInfo,
}: SiteLayoutProps): JSX.Element => (
  <div className="storyfold-site" lang="en">
    <header className="storyfold-bar">
      <a className="storyfold-mark" href="/">
        {siteInfo.title}
      </a>
      <nav className="storyfold-nav" aria-label="Primary">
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
        <a className="storyfold-try" href="/storyfold/new">
          Write one
        </a>
      </nav>
    </header>
    <main className="storyfold-main">{sections}</main>
    <footer className="storyfold-foot">{siteInfo.copyright}</footer>
  </div>
);

/** The frame around the pages that are not a storyfold, from the theme's tokens. */
const layoutCSS = `
.storyfold-site { min-height: 100vh; display: flex; flex-direction: column; background: var(--color-bg); color: var(--color-text); }
.storyfold-bar { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; width: 100%; max-width: 72rem; margin: 0 auto; padding: 1.5rem clamp(1rem, 4vw, 3rem) 0; box-sizing: border-box; }
.storyfold-mark { font-family: var(--font-heading); font-size: 1.6rem; color: var(--color-heading); text-decoration: none; }
.storyfold-nav { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem 1.5rem; font-family: var(--font-mono); font-size: var(--text-label-md); }
.storyfold-nav a { color: var(--color-text-muted); text-decoration: none; padding-bottom: 3px; }
.storyfold-nav a[aria-current="page"] { color: var(--color-text); border-bottom: 1.5px solid var(--color-accent); }
.storyfold-nav .storyfold-try { color: var(--color-accent); }
.storyfold-main { flex: 1; width: 100%; max-width: 72rem; margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
.storyfold-foot { font-family: var(--font-mono); font-size: var(--text-label-sm); color: var(--color-text-light); padding: 1.5rem clamp(1rem, 4vw, 3rem) 2rem; margin-top: 3rem; border-top: 1px solid var(--color-rule-strong); }
`;

export const storyfoldSite: SiteDefinition = {
  layouts: { default: StoryfoldLayout },
  routes,
  entityDisplay: {
    // Every storyfold opens full screen at /storyfolds/<slug>.
    storyfold: {
      label: "Storyfold",
      pluralName: "storyfolds",
      layout: "default",
      paginate: false,
      navigation: { show: true, slot: "primary", priority: 20 },
    },
    // What a brain keeps beside its storyfolds has its pages and no place in
    // the menu.
    note: { label: "Note", navigation: { show: false } },
    link: { label: "Link", navigation: { show: false } },
    topic: { label: "Topic", navigation: { show: false } },
    agent: { label: "Agent", navigation: { show: false } },
    skill: { label: "Skill", navigation: { show: false } },
    summary: { label: "Summary", navigation: { show: false } },
  },
  themeOverride: layoutCSS,
};

export default storyfoldSite;
