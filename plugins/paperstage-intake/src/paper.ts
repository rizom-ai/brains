import { escapeHtml } from "@brains/utils/string-utils";
import { EDITOR_PAGE_PATH, MINE_PATH, PASTE_PAGE_PATH } from "./state";

/** Where the gallery of paperstages is: the site's own page. */
export const GALLERY_PATH = "/paperstages";
/** The site's privacy page, linked in the small print under every email form. */
export const PRIVACY_PATH = "/privacy";
/** That link, as the small print says it. */
export const PRIVACY_LINK: string = `<a href="${PRIVACY_PATH}">How we handle your email</a>`;

/** One address for the tutorial, which leads to the paperstage marked `tutorial: true`. */
export const TUTORIAL_PATH: string = `${PASTE_PAGE_PATH}/tutorial`;

/**
 * Paperstage's paper: the one bar every page around a talk wears, and the
 * controls on it and under it (buttons, fields, cards, sheets), shared by
 * the editor, the pages around it and, through its layout's slot, the site.
 * The editor ends its styles with it, so its rules stand over the editor's
 * own.
 */

/** The pages the bar marks as the one it is on. */
export type BarPage = "gallery" | "mine";

/** What a page puts in the one bar beside the mark and its destinations. */
export interface BarOptions {
  /** The page the bar marks as current. */
  current?: BarPage | undefined;
  /** Where the visitor is, beside the mark: a `barCrumb`. */
  crumb?: string | undefined;
  /** The page's own actions, between Mine and its primary (markup). */
  actions?: string | undefined;
  /** The page's one primary (markup); Write one unless given, none when false. */
  primary?: string | false | undefined;
}

/** The crumb beside the mark: where the visitor is. */
export function barCrumb(text: string, attributes = ""): string {
  return `<span class="ps-bar__crumb"${attributes}>${escapeHtml(text)}</span>`;
}

/** Write one: the primary of every page that is not the editor. */
export const WRITE_ONE: string = `<a class="ps-btn ps-btn--primary ps-bar__primary" href="${EDITOR_PAGE_PATH}">Write one</a>`;

/** What the bar holds, without its own element: for a layout that draws the element itself. */
export function barContents(options: BarOptions = {}): string {
  const mark = (page: BarPage): string =>
    options.current === page ? ' aria-current="page"' : "";
  const primary =
    options.primary === false ? "" : (options.primary ?? WRITE_ONE);
  return `<a class="ps-bar__mark" href="/">Paperstage</a>${options.crumb ?? ""}<span class="ps-bar__grow"></span><nav class="ps-bar__nav" aria-label="Main"><a href="${GALLERY_PATH}"${mark("gallery")}>Gallery</a><a href="${MINE_PATH}"${mark("mine")}>Mine</a></nav>${options.actions ?? ""}${primary}`;
}

/**
 * The one bar, on every page but a talk that is playing. Left: the mark,
 * always home, and where the visitor is. Right: Gallery, Mine, the page's own
 * actions, then its one primary.
 */
export function paperBar(options: BarOptions = {}): string {
  return `<header class="ps-bar">${barContents(options)}</header>`;
}

/** The layout slot the site draws the bar from, for the page it marks. */
export function barSlotName(current?: BarPage): string {
  return current ? `paperstage-bar:${current}` : "paperstage-bar";
}

