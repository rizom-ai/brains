/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import type { SiteLayoutSlots, SiteSlotEntry } from "@rizom/site";
import { RizomFrame, type RizomLayoutProps } from "./rizom";
import { StoryPage, type StoryFigure } from "./story/story-page";
import { chromeWordsFrom, type ChromeWords } from "./chrome-words";

/**
 * A Rizom site's chrome: one bar (the wordmark, the site's links, the theme
 * toggle and one call to action), the page in its room's light, and one
 * footer. A story page renders its sections as chapters beside its drawing,
 * with the reading thread down the left edge (see ./story).
 *
 * One of the two sites (rizom.ai, the Foundation's, and rizom.work) carries
 * its domain in the wordmark. rizom.work also names both above its bar;
 * rizom.ai, the Foundation's own site, does not point to the company.
 */

export type Room = "brain" | "work" | "foundation";
export type RizomSite = "ai" | "work";

export interface SiteBarLink {
  label: string;
  href: string;
  room?: Room;
}

export interface SiteCta {
  label: string;
  /** One word for the bar on a phone, where the full label does not fit. */
  short?: string;
  href: string;
}

export interface SiteFooterColumn {
  heading: string;
  links: { label: string; href: string }[];
}

export interface SiteLayoutOptions {
  /** One of the two sites: its domain in the wordmark, and the strip above the bar unless `strip` is false. */
  site?: RizomSite;
  /** Whether the strip naming both sites sits above the bar (default: true for a site). */
  strip?: boolean;
  /** Whether the bar's wordmark carries the site's domain (default: true for a site). */
  barSuffix?: boolean;
  /** The pages that close with the newsletter as a chapter of their own, not in the footer. */
  signupChapter?: string[];
  /** The light the page wears (data-room): fixed, or by path. */
  room: Room | ((path: string) => Room);
  /** The bar's links: the same on every page, or by path. */
  barLinks: SiteBarLink[] | ((path: string) => SiteBarLink[]);
  /** The bar's call to action: one for every page, or by path. */
  cta: SiteCta | ((path: string) => SiteCta);
  footerColumns: SiteFooterColumn[];
  /** A line beside the copyright. */
  footerNote?: string;
  /** The pages told as a story, and the drawing each scrolls beside; null for a page that brings its own. */
  figures: Record<string, StoryFigure | null>;
  /** The newsletter signup's words in the footer, when the brain offers one; without them, no signup. */
  signup?: SiteSignup;
}

export interface SiteSignup {
  /** What the newsletter is called, above the form. */
  label: string;
  /** What it is and how often it comes. */
  line: string;
}

export const SIGNUP_STYLESHEET_PATH = "/styles/signup.css";

/* The brain's newsletter plugin offers its form in this slot, and only once
   a provider is configured, so an empty slot means no newsletter. */
const SIGNUP_SLOT = "footer-top";

function SignupForms({ entries }: { entries: SiteSlotEntry[] }): JSX.Element {
  return (
    <>
      <link rel="stylesheet" href={SIGNUP_STYLESHEET_PATH} precedence="page" />
      {entries.map((entry) => (
        <div className="signup__form" key={entry.pluginId}>
          {entry.render()}
        </div>
      ))}
    </>
  );
}

function SignupInFooter({
  signup,
  entries,
}: {
  signup: SiteSignup;
  entries: SiteSlotEntry[];
}): JSX.Element {
  return (
    <div className="signup signup--footer">
      <div className="signup__label small-label font-label text-[11px] uppercase tracking-[0.18em] text-theme-light">
        {signup.label}
      </div>
      <p className="signup__line">{signup.line}</p>
      <SignupForms entries={entries} />
    </div>
  );
}

const SITES: { site: RizomSite; room: Room; origin: string }[] = [
  { site: "ai", room: "brain", origin: "https://rizom.ai" },
  { site: "work", room: "work", origin: "https://rizom.work" },
];

