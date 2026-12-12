import type { JSX } from "react";
import { defineSection, sectionGroup, z } from "@rizom/site";
import { createElement, Fragment } from "react";
import { askCSS, askDataSource, askSection } from "./ask";
import { aboutCSS, introContent, introSection } from "./about";
import {
  openSourceContent,
  openSourceSection,
  plansContent,
  plansSection,
  pricingCSS,
  waitlistContent,
  waitlistSection,
} from "./pricing";
import favicon from "./favicon.svg" with { type: "text" };
import type {
  NavigationItem,
  RouteDefinitionInput,
  SiteDefinition,
  SiteLayoutCopy,
  SiteLayoutProps,
  SiteSlotEntry,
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
  {
    // Free and Paid, why there is a paid plan, and the waitlist for it.
    id: "pricing",
    path: "/pricing",
    title: "Pricing — Paperstage",
    description:
      "Paperstage is free to make and give a talk. The paid plan adds private paperstages, agent access, your brand and more drawings.",
    layout: "default",
    navigation: { show: true, slot: "primary", label: "Pricing", priority: 40 },
    sections: [
      { id: "plans", template: "paperstage:plans", content: plansContent },
      {
        id: "open-source",
        template: "paperstage:open-source",
        content: openSourceContent,
      },
      {
        id: "waitlist",
        template: "paperstage:waitlist",
        content: waitlistContent,
      },
    ],
  },
];

/** The footer's own words, kept in the brain (`paperstage:words`). */
const wordsSchema = z.object({
  /** The credit that links to rizom.ai. */
  credit: z.string(),
  /** What the newsletter signup is called, above its field. */
  signup: z.string().default("Paperstage news"),
});
type Words = z.infer<typeof wordsSchema>;
const WORDS: Words = {
  credit: "Made with a Rizom brain",
  signup: "Paperstage news",
};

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

/** The signup the brain offers for this page's footer: none on Pricing, whose waitlist is its one email field. */
function signupEntries(
  path: string,
  slots: SiteLayoutProps["slots"],
): SiteSlotEntry[] {
  if (path === PRICING) return [];
  return slots?.getSlot(SIGNUP_SLOT) ?? [];
}

/** A menu entry is current on its own page and its subpages. */
function isCurrent(item: NavigationItem, path: string): boolean {
  return path === item.href || path.startsWith(`${item.href}/`);
}

/** The gallery is called Gallery wherever it is named; its menu entry takes its name from the entity type. */
const LABELS: Readonly<Record<string, string>> = { "/paperstages": "Gallery" };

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
            {LABELS[item.href] ?? item.label}
          </a>
        ))}
    </>
  );
}

const GALLERY = "/paperstages";
const PRICING = "/pricing";

/**
 * The slot the one bar comes from on a page, the page it marks named in it:
 * the bar is the paperstage plugin's, drawn the same on its own pages and in
 * the editor. None where a talk plays full screen (home, a talk in the
 * gallery) or in the editor, which wears the bar itself.
 */
export function barSlot(path: string): string | undefined {
  if (path === "/" || path.startsWith(`${GALLERY}/`)) return undefined;
  if (path === "/write" || path.startsWith("/write/")) return undefined;
  if (path === GALLERY) return "paperstage-bar:gallery";
  if (path === "/paperstage/mine") return "paperstage-bar:mine";
  // Pricing's one primary is its own: the bar there has none.
  if (path === PRICING) return "paperstage-bar:pricing";
  return "paperstage-bar";
}

/** The one bar, as the brain's paperstage plugin offers it for this page. */
function SiteBar({
  path,
  slots,
}: Pick<SiteLayoutProps, "path" | "slots">): JSX.Element | null {
  const name = barSlot(path);
  const [bar] = name ? (slots?.getSlot(name) ?? []) : [];
  return bar ? bar.render() : null;
}

