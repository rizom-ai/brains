import type { JSX, ReactNode } from "react";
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
import { notFoundCSS, notFoundContent, notFoundSection } from "./missing";
import { privacyCSS, privacyContent, privacySection } from "./privacy";
import favicon from "./favicon.svg" with { type: "text" };
import type {
  RouteDefinitionInput,
  SiteDefinition,
  SiteLayoutCopy,
  SiteLayoutProps,
  SiteSlotEntry,
} from "@rizom/site";

const routes: RouteDefinitionInput[] = [
  {
    id: "home",
    path: "/",
    title: "Paperstage",
    description: "Presentations in layers, written as markdown.",
    layout: "default",
    navigation: { show: false },
    // Full screen, so the page is the paperstage alone: the one the brain's
    // content marks `home: true`. Under its ⋯, the ways into the rest of the
    // site and to the library.
    sections: [
      {
        id: "showcase",
        template: "paperstage:paperstage-home",
        dataQuery: {
          query: {
            links: [
              { label: "All paperstages", href: "/paperstages" },
              { label: "About", href: "/about" },
              { label: "Pricing", href: "/pricing" },
              {
                label: "GitHub",
                href: "https://github.com/yeehaa123/paperstage",
              },
            ],
          },
        },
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
      { id: "intro", template: "paperstage-site:intro", content: introContent },
      { id: "ask", template: "paperstage-site:ask" },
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
      { id: "plans", template: "paperstage-site:plans", content: plansContent },
      {
        id: "open-source",
        template: "paperstage-site:open-source",
        content: openSourceContent,
      },
      {
        id: "waitlist",
        template: "paperstage-site:waitlist",
        content: waitlistContent,
      },
    ],
  },
  {
    // Who runs Paperstage, what it keeps and who else handles it; linked in
    // the footer and in the small print under every email form.
    id: "privacy",
    path: "/privacy",
    title: "Privacy — Paperstage",
    description:
      "What Paperstage keeps about you, why, who else handles it, and your rights.",
    layout: "default",
    navigation: { show: false },
    sections: [
      {
        id: "privacy",
        template: "paperstage-site:privacy",
        content: privacyContent,
      },
    ],
  },
  {
    // A path the site has no page for: the site builder writes this page as
    // 404.html, which the brain's web server answers unknown paths with.
    id: "not-found",
    path: "/404",
    title: "Nothing here — Paperstage",
    description: "This address names no page.",
    layout: "default",
    navigation: { show: false },
    sections: [
      {
        id: "missing",
        template: "paperstage-site:not-found",
        content: notFoundContent,
      },
    ],
  },
];

/**
 * The footer's own words, kept in the brain (`paperstage-site:words`). Each has
 * its starting words as a default, so a brain that wrote fewer gets the rest.
 */
const wordsSchema = z.object({
  /** What Paperstage is, under the mark. */
  tagline: z.string().default("Presentations in layers, written as markdown."),
  /** The heading over the site's own pages. */
  pages: z.string().default("Paperstage"),
  /** The heading over the open-source links. */
  openSource: z.string().default("Open source"),
  /** The link to the paperstage library. */
  library: z.string().default("The library on GitHub"),
  /** The link to the paperstage library on npm. */
  npm: z.string().default("The library on npm"),
  /** The link to Rizom. */
  rizom: z.string().default("Rizom"),
  /** What the newsletter is called: the label of the signup's field. */
  signup: z.string().default("Paperstage news"),
  /** What the newsletter is and how often it comes. */
  signupLine: z
    .string()
    .default("Now and then, when something new is on stage."),
  /** The small print under the signup: its link to the privacy page. */
  signupPrivacy: z.string().default("How we handle your email"),
  /** The privacy page, among the site's pages. */
  privacy: z.string().default("Privacy"),
  /** The copyright, on the closing line. */
  copyright: z.string().default("© 2026 Paperstage"),
  /** The credit that links to rizom.ai, on the closing line. */
  credit: z.string().default("Made with a Rizom brain"),
});
type Words = z.infer<typeof wordsSchema>;
const WORDS: Words = wordsSchema.parse({});

const wordsOf = (copy: unknown): Words => {
  const kept = wordsSchema.safeParse(copy);
  return kept.success ? kept.data : WORDS;
};

/** The layout's starting words, written to the brain once. */
const layoutCopy: SiteLayoutCopy = {
  template: "paperstage-site:words",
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

const GALLERY = "/paperstages";
const PRICING = "/pricing";
const ABOUT = "/about";
const PRIVACY = "/privacy";
const LIBRARY = "https://github.com/yeehaa123/paperstage";
const NPM = "https://www.npmjs.com/package/paperstage";
const RIZOM = "https://rizom.ai";

/* The newsletter plugin's email field, which the footer's label names. */
const SIGNUP_FIELD = "newsletter-email";

/** The site's own pages, the same on every brain: not the brain's whole menu. */
const PAGES = (words: Words): readonly { href: string; label: string }[] => [
  { href: GALLERY, label: "Gallery" },
  { href: PRICING, label: "Pricing" },
  { href: PRIVACY, label: words.privacy },
  { href: ABOUT, label: "About" },
];

/** A page's link is current on the page and its subpages. */
function current(href: string, path: string): "page" | undefined {
  return path === href || path.startsWith(`${href}/`) ? "page" : undefined;
}

/** A labelled group of links in the footer. */
function LinkGroup({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <nav className="paperstage-foot__links" aria-labelledby={id}>
      <p className="paperstage-foot__h" id={id}>
        {heading}
      </p>
      {children}
    </nav>
  );
}

/**
 * The one footer under every site page: the mark and what Paperstage is, the
 * site's pages, open source, and the news signup the brain offers; then the
 * copyright and the credit.
 */
function Footer({
  path,
  slots,
  copy,
}: Pick<SiteLayoutProps, "path" | "slots" | "copy">): JSX.Element {
  const words = wordsOf(copy);
  const signup = signupEntries(path, slots);
  return (
    <footer className="paperstage-foot">
      <div className="paperstage-foot__grid">
        <div className="paperstage-foot__about">
          <a className="paperstage-foot__mark" href="/">
            Paperstage
          </a>
          <p className="paperstage-foot__line">{words.tagline}</p>
        </div>
        <LinkGroup id="foot-pages" heading={words.pages}>
          {PAGES(words).map((page) => (
            <a
              key={page.href}
              href={page.href}
              aria-current={current(page.href, path)}
            >
              {page.label}
            </a>
          ))}
        </LinkGroup>
        <LinkGroup id="foot-open-source" heading={words.openSource}>
          <a href={LIBRARY}>{words.library}</a>
          <a href={NPM}>{words.npm}</a>
          <a href={RIZOM}>{words.rizom}</a>
        </LinkGroup>
        {signup.length > 0 && (
          <div className="paperstage-foot__news paperstage-signup">
            <label className="paperstage-foot__h" htmlFor={SIGNUP_FIELD}>
              {words.signup}
            </label>
            <p className="paperstage-foot__line paperstage-foot__news-line">
              {words.signupLine}
            </p>
            {signup.map((entry) => (
              <Fragment key={entry.pluginId}>{entry.render()}</Fragment>
            ))}
            <p className="paperstage-foot__fine">
              <a href={PRIVACY}>{words.signupPrivacy}</a>
            </p>
          </div>
        )}
      </div>
      <div className="paperstage-foot__base">
        <span>{words.copyright}</span>
        <a href={RIZOM}>{words.credit}</a>
      </div>
    </footer>
  );
}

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
  slots,
  copy,
}: SiteLayoutProps): JSX.Element => (
  <div className="paperstage-site" lang="en">
    <SiteBar path={path} slots={slots} />
    <main className="paperstage-main">{sections}</main>
    <Footer path={path} slots={slots} copy={copy} />
  </div>
);