const ORIGINS: Record<RizomSite, string> = {
  ai: "https://rizom.ai",
  work: "https://rizom.work",
};

// The footer's columns: the platform and the Foundation, both on rizom.ai,
// and Rizom Work. Each link is a path on its site, or a full address.
const COLUMNS: {
  heading: string;
  site: RizomSite;
  links: { label: string; href: string }[];
}[] = [
  {
    heading: "rizom.ai",
    site: "ai",
    links: [
      { label: "Hubs and networks", href: "/hubs" },
      { label: "Documentation", href: "https://docs.rizom.ai" },
      { label: "Ask the network", href: "/ask" },
      { label: "GitHub ↗", href: "https://github.com/rizom-ai" },
    ],
  },
  {
    heading: "Rizom Foundation",
    site: "ai",
    links: [
      { label: "The Foundation", href: "/" },
      { label: "Common Sense", href: "/common-sense" },
      { label: "Activities", href: "/activities" },
      { label: "Writing", href: "/writing" },
      { label: "Founding supporters", href: "/support" },
      { label: "The board", href: "/#board" },
      { label: "Bluesky ↗", href: "https://bsky.app/profile/rizom.ai" },
    ],
  },
  {
    heading: "rizom.work",
    site: "work",
    links: [
      { label: "For hubs", href: "/#hubs" },
      { label: "For teams", href: "/#teams" },
      { label: "Partners", href: "/#partners" },
      { label: "Talk to us", href: "/contact" },
    ],
  },
];

/** A site's own footer columns, its links on itself: its starting words. */
export function ownColumns(current: RizomSite): SiteFooterColumn[] {
  return COLUMNS.filter((column) => column.site === current).map(
    ({ heading, links }) => ({ heading, links }),
  );
}

/**
 * The other site's columns in a site's footer, each link a full address
 * there. rizom.ai is the Foundation's own site and sends no one to the
 * company, so it shows none; rizom.work shows rizom.ai's. They link the two
 * sites and are no one site's words, so they stay here, not in a brain.
 */
export function otherSiteColumns(current: RizomSite): SiteFooterColumn[] {
  if (current === "ai") return [];
  return COLUMNS.filter((column) => column.site !== current).map(
    ({ heading, site, links }) => ({
      heading,
      links: links.map((link) => ({
        label: link.label,
        href: link.href.startsWith("/")
          ? `${ORIGINS[site]}${link.href === "/" ? "" : link.href}`
          : link.href,
      })),
    }),
  );
}

/** The generated entity indexes and detail routes belong to Writing on rizom.ai. */
export function isPublication(path: string): boolean {
  return /^\/(essays|talks)(?:\/|$)/.test(path);
}

/** The bar link a page belongs under: labs and writing are activities. */
function barSection(path: string): string {
  return isPublication(path) || /^\/(writing|labs)(?:\/|$)/.test(path)
    ? "/activities"
    : path;
}

function isCurrent(path: string, href: string): boolean {
  return path === href || (href !== "/" && path.startsWith(`${href}/`));
}

/** The newsletter as a page's closing chapter: its name, its line, its form. */
function SignupChapter({
  signup,
  entries,
}: {
  signup: SiteSignup;
  entries: SiteSlotEntry[];
}): JSX.Element {
  return (
    <section id="newsletter" className="chapter" data-title={signup.label}>
      <p className="eyebrow">{signup.label}</p>
      <h2>{signup.line}</h2>
      <div className="signup signup--chapter">
        <SignupForms entries={entries} />
      </div>
    </section>
  );
}

