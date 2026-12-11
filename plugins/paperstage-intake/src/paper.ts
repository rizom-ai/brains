import { escapeHtml } from "@brains/utils/string-utils";
import { EDITOR_PAGE_PATH } from "./state";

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

/** A page's bar: the mark, back to the editor, and the page's title beside it. */
export function pageBar(title: string): string {
  return `<header class="ps-editor__bar">${homeMark(EDITOR_PAGE_PATH)}<h1 class="ps-editor__talk">${escapeHtml(title)}</h1></header>`;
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
@media (min-width: 701px) {
  .ps-editor__bar { gap: 0.6rem; height: 3.75rem; padding: 0 0.9rem 0 1.6rem; }
  .ps-editor__home { font-size: 1.35rem; }
}
.ps-editor__pictures .ps-editor__draw input, .ps-editor__pictures .ps-editor__draw select, .ps-editor__access-ask input,
.ps-editor__writer textarea, .ps-paper__field { width: 100%; order: 0; min-height: 2.9rem; padding: 0.6rem 0.75rem;
  border: 1px solid var(--ps-line-strong); border-radius: 0.65rem;
  background: var(--color-bg, #f4ede0); color: inherit; font: 500 1rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-editor__pictures .ps-editor__draw .ps-editor__toggle, .ps-editor__access-ask .ps-editor__toggle, .ps-editor__writer [data-writer-go],
.ps-paper__go { height: 3rem; border: 0; border-radius: 0.75rem; background: var(--color-accent, #b8410c);
  color: var(--color-on-accent, var(--color-bg, #fff)); font: 700 1rem/1 var(--font-sans, system-ui, sans-serif); }
`;