/* The paper's tokens, with the theme's where a page has no bar to bring them. */
const LINE = "var(--ps-line, var(--color-border))";
const LINE_STRONG =
  "var(--ps-line-strong, color-mix(in srgb, var(--color-text) 24%, transparent))";
const FIELD = "var(--ps-field, var(--color-bg-subtle))";
const SANS = "var(--ps-sans, var(--font-sans))";

/**
 * The newsletter plugin's form on the paper: the footer's label over the one
 * field and a secondary button, so a page keeps its one primary. The rules
 * are the paper's `.ps-field` and `.ps-btn--secondary`, on the plugin's own
 * elements; the plugin's mono title gives way to the footer's label.
 */
const SIGNUP_CSS = `
.paperstage-signup .newsletter-signup-form > span { display: none; }
.paperstage-signup .newsletter-signup { max-width: none; }
.paperstage-signup .newsletter-signup-form > div { gap: 0.5rem; }
.paperstage-signup input[type="email"] { min-height: 2.9rem; padding: 0.7rem 0.9rem; border: 1px solid ${LINE_STRONG}; border-radius: var(--ps-r-control, 10px); background: ${FIELD}; color: var(--color-text); font: 500 1rem/1.35 ${SANS}; }
.paperstage-signup input[type="email"]::placeholder { color: var(--ps-faint, var(--color-text-light)); opacity: 1; }
.paperstage-signup input[type="email"]:focus { outline: none; border-color: var(--ps-accent, var(--color-accent)); box-shadow: 0 0 0 3px var(--ps-accent-soft, transparent); }
.paperstage-signup button[type="submit"] { align-self: stretch; height: auto; min-height: 2.9rem; padding: 0 1rem; border: 1px solid ${LINE_STRONG}; border-radius: var(--ps-r-control, 10px); background: ${FIELD}; color: var(--color-text); font: 600 0.95rem/1 ${SANS}; letter-spacing: normal; text-transform: none; }
.paperstage-signup button[type="submit"]:hover { border-color: var(--ps-soft, var(--color-text-muted)); background: ${FIELD}; color: var(--color-text); }
`;