function Strip({ site }: { site: RizomSite }): JSX.Element {
  return (
    <nav
      aria-label="Rizom sites"
      className="sites-strip border-b border-theme-light font-body text-[13.5px]"
    >
      <div className="mx-auto flex min-h-[2.1rem] max-w-[80rem] items-center gap-[1.6rem] overflow-x-auto whitespace-nowrap px-4 sm:px-6 md:px-10 xl:px-20">
        {SITES.map((entry) => (
          <a
            key={entry.site}
            href={entry.origin}
            data-room={entry.room}
            className={`no-underline transition-colors hover:text-theme${entry.site === site ? " text-theme" : " text-theme-light"}`}
            {...(entry.site === site
              ? { "aria-current": "true" as const }
              : {})}
          >
            rizom<span className="text-accent">.</span>
            {entry.site}
          </a>
        ))}
      </div>
    </nav>
  );
}

function Wordmark({
  site,
  label = site,
  className,
  home,
}: {
  /** The domain shown after the wordmark. */
  site: RizomSite | undefined;
  /** The domain the link is named by, shown or not. */
  label?: RizomSite | undefined;
  className: string;
  home?: boolean;
}): JSX.Element {
  return (
    <a
      href="/"
      className={`wordmark ${className}`}
      aria-label={label ? `rizom.${label}` : home ? "Rizom home" : "Rizom"}
    >
      <img
        className="wordmark__image wordmark__image--positive"
        src="/brand/wordmark.svg"
        width={170}
        height={48}
        alt=""
      />
      <img
        className="wordmark__image wordmark__image--inverse"
        src="/brand/wordmark-inverse.svg"
        width={170}
        height={48}
        alt=""
      />
      {site && (
        <span className="wordmark__suffix text-theme-light" aria-hidden="true">
          {site}
        </span>
      )}
    </a>
  );
}

function Bar({
  path,
  options,
  barLinks,
  section,
}: {
  path: string;
  options: SiteLayoutOptions;
  barLinks: SiteBarLink[];
  section: string;
}): JSX.Element {
  const cta =
    typeof options.cta === "function" ? options.cta(path) : options.cta;
  const compactMenu = options.site === "ai";
  // Keep a single theme control: boot.js binds it by ID.
  const themeToggle = (
    <button
      id="themeToggle"
      type="button"
      aria-label="Toggle color theme"
      className="cursor-pointer font-label text-label-xs uppercase tracking-[0.12em] text-theme-light transition-colors hover:text-theme"
    >
      ☀ Light
    </button>
  );
  return (
    <header className="bar sticky top-0 z-[100] border-b border-theme-light bg-nav-fade backdrop-blur-[12px]">
      <div className="bar__inner shell mx-auto flex h-[4.6rem] max-w-[80rem] items-center gap-4 px-4 sm:gap-8 sm:px-6 md:px-10 xl:px-20">
        <Wordmark
          site={options.barSuffix === false ? undefined : options.site}
          label={options.site}
          className="text-[clamp(22px,5.5vw,26px)]"
          home
        />
        <nav
          id={compactMenu ? "site-menu" : undefined}
          popover={compactMenu ? "auto" : undefined}
          className="bar__nav hidden items-center gap-6 sm:flex"
          aria-label="Site"
        >
          {barLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`bar__link font-body text-[16px] transition-colors hover:text-theme${isCurrent(section, link.href) ? " text-theme" : " text-theme-light"}`}
              data-room={link.room}
              aria-current={
                isCurrent(section, link.href)
                  ? section === path
                    ? "page"
                    : "location"
                  : undefined
              }
            >
              {link.label}
            </a>
          ))}
          {compactMenu && themeToggle}
        </nav>
        {!compactMenu && (
          <>
            <div className="flex-1" />
            {themeToggle}
          </>
        )}
        <a
          href={cta.href}
          className="button bar__cta self-center whitespace-nowrap rounded-[3px] bg-accent px-3.5 py-2 font-body text-[15px] font-medium text-on-accent transition-[filter,transform] hover:brightness-110 hover:-translate-y-px sm:px-[18px] sm:py-[9px] sm:text-[16px]"
        >
          {cta.short ? (
            <>
              <span className="hidden sm:inline">{cta.label}</span>
              <span className="sm:hidden">{cta.short}</span>
            </>
          ) : (
            cta.label
          )}
        </a>
        {compactMenu && (
          <button
            type="button"
            className="bar__menu"
            popoverTarget="site-menu"
            aria-label="Menu"
          >
            <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M1 5h14M1 11h14"
                stroke="currentColor"
                strokeWidth="1.75"
              />
            </svg>
          </button>
        )}
      </div>
    </header>
  );
}

