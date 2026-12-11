import { escapeHtml } from "@brains/utils/string-utils";
import { EDITOR_PAGE_PATH, MINE_PATH } from "./state";

/** Where the gallery of paperstages is: the site's own page. */
const GALLERY_PATH = "/paperstages";

/**
 * The editor's paper, shared with the pages around it: the surface, the bar
 * with the Paperstage mark and a title beside it, and the fields and
 * buttons. The editor ends its styles with it, so its rules stand over the
 * editor's own.
 */

/** The Paperstage mark, which goes to `href`. */
export function homeMark(href: string): string {
  return `<a class="ps-editor__home" href="${escapeHtml(href)}">Paperstage</a>`;
}

/** The pages the bar leads to; the editor leaves out Write one, which is itself. */
export type BarPage = "gallery" | "mine" | "write";

/**
 * The site's destinations, the page it is on marked: the gallery, My
 * paperstages (Mine on a phone) and, unless left out, Write one. The site's
 * own layout draws the same.
 */
export function siteNav(current?: BarPage, write = true): string {
  const mark = (page: BarPage): string =>
    current === page ? ' aria-current="page"' : "";
  return `<nav class="ps-editor__nav" aria-label="Paperstage"><a href="${GALLERY_PATH}"${mark("gallery")}>Gallery</a><a href="${MINE_PATH}"${mark("mine")}><span class="ps-editor__long">My paperstages</span><span class="ps-editor__short">Mine</span></a>${write ? `<a class="ps-editor__try" href="${EDITOR_PAGE_PATH}"${mark("write")}>Write one</a>` : ""}</nav>`;
}

/** The site's one bar, on every page around the editor: the mark home and its destinations. */
export function siteBar(current?: BarPage): string {
  return `<header class="ps-editor__bar">${homeMark("/")}${siteNav(current)}</header>`;
}

export const PAPER_CSS: string = `
.ps-editor, .ps-paper { background: var(--color-bg, #f4ede0); color: var(--color-text, #18132a);
  font-family: var(--font-sans, system-ui, sans-serif);
  --ps-line: var(--color-border, rgb(127 127 127 / 0.25)); --ps-line-strong: var(--color-border-light, rgb(127 127 127 / 0.4));
  --ps-sheet: var(--color-bg-subtle, #faf4e6); --ps-soft: var(--color-text-muted, #443c54); --ps-faint: var(--color-text-light, #6b6478);
  --ps-accent-soft: var(--color-accent-soft, color-mix(in srgb, var(--color-accent, #b8410c) 14%, transparent)); }
.ps-editor__bar { grid-area: bar; display: flex; align-items: center; gap: 0.7rem; min-width: 0; height: 3.25rem;
  padding: 0 0.4rem 0 1.1rem; border-bottom: 1px solid var(--ps-line); }
.ps-editor__home { flex: none; margin: 0; padding: 0; font-family: var(--font-heading, Georgia, serif); font-size: 1.2rem;
  font-weight: 800; color: inherit; text-decoration: none; letter-spacing: -0.01em; }
.ps-editor__talk { display: block; flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--ps-soft); font-family: var(--font-sans, system-ui, sans-serif); font-size: 0.95rem; font-weight: 400;
  line-height: inherit; letter-spacing: normal; }
.ps-editor__talk:not(:empty)::before { content: "/"; margin-right: 0.6rem; color: var(--ps-faint); }
.ps-editor__nav { display: flex; align-items: center; gap: 0.15rem; margin-left: auto; font: 500 0.95rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-editor__nav a { display: inline-grid; place-items: center; height: 2.5rem; padding: 0 0.6rem; border-radius: 0.6rem;
  color: var(--ps-soft); text-decoration: none; white-space: nowrap; }
.ps-editor__nav a:hover { color: inherit; background: var(--ps-sheet); }
.ps-editor__nav a[aria-current="page"] { color: inherit; box-shadow: inset 0 -2px var(--color-accent, #b8410c); border-radius: 0; }
.ps-editor__nav .ps-editor__try { margin-left: 0.4rem; padding: 0 1rem; border-radius: 0.6rem; background: var(--color-accent, #b8410c);
  color: var(--color-on-accent, var(--color-bg, #fff)); font-weight: 700; box-shadow: none; }
.ps-editor__nav .ps-editor__try:hover { background: var(--color-accent, #b8410c); color: var(--color-on-accent, var(--color-bg, #fff)); }
.ps-editor__long { display: none; }
/* In the editor's bar, beside its own tools, only where there is room; its ⋯ menu has them on a phone. */
.ps-editor .ps-editor__nav { display: none; margin-left: 0; }
@media (min-width: 1100px) { .ps-editor .ps-editor__nav { display: flex; } }
@media (min-width: 701px) {
  .ps-editor__bar { gap: 0.6rem; height: 3.75rem; padding: 0 0.9rem 0 1.6rem; }
  .ps-editor__home { font-size: 1.35rem; }
  .ps-editor__long { display: inline; }
  .ps-editor__short { display: none; }
}
.ps-editor__pictures .ps-editor__draw input, .ps-editor__pictures .ps-editor__draw select, .ps-editor__access-ask input,
.ps-editor__writer textarea, .ps-paper__field { width: 100%; order: 0; min-height: 2.9rem; padding: 0.6rem 0.75rem;
  border: 1px solid var(--ps-line-strong); border-radius: 0.65rem;
  background: var(--color-bg, #f4ede0); color: inherit; font: 500 1rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-editor__pictures .ps-editor__draw .ps-editor__toggle, .ps-editor__access-ask .ps-editor__toggle, .ps-editor__writer [data-writer-go],
.ps-paper__go { height: 3rem; border: 0; border-radius: 0.75rem; background: var(--color-accent, #b8410c);
  color: var(--color-on-accent, var(--color-bg, #fff)); font: 700 1rem/1 var(--font-sans, system-ui, sans-serif); }
`;