/**
 * The footer: a hairline, then the sheet. On a phone the mark and its line,
 * the two link groups side by side, then the news; from a desktop's width
 * four columns. Labels in the eyebrow style; the closing line small and faint.
 */
const FOOTER_CSS = `
.paperstage-foot { margin-top: 3rem; padding: 1.75rem clamp(1rem, 4vw, 3rem) 1.1rem; border-top: 1px solid ${LINE}; background: var(--ps-sheet, var(--color-bg-subtle)); color: var(--color-text); font: 400 0.92rem/1.45 ${SANS}; }
.paperstage-foot__grid, .paperstage-foot__base { max-width: 66rem; margin-inline: auto; }
.paperstage-foot__grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 1rem; }
.paperstage-foot__about, .paperstage-foot__news { grid-column: 1 / -1; }
.paperstage-foot__mark { font: 700 1.15rem/1 var(--ps-serif, var(--font-heading)); color: var(--color-text); text-decoration: none; }
.paperstage-foot__line { margin: 0.5rem 0 0.8rem; color: var(--ps-soft, var(--color-text-muted)); }
.paperstage-foot__news-line { display: none; }
.paperstage-foot__fine { margin: 0.6rem 0 0; font-size: 0.82rem; color: var(--ps-faint, var(--color-text-light)); }
.paperstage-foot__fine a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.paperstage-foot__h { display: block; margin: 1.2rem 0 0.7rem; font: 600 0.72rem/1 ${SANS}; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ps-soft, var(--color-text-muted)); }
.paperstage-foot__links a { display: block; padding: 0.2rem 0; color: var(--color-text); text-decoration: none; }
.paperstage-foot__links a:hover, .paperstage-foot__links a[aria-current="page"] { text-decoration: underline; text-underline-offset: 3px; text-decoration-color: ${LINE_STRONG}; }
.paperstage-foot__base { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem 1.5rem; margin-top: 1.75rem; padding-top: 0.9rem; border-top: 1px solid ${LINE}; color: var(--ps-faint, var(--color-text-light)); font-size: 0.82rem; }
.paperstage-foot__base a { color: inherit; text-decoration: none; }
.paperstage-foot__base a:hover { color: var(--color-text); text-decoration: underline; text-underline-offset: 3px; }
@media (min-width: 900px) {
  .paperstage-foot { padding-top: 2.5rem; padding-bottom: 1.4rem; }
  .paperstage-foot__grid { grid-template-columns: 1.3fr 0.8fr 1fr 1.6fr; gap: 2rem; }
  .paperstage-foot__about, .paperstage-foot__news { grid-column: auto; }
  .paperstage-foot__h { margin-top: 0.2rem; }
  .paperstage-foot__news-line { display: block; }
}
@media (pointer: coarse) {
  .paperstage-foot__links a, .paperstage-foot__base a, .paperstage-foot__mark { display: flex; align-items: center; min-height: 2.75rem; padding-block: 0; }
}
`;