/* The site-info entity always carries a copyright, but the framework
   fills an empty one with this placeholder. Treat it as "unset" so the
   footer shows a real signature or nothing — never filler. */
const COPYRIGHT_FALLBACK = "Powered by Rizom";

function signature(siteInfo: RizomLayoutProps["siteInfo"]): string | null {
  const value = siteInfo.copyright.trim();
  return value && value !== COPYRIGHT_FALLBACK ? value : null;
}

/* The site footer: the brand, the columns and the legal row, on every page. */
function SiteFooter({
  siteInfo,
  options,
  children,
}: {
  siteInfo: RizomLayoutProps["siteInfo"];
  options: SiteLayoutOptions;
  /** Anything that belongs under the brand: the signup, where it sits here. */
  children?: ReactNode;
}): JSX.Element {
  // The brand and one track per column, at full width.
  const tracks =
    options.footerColumns.length === 2
      ? "lg:grid-cols-[1.3fr_1fr_1fr]"
      : "lg:grid-cols-[1.3fr_1fr_1fr_1fr]";
  return (
    <footer
      className={`site-footer footer-grid relative z-[1] grid gap-10 border-t border-theme px-4 pt-11 pb-[38px] sm:grid-cols-2 sm:px-6 md:px-10 ${tracks} xl:px-20`}
    >
      <div className="footer-brand">
        <Wordmark site={options.site} className="text-[30px]" />
        <p className="mt-2.5 max-w-[26ch] font-body text-[13.5px] text-theme-light">
          {siteInfo.description}
        </p>
        {children}
      </div>
      {options.footerColumns.map((column) => (
        <div className="footer-col" key={column.heading}>
          <div className="small-label mb-3 font-label text-[11px] uppercase tracking-[0.18em] text-theme-light">
            {column.heading}
          </div>
          {column.links.map((link) => (
            <a
              key={link.href + link.label}
              href={link.href}
              className="block py-1.5 font-body text-[15.5px] text-theme-light no-underline transition-colors hover:text-theme"
            >
              {link.label}
            </a>
          ))}
        </div>
      ))}
      <div className="footer-base col-span-full mt-2 flex flex-wrap items-center gap-x-[22px] gap-y-2 border-t border-theme-light pt-4 font-label text-[11.5px] text-theme-light">
        {signature(siteInfo) && <span>{signature(siteInfo)}</span>}
        {options.footerNote && <span>{options.footerNote}</span>}
      </div>
    </footer>
  );
}

function SiteChrome({
  path,
  siteInfo,
  options,
  slots,
  children,
}: {
  path: string;
  siteInfo: RizomLayoutProps["siteInfo"];
  options: SiteLayoutOptions;
  slots: SiteLayoutSlots | undefined;
  children: ReactNode;
}): JSX.Element {
  const room =
    typeof options.room === "function" ? options.room(path) : options.room;
  const figure = options.figures[path];
  const publication = options.site === "ai" && isPublication(path);
  const links =
    typeof options.barLinks === "function"
      ? options.barLinks(path)
      : options.barLinks;
  const signup = options.signup;
  const entries = signup ? (slots?.getSlot(SIGNUP_SLOT) ?? []) : [];
  const offered = signup && entries.length > 0 ? signup : undefined;
  // A page that closes with the newsletter does not repeat it in the footer.
  const closing = offered && options.signupChapter?.includes(path);
  return (
    <RizomFrame>
      <div data-room={room} className="relative">
        {options.site && options.strip !== false && (
          <Strip site={options.site} />
        )}
        <Bar
          path={path}
          options={options}
          barLinks={links}
          section={options.site === "ai" ? barSection(path) : path}
        />
        <main>
          {publication && (
            <link
              rel="stylesheet"
              href="/styles/writing.css"
              precedence="page"
            />
          )}
          {figure !== undefined ? (
            <StoryPage figure={figure}>
              {children}
              {closing && <SignupChapter signup={offered} entries={entries} />}
            </StoryPage>
          ) : (
            children
          )}
          {publication && (
            <div className="archive-return">
              <a href="/writing">
                <span aria-hidden="true">←</span> Writing
              </a>
            </div>
          )}
        </main>
        <SiteFooter siteInfo={siteInfo} options={options}>
          {offered && !closing && (
            <SignupInFooter signup={offered} entries={entries} />
          )}
        </SiteFooter>
      </div>
    </RizomFrame>
  );
}