export const PAPER_CSS: string = `
:root { --ps-line: var(--color-border, rgb(127 127 127 / 0.22)); --ps-line-strong: color-mix(in srgb, var(--color-text, #18132a) 24%, transparent);
  --ps-sheet: var(--color-bg-subtle, #faf4e6); --ps-field: var(--color-bg-subtle, #fbf6ec); --ps-soft: var(--color-text-muted, #4d4560);
  --ps-faint: var(--color-text-light, #7a7186); --ps-accent: var(--color-accent, #b8410c);
  --ps-on-accent: var(--color-on-accent, var(--color-bg, #fff));
  --ps-accent-soft: var(--color-accent-soft, color-mix(in srgb, var(--color-accent, #b8410c) 14%, transparent));
  --ps-r-control: 10px; --ps-r-card: 14px; --ps-r-sheet: 22px;
  --ps-sans: var(--font-sans, system-ui, sans-serif); --ps-serif: var(--font-heading, Georgia, serif);
  --ps-mono: var(--font-mono, ui-monospace, monospace); }
.ps-editor, .ps-paper { background: var(--color-bg, #f4ede0); color: var(--color-text, #18132a); font-family: var(--ps-sans); }

/* The bar. */
.ps-bar { grid-area: bar; display: flex; align-items: center; gap: 0.5rem; min-width: 0; height: 3.25rem; box-sizing: border-box;
  padding: 0 0.75rem 0 1rem; border-bottom: 1px solid var(--ps-line); background: var(--color-bg, #f4ede0);
  color: var(--color-text, #18132a); font-family: var(--ps-sans); }
.ps-bar__mark { flex: none; font: 700 1.2rem/1 var(--ps-serif); color: inherit; text-decoration: none; white-space: nowrap;
  letter-spacing: -0.01em; }
.ps-bar__crumb { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ps-faint);
  font: 400 0.92rem/1.2 var(--ps-sans); }
.ps-bar__crumb:empty { display: none; }
.ps-bar__crumb::before { content: "/"; margin-right: 0.5rem; color: var(--ps-faint); opacity: 0.6; }
.ps-bar__grow { flex: 1; }
.ps-bar__nav { display: flex; align-self: stretch; align-items: stretch; gap: 0.1rem; }
.ps-bar__nav a { display: grid; place-items: center; padding: 0 0.5rem; color: var(--ps-soft); text-decoration: none;
  font: 500 0.95rem/1 var(--ps-sans); white-space: nowrap; }
.ps-bar__nav a:hover { color: inherit; }
.ps-bar__nav a[aria-current="page"] { color: inherit; box-shadow: inset 0 -2px var(--ps-accent); }
.ps-bar .ps-btn--primary { margin-left: 0.25rem; }
@media (min-width: 701px) {
  .ps-bar { gap: 0.6rem; height: 3.75rem; padding: 0 1rem 0 1.6rem; }
  .ps-bar__mark { font-size: 1.35rem; }
  .ps-bar__nav a { padding: 0 0.65rem; }
}

/* Buttons: primary (one per screen), secondary, quiet, and the round +. */
.ps-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem; flex: none; box-sizing: border-box;
  height: 2.5rem; padding: 0 1rem; border: 1px solid transparent; border-radius: var(--ps-r-control); cursor: pointer;
  font: 600 0.95rem/1 var(--ps-sans); white-space: nowrap; text-decoration: none; }
.ps-btn svg { width: 0.85rem; height: 0.85rem; flex: none; }
.ps-btn:disabled { opacity: 0.5; cursor: progress; }
.ps-btn--primary { background: var(--ps-accent); color: var(--ps-on-accent); }
.ps-btn--primary:hover { filter: brightness(1.08); }
.ps-btn--secondary { background: var(--ps-field); border-color: var(--ps-line-strong); color: var(--color-text, #18132a); }
.ps-btn--secondary:hover { border-color: var(--ps-soft); }
.ps-btn--quiet { height: auto; padding: 0.2rem 0; border: 0; background: none; color: var(--color-text, #18132a); font-weight: 500;
  text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--ps-line-strong); }
.ps-btn--quiet:hover { text-decoration-color: currentColor; }
.ps-btn--big { width: 100%; height: 3rem; font-size: 1.02rem; }
.ps-btn--sm { height: 2.1rem; padding: 0 0.8rem; font-size: 0.88rem; }
.ps-icon { display: grid; place-items: center; flex: none; width: 2.5rem; height: 2.5rem; padding: 0; border: 1px solid transparent;
  border-radius: var(--ps-r-control); background: none; color: inherit; cursor: pointer; }
.ps-icon svg { width: 1.2rem; height: 1.2rem; }
.ps-icon[aria-expanded="true"] { border-color: var(--ps-line-strong); }
.ps-fab { display: grid; place-items: center; flex: none; width: 3rem; height: 3rem; padding: 0; border: 0; border-radius: 50%;
  background: var(--ps-accent); color: var(--ps-on-accent); cursor: pointer;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--ps-accent) 35%, transparent); }
.ps-fab svg { width: 1.4rem; height: 1.4rem; }

/* One field. */
.ps-field { display: block; width: 100%; box-sizing: border-box; min-height: 2.9rem; padding: 0.7rem 0.9rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field);
  color: var(--color-text, #18132a); font: 500 1rem/1.35 var(--ps-sans); }
.ps-field::placeholder { color: var(--ps-faint); opacity: 1; }
.ps-field:focus, .ps-field:focus-within { outline: none; border-color: var(--ps-accent); box-shadow: 0 0 0 3px var(--ps-accent-soft); }

/* Selected is orange: an outline and a soft halo on pills, cards and choices. */
.ps-pill { display: inline-grid; place-items: center; box-sizing: border-box; height: 2.1rem; padding: 0 0.85rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field); color: var(--color-text, #18132a);
  cursor: pointer; font: 500 0.9rem/1 var(--ps-sans); white-space: nowrap; }
.ps-pill[aria-pressed="true"], .ps-pill[aria-current="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }

/* Cards: a picture over a sans caption, a hairline round them. */
.ps-card { display: block; box-sizing: border-box; overflow: hidden; border: 1px solid var(--ps-line); border-radius: var(--ps-r-card);
  background: var(--ps-sheet); color: inherit; text-decoration: none; }
.ps-card[aria-current="true"], .ps-card[aria-pressed="true"] { border-color: var(--ps-accent); box-shadow: 0 0 0 2px var(--ps-accent-soft); }
.ps-card__cap { display: block; padding: 0.5rem 0.7rem 0.6rem; font: 500 0.9rem/1.3 var(--ps-sans); }

/* Words above things. */
.ps-eyebrow { font: 600 0.72rem/1.3 var(--ps-sans); letter-spacing: 0.1em; text-transform: uppercase; color: var(--ps-accent); }
.ps-label { font: 600 0.72rem/1.3 var(--ps-sans); letter-spacing: 0.1em; text-transform: uppercase; color: var(--ps-soft); }

/* On a touch screen every control takes a finger: 44px. */
@media (pointer: coarse) {
  .ps-btn, .ps-btn--sm, .ps-pill { height: 2.75rem; }
  .ps-btn--quiet { height: auto; min-height: 2.75rem; }
  .ps-icon { width: 2.75rem; height: 2.75rem; }
  .ps-bar__mark { display: inline-flex; align-items: center; min-height: 2.75rem; }
}
/* A window this narrow, or a page zoomed this far: the bar wraps rather than run off its edge. */
@media (max-width: 380px) {
  .ps-bar { flex-wrap: wrap; height: auto; min-height: 3.25rem; padding-block: 0.35rem; row-gap: 0.25rem; }
}
`;