/** The frame around the pages that are not a paperstage, from the theme's tokens. */
export const layoutCSS: string = `
.paperstage-site { min-height: 100vh; display: flex; flex-direction: column; background: var(--color-bg); color: var(--color-text); }
.paperstage-main { flex: 1; width: 100%; max-width: 72rem; margin: 0 auto; padding: 0 clamp(1rem, 4vw, 3rem); box-sizing: border-box; }
${FOOTER_CSS}${SIGNUP_CSS}
/* On a phone, evidence gets a row of its own rather than squeezing the
   playing controls and the page's action into overlapping tap targets. */
@media (max-width: 700px) {
  .paperstage.is-live .ps-controls:has(.ps-extra button) { flex-wrap: wrap; }
  .paperstage.is-live .ps-controls:has(.ps-extra button) .ps-extra { order: 3; flex: 1 0 100%; justify-content: flex-start; }
  .paperstage.is-live .ps-controls .ps-extra button { max-width: 100%; }
}`;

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
      // Its index is the Gallery: in the menu, the installed app's shortcut
      // and its title, as the rest of the site names it.
      index: {
        title: "Gallery — Paperstage",
        description:
          "Talks made with Paperstage: open one to play it full screen.",
      },
      navigation: {
        show: true,
        label: "Gallery",
        slot: "primary",
        priority: 20,
      },
    },
    // What a brain keeps beside its paperstages is not published here: no
    // pages, nothing in the sitemap or the menu. Issues go out by email; the
    // signup is in the footer.
    note: { label: "Note", pages: false, navigation: { show: false } },
    link: { label: "Link", pages: false, navigation: { show: false } },
    topic: { label: "Topic", pages: false, navigation: { show: false } },
    agent: { label: "Agent", pages: false, navigation: { show: false } },
    skill: { label: "Skill", pages: false, navigation: { show: false } },
    summary: { label: "Summary", pages: false, navigation: { show: false } },
    newsletter: {
      label: "Newsletter",
      pages: false,
      navigation: { show: false },
    },
  },
  sections: sectionGroup("paperstage-site", {
    intro: introSection,
    ask: askSection,
    plans: plansSection,
    "open-source": openSourceSection,
    waitlist: waitlistSection,
    "not-found": notFoundSection,
    privacy: privacySection,
    // Drawn by the layout, not on a page.
    words: defineSection(wordsSchema, () => createElement(Fragment), {
      title: "Footer",
      description:
        "The footer's own words: what Paperstage is, the link groups' headings and links, the news signup's label and line, the copyright and the credit that links to rizom.ai.",
    }),
  }),
  layoutCopy,
  dataSources: [askDataSource],
  themeOverride:
    layoutCSS + aboutCSS + askCSS + pricingCSS + notFoundCSS + privacyCSS,
  // Two cut sheets in the riso inks, the navy where they overprint: the
  // layers a paperstage is made of.
  staticAssets: { "/favicon.svg": favicon },
};

export default paperstageSite;