export type SiteLayout = (props: RizomLayoutProps) => JSX.Element;

/**
 * A Rizom site's chrome as it declares it: its structure here, and its words,
 * which its brain keeps once it has them (see ./chrome-words).
 */
export interface ChromeOptions {
  /** One of the two sites: its domain in the wordmark, and the strip above the bar unless `strip` is false. */
  site?: RizomSite;
  /** Whether the strip naming both sites sits above the bar (default: true for a site). */
  strip?: boolean;
  /** Whether the bar's wordmark carries the site's domain (default: true for a site). */
  barSuffix?: boolean;
  /** The story pages that close with the newsletter as a chapter of their own, not in the footer. */
  signupChapter?: string[];
  /** The light the page wears (data-room): fixed, or by path. Its call to action is the one for that room. */
  room: Room | ((path: string) => Room);
  /** The pages told as a story, and the drawing each scrolls beside; null for a page that brings its own. */
  figures: Record<string, StoryFigure | null>;
  /** The chrome's starting words, until the brain has its own. */
  words: ChromeWords;
  /** The light a bar link wears, by its address. */
  barRooms?: Record<string, Room>;
  /** The footer's columns around the site's own: the other site's, which link the two. */
  footer?: (own: SiteFooterColumn[]) => SiteFooterColumn[];
}

/** The chrome as a page draws it, from the words in the page's language. */
function chromeOptions(
  options: ChromeOptions,
  words: ChromeWords,
): SiteLayoutOptions {
  const roomOf = (path: string): Room =>
    typeof options.room === "function" ? options.room(path) : options.room;

  return {
    ...(options.site !== undefined && { site: options.site }),
    ...(options.strip !== undefined && { strip: options.strip }),
    ...(options.barSuffix !== undefined && { barSuffix: options.barSuffix }),
    ...(options.signupChapter && { signupChapter: options.signupChapter }),
    room: options.room,
    figures: options.figures,
    barLinks: words.bar.map((link) => {
      const room = options.barRooms?.[link.href];
      return room ? { ...link, room } : link;
    }),
    cta: (path): SiteCta => {
      const room = roomOf(path);
      const cta =
        words.cta.find((entry) => entry.room === room) ?? words.cta[0];
      if (!cta) return { label: "", href: "/" };
      return cta.short
        ? { label: cta.label, short: cta.short, href: cta.href }
        : { label: cta.label, href: cta.href };
    },
    footerColumns: (options.footer ?? ((own): SiteFooterColumn[] => own))(
      words.columns,
    ),
    ...(words.note !== "" && { footerNote: words.note }),
    ...(words.signup && { signup: words.signup }),
  };
}

/** A layout for a Rizom site: the chrome above, around whatever sections the page has. */
export function createSiteLayout(options: ChromeOptions): SiteLayout {
  return function SiteLayout({
    sections,
    path,
    siteInfo,
    slots,
    copy,
  }): JSX.Element {
    return (
      <SiteChrome
        path={path}
        siteInfo={siteInfo}
        options={chromeOptions(options, chromeWordsFrom(copy, options.words))}
        slots={slots}
      >
        {sections}
      </SiteChrome>
    );
  };
}
