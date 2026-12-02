/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import type { SiteLayoutSlots, SiteSlotEntry } from "@rizom/site";
import { RizomFrame, type RizomLayoutProps } from "./rizom";
import { StoryPage, type StoryFigure } from "./story/story-page";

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
  /** Where the newsletter signup goes when the brain offers one; without it, nowhere. */
  signup?: SiteSignup;
}

export interface SiteSignup {
  /** The pages it closes, after the piece; on every other page it sits in the footer. */
  after: (path: string) => boolean;
  /** Its heading and line after a piece. */
  heading: string;
  line: string;
  /** Its label in the footer. */
  label: string;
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

function SignupAfter({
  signup,
  entries,
}: {
  signup: SiteSignup;
  entries: SiteSlotEntry[];
}): JSX.Element {
  return (
    <aside className="signup signup--after" aria-label={signup.label}>
      <div className="signup__inner">
        <h2 className="signup__heading">{signup.heading}</h2>
        <p className="signup__line">{signup.line}</p>
        <SignupForms entries={entries} />
      </div>
    </aside>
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
      { label: "The Brain", href: "/" },
      { label: "Documentation", href: "/docs" },
      { label: "Ask the network", href: "/ask" },
      { label: "GitHub ↗", href: "https://github.com/rizom-ai" },
    ],
  },
  {
    heading: "Rizom Foundation",
    site: "ai",
    links: [
      { label: "The Foundation", href: "/foundation" },
      { label: "Common Sense", href: "/common-sense" },
      { label: "Writing", href: "/writing" },
      { label: "Events", href: "/events" },
      { label: "Founding supporters", href: "/support" },
      { label: "The board", href: "/foundation#board" },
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

/**
 * The footer of one of the two sites: its own links on this site and the
 * other's on theirs. rizom.ai is the Foundation's own site and sends no one
 * to the company, so its footer leaves out rizom.work's column.
 */
export function rizomFooter(current: RizomSite): SiteFooterColumn[] {
  const columns =
    current === "ai"
      ? COLUMNS.filter((column) => column.site === "ai")
      : COLUMNS;
  return columns.map(({ heading, site, links }) => ({
    heading,
    links: links.map((link) => ({
      label: link.label,
      href:
        site === current || !link.href.startsWith("/")
          ? link.href
          : `${ORIGINS[site]}${link.href === "/" ? "" : link.href}`,
    })),
  }));
}

function isCurrent(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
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
  className,
  home,
}: {
  site: RizomSite | undefined;
  className: string;
  home?: boolean;
}): JSX.Element {
  return (
    <a
      href="/"
      className={`wordmark font-display font-semibold tracking-[-0.01em] [font-variation-settings:'SOFT'_100] ${className}`}
      {...(home ? { "aria-label": site ? `rizom.${site}` : "Rizom home" } : {})}
    >
      <span className="text-theme">rizom</span>
      <span className="text-accent">.</span>
      {site && (
        <span className="wordmark__suffix font-medium text-theme-light">
          {site}
        </span>
      )}
    </a>
  );
}

function Bar({
  path,
  options,
}: {
  path: string;
  options: SiteLayoutOptions;
}): JSX.Element {
  const cta =
    typeof options.cta === "function" ? options.cta(path) : options.cta;
  const barLinks =
    typeof options.barLinks === "function"
      ? options.barLinks(path)
      : options.barLinks;
  return (
    <header className="bar sticky top-0 z-[100] border-b border-theme-light bg-nav-fade backdrop-blur-[12px]">
      <div className="bar__inner shell mx-auto flex h-[4.6rem] max-w-[80rem] items-center gap-4 px-4 sm:gap-8 sm:px-6 md:px-10 xl:px-20">
        <Wordmark
          site={options.site}
          className="text-[clamp(22px,5.5vw,26px)]"
          home
        />
        {/* Below sm the footer carries every link; the row keeps the
            wordmark, the toggle and the call to action. */}
        <nav
          className="bar__nav hidden items-center gap-6 sm:flex"
          aria-label="Site"
        >
          {barLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`bar__link font-body text-[16px] transition-colors hover:text-theme${isCurrent(path, link.href) ? " text-theme" : " text-theme-light"}`}
              data-room={link.room}
              {...(isCurrent(path, link.href)
                ? { "aria-current": "page" as const }
                : {})}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex-1" />
        {/* boot.js binds by id and syncs the label; window.toggleTheme
            (injected by site-engine) flips data-theme + persists it. */}
        <button
          id="themeToggle"
          type="button"
          aria-label="Toggle color theme"
          className="cursor-pointer font-label text-label-xs uppercase tracking-[0.12em] text-theme-light transition-colors hover:text-theme"
        >
          ☀ Light
        </button>
        <a
          href={cta.href}
          className="button bar__cta self-center whitespace-nowrap rounded-[3px] bg-accent px-3.5 py-2 font-body text-[15px] font-medium text-theme-inverse transition-[filter,transform] hover:brightness-110 hover:-translate-y-px sm:px-[18px] sm:py-[9px] sm:text-[16px]"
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
  const signup = options.signup;
  const entries = signup ? (slots?.getSlot(SIGNUP_SLOT) ?? []) : [];
  const signupAfter =
    signup && entries.length > 0 && signup.after(path) ? signup : undefined;
  const signupInFooter =
    signup && entries.length > 0 && !signup.after(path) ? signup : undefined;
  return (
    <RizomFrame>
      <div data-room={room} className="relative">
        {options.site && options.strip !== false && (
          <Strip site={options.site} />
        )}
        <Bar path={path} options={options} />
        <main>
          {figure !== undefined ? (
            <StoryPage figure={figure}>{children}</StoryPage>
          ) : (
            children
          )}
          {signupAfter && (
            <SignupAfter signup={signupAfter} entries={entries} />
          )}
        </main>
        <SiteFooter siteInfo={siteInfo} options={options}>
          {signupInFooter && (
            <SignupInFooter signup={signupInFooter} entries={entries} />
          )}
        </SiteFooter>
      </div>
    </RizomFrame>
  );
}

export type SiteLayout = (props: RizomLayoutProps) => JSX.Element;

/** A layout for a Rizom site: the chrome above, around whatever sections the page has. */
export function createSiteLayout(options: SiteLayoutOptions): SiteLayout {
  return function SiteLayout({ sections, path, siteInfo, slots }): JSX.Element {
    return (
      <SiteChrome
        path={path}
        siteInfo={siteInfo}
        options={options}
        slots={slots}
      >
        {sections}
      </SiteChrome>
    );
  };
}