const PaperstageLayout = ({
  sections,
  path,
  siteInfo,
  slots,
  copy,
}: SiteLayoutProps): JSX.Element => (
  <div className="paperstage-site" lang="en">
    <SiteBar path={path} slots={slots} />
    <main className="paperstage-main">{sections}</main>
    <footer className="paperstage-foot">
      {signupEntries(path, slots).map((entry) => (
        <div className="paperstage-signup" key={entry.pluginId}>
          <p className="ps-label paperstage-signup__label">
            {wordsOf(copy).signup}
          </p>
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

/**
 * The newsletter plugin's form on the paper: the site's sans label in
 * sentence case over the one field and a secondary button, so a page keeps
 * its one primary. The rules are the paper's `.ps-field` and
 * `.ps-btn--secondary`, on the plugin's own elements, from the tokens the
 * paper sets (the theme's where a page has no bar).
 */
const SIGNUP_CSS = `
.paperstage-signup .paperstage-signup__label { margin: 0 0 0.55rem; font-size: 0.9rem; letter-spacing: normal; text-transform: none; color: var(--color-text-muted); }
.paperstage-signup .newsletter-signup-form > span { display: none; }
.paperstage-signup .newsletter-signup { max-width: 26rem; }
.paperstage-signup .newsletter-signup-form > div { gap: 0.5rem; }
.paperstage-signup input[type="email"] { min-height: 2.9rem; padding: 0.7rem 0.9rem; border: 1px solid var(--ps-line-strong, var(--color-border-light)); border-radius: var(--ps-r-control, 10px); background: var(--ps-field, var(--color-bg-subtle)); color: var(--color-text); font: 500 1rem/1.35 var(--ps-sans, var(--font-sans)); }
.paperstage-signup input[type="email"]::placeholder { color: var(--ps-faint, var(--color-text-light)); opacity: 1; }
.paperstage-signup input[type="email"]:focus { outline: none; border-color: var(--ps-accent, var(--color-accent)); box-shadow: 0 0 0 3px var(--ps-accent-soft, transparent); }
.paperstage-signup button[type="submit"] { align-self: stretch; height: auto; min-height: 2.9rem; padding: 0 1rem; border: 1px solid var(--ps-line-strong, var(--color-border-light)); border-radius: var(--ps-r-control, 10px); background: var(--ps-field, var(--color-bg-subtle)); color: var(--color-text); font: 600 0.95rem/1 var(--ps-sans, var(--font-sans)); letter-spacing: normal; text-transform: none; }
.paperstage-signup button[type="submit"]:hover { border-color: var(--ps-soft, var(--color-text-muted)); background: var(--ps-field, var(--color-bg-subtle)); color: var(--color-text); }
`;

/** The frame around the pages that are not a paperstage, from the theme's tokens. */
export const layoutCSS: string = `
.paperstage-site { min-height: 100vh; display: flex; flex-direction: column; background: var(--color-bg); color: var(--color-text); }
.paperstage-foot-nav { display: flex; flex-wrap: wrap; gap: 0.75rem 1.5rem; margin-bottom: 1.25rem; }
.paperstage-foot-nav a { color: var(--color-text-muted); text-decoration: none; padding: 3px 0; }
.paperstage-foot-nav a:hover { color: var(--color-text); }
.paperstage-main { flex: 1; width: 100%; max-width: 72rem; margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
.paperstage-signup { margin-bottom: 1.5rem; }
${SIGNUP_CSS}.paperstage-credit { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 1.5rem; margin: 0; }
.paperstage-credit a { color: var(--color-text-muted); text-decoration: underline; text-underline-offset: 3px; }
.paperstage-credit a:hover { color: var(--color-text); }
.paperstage-foot { font-family: var(--font-sans); font-size: 0.875rem; color: var(--color-text-light); padding: 1.5rem clamp(1rem, 4vw, 3rem) 2rem; margin-top: 3rem; border-top: 1px solid var(--color-rule-strong); }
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
    plans: plansSection,
    "open-source": openSourceSection,
    waitlist: waitlistSection,
    // Drawn by the layout, not on a page.
    words: defineSection(wordsSchema, () => createElement(Fragment), {
      title: "Footer",
      description: "The footer's own words: the credit that links to rizom.ai.",
    }),
  }),
  layoutCopy,
  dataSources: [askDataSource],
  themeOverride: layoutCSS + aboutCSS + askCSS + pricingCSS,
  // Two cut sheets in the riso inks, the navy where they overprint: the
  // layers a paperstage is made of.
  staticAssets: { "/favicon.svg": favicon },
};

export default paperstageSite;
