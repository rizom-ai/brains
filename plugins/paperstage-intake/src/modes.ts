import { renderToStaticMarkup } from "react-dom/server";
import { redrawCard } from "./redraw-card";
import {
  PAPERSTAGE_FAMILIES,
  PAPERSTAGE_PAPERS,
  PAPERSTAGE_STAGES,
  PaperstagePoster,
  stageFamily,
  type PaperstageFamily,
} from "@brains/paperstage-format";
import { escapeHtml } from "@brains/utils/string-utils";
import { directionsToggle } from "./directions";

/**
 * Write and Stage: on a phone the editor is two modes on the same screen of
 * the talk. Write is the outline; Stage is the screen, changed by touching
 * it. The switch sits at the bottom; what prepares the paperstage waits
 * behind ⋯. A wide screen shows the two side by side, its sheets opening as
 * popovers beside what opened them.
 */

/** The stages a visitor picks from: the format's own, not the site's colours. */
const PICKABLE_STAGES = PAPERSTAGE_STAGES.filter((stage) => stage !== "site");

/** What each family is called where the stages are grouped. */
export const FAMILY_NAMES: Readonly<Record<PaperstageFamily, string>> = {
  "cut-paper": "Cut paper",
  print: "Print",
  "one-ink": "One ink",
  flat: "Flat",
};

/** The pickable stages by family, in the format's order. */
export const STAGE_GROUPS: ReadonlyArray<{
  family: PaperstageFamily;
  stages: string[];
}> = PAPERSTAGE_FAMILIES.map((family) => ({
  family,
  stages: PICKABLE_STAGES.filter((stage) => stageFamily(stage) === family),
})).filter((group) => group.stages.length > 0);

/** Each paper's own color, as the paperstage stylesheet paints it. */
const PAPER_COLORS: Readonly<
  Record<(typeof PAPERSTAGE_PAPERS)[number], string>
> = {
  cream: "#f5ecdb",
  white: "#fbfaf6",
  kraft: "#c9a77c",
  black: "#19171c",
  indigo: "#221d45",
};

const title = (word: string): string =>
  `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}`;

/** The icons the modes use, drawn in the text's color. */
export const ICONS = {
  write: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`,
  stage: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5 17l5-5 4 4 2-2 3 3" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/></svg>`,
  next: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  down: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>`,
  replay: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2-4.9M5 4v4h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  more: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>`,
  close: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`,
  sparkle: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/></svg>`,
  presenter: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 16v4M8 20h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  pdf: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/><path d="M9 12h6M9 16h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
} as const;

/** A sheet's close button: on a phone each panel is a sheet that closes. */
export const sheetClose = (): string =>
  `<button type="button" class="ps-sheet__close" data-sheet-close aria-label="Close">${ICONS.close}</button>`;

/** The talk's name beside the mark, Present on a wide screen, and the ⋯ that opens the menu. */
export function barExtras(): string {
  return `<span class="ps-editor__talk" data-talk></span><button type="button" class="ps-editor__present" data-present>${ICONS.play}<span>Present</span></button><button type="button" class="ps-editor__more" data-menu-toggle aria-expanded="false" aria-controls="ps-editor-menu" aria-label="More">${ICONS.more}</button>`;
}

/** Write's strip: the screen being written, and the stage directions hidden or shown. */
export function whereStrip(): string {
  return `<div class="ps-where" data-where><span class="ps-num" data-where-num></span><span class="ps-where__name" data-where-name></span>${directionsToggle()}</div>`;
}

/** Stage's header: the screen's name and what it does, which opens the Screen sheet. */
export function stageHead(): string {
  return `<div class="ps-stagehead"><button type="button" class="ps-stagehead__screen" data-stage-screen aria-controls="ps-editor-effects" aria-expanded="false"><span class="ps-num" data-stage-num></span><span class="ps-stagehead__name" data-stage-name></span><span class="ps-stagehead__kind" data-stage-kind></span>${ICONS.down}</button></div>`;
}

/**
 * Under the stage: the screen's steps with the + beside them, what stands on
 * it, its note, and every screen to go to.
 */
export function stageInfo(onStage: string): string {
  const step = `<div class="ps-step"><span class="ps-step__label" data-step-label>Step <b>1</b> of 1</span><button type="button" class="ps-step__go" data-step-go aria-label="Next step">${ICONS.play}</button><button type="button" class="ps-step__add" data-add-picture aria-controls="ps-editor-pictures" aria-expanded="false" aria-label="Add a picture">${ICONS.plus}</button></div>`;
  const note = `<div class="ps-stage__part ps-stage__note" data-stage-note hidden><p class="ps-stage__label">Your note</p><p class="ps-stage__said" data-stage-note-text></p></div>`;
  const details = `<div class="ps-stage__part ps-stage__details" data-stage-details hidden><p class="ps-stage__label">Behind this screen</p><div class="ps-details" data-details></div></div>`;
  const film = `<div class="ps-stage__part"><p class="ps-stage__label">Screens</p><div class="ps-film" data-film></div></div>`;
  return `<section class="ps-editor__info" data-stage-info aria-label="This screen">${step}${onStage}${note}${details}${film}</section>`;
}

/** The switch at the bottom of a phone. */
export function modeSwitch(): string {
  return `<nav class="ps-modes" aria-label="Write or stage"><div class="ps-modes__track"><button type="button" data-mode-to="write" aria-pressed="true">${ICONS.write}<span>Write</span></button><button type="button" data-mode-to="stage" aria-pressed="false">${ICONS.stage}<span>Stage</span></button></div></nav>`;
}

/** What ⋯ opens: how it looks, Write it, presenting, PDF, and making it. */
export function menuSheet(submitLabel: string): string {
  // A row per family, its stages as pills. Each keeps its poster, hidden,
  // for the screens' miniatures.
  const tiles = STAGE_GROUPS.map(
    ({ family, stages }) =>
      `<span class="ps-menu__family">${FAMILY_NAMES[family]}</span><div class="ps-menu__pills">${stages
        .map(
          (stage) =>
            `<button type="button" class="ps-menu__stage" data-stage-tile="${stage}" aria-pressed="false"><span class="ps-menu__swatch" hidden>${renderToStaticMarkup(PaperstagePoster({ title: "Aa", stage }))}</span><span>${title(stage)}</span></button>`,
        )
        .join("")}</div>`,
  ).join("");
  const swatches = [
    `<button type="button" class="ps-menu__paper is-own" data-paper-swatch="" aria-pressed="false" title="The stage's own" aria-label="The stage's own"></button>`,
    ...PAPERSTAGE_PAPERS.map(
      (paper) =>
        `<button type="button" class="ps-menu__paper" data-paper-swatch="${paper}" aria-pressed="false" style="--swatch:${PAPER_COLORS[paper]}" title="${title(paper)}" aria-label="${title(paper)}"></button>`,
    ),
  ].join("");
  const row = (
    attr: string,
    icon: string,
    name: string,
    words: string,
  ): string =>
    `<button type="button" class="ps-menu__row" ${attr}><span class="ps-menu__icon">${icon}</span><span><b>${name}</b><small>${words}</small></span></button>`;
  return `<section class="ps-editor__menu" id="ps-editor-menu" data-menu hidden aria-label="Your paperstage">
<header class="ps-sheet__head"><p><span class="ps-sheet__eyebrow" data-talk-eyebrow></span><strong>Your paperstage</strong></p>${sheetClose()}</header>
<p class="ps-sheet__label">Stage</p><div class="ps-menu__stages">${tiles}</div>${redrawCard()}
<p class="ps-sheet__label">Paper color <em data-paper-name>The stage's own</em></p><div class="ps-menu__papers">${swatches}</div>
<div class="ps-menu__rows">${row("data-menu-write", ICONS.sparkle, "Write it", "Rewrite the outline with AI")}${row("data-menu-present", ICONS.presenter, "Presenter view", "Your notes and what comes next")}${row("data-menu-pdf", ICONS.pdf, "Save as PDF", "One page per screen")}</div>
<button class="ps-menu__make" type="submit">${escapeHtml(submitLabel)}</button><p class="ps-menu__fine">You get a link to present or send.</p>
</section><div class="ps-editor__scrim" data-scrim></div>`;
}

/**
 * The outline logic the modes add: where words tapped on stage were
 * written, a screen's own place in the outline, and its number. Plain
 * browser JavaScript, run after OUTLINE_LOGIC, so the tests run it as the
 * page does.
 */
export const MODES_LOGIC: string = String.raw`
// A line's words without their markdown: what the stage shows of it.
function plainLine(line) {
  return line
    .replace(/^\s{0,3}(#{1,6}[ \t]+|>\s*(note:\s*)?|[-*+][ \t]+|\d+[.)][ \t]+)/i, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_\x60~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
// A screen's own place: the end of its heading, or the title's line (else
// the first words) for the opening.
function screenHome(text, screen) {
  const bounds = screenBounds(text, screen);
  if (!bounds) return 0;
  if (screen > 0) {
    const newline = text.indexOf("\n", bounds.start);
    return newline === -1 || newline > bounds.end ? bounds.end : newline;
  }
  const part = text.slice(bounds.start, bounds.end);
  const heading = /^#[ \t]/m.exec(part);
  if (heading) return bounds.start + heading.index;
  const words = part.search(/\S/);
  return words < 0 ? bounds.start : bounds.start + words;
}
// The line in a screen (its details included) that the words tapped on
// stage were written on; its heading when none is.
function wordsAt(text, screen, words) {
  const bounds = screenBounds(text, screen);
  if (!bounds) return 0;
  const lineOf = (at) => text.lastIndexOf("\n", at - 1) + 1;
  const want = words.replace(/\s+/g, " ").trim().slice(0, 40);
  if (want !== "") {
    let at = bounds.start;
    for (const line of text.slice(bounds.start, bounds.end).split("\n")) {
      const plain = plainLine(line);
      const directive = /^\s*<!--/.test(line);
      if (!directive && plain !== "" && (plain.startsWith(want) || (plain.length >= 3 && want.startsWith(plain)))) return at;
      at += line.length + 1;
    }
  }
  return lineOf(screenHome(text, screen));
}
function screenNumber(screen) {
  return String(screen).padStart(2, "0");
}
`;

const SHEET_PANELS =
  ".ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector";

export const MODES_CSS: string = `
.ps-editor__talk, .ps-editor__present, .ps-editor__more, .ps-where, .ps-stagehead, .ps-modes, .ps-editor__menu, .ps-editor__scrim,
.ps-sheet__close, .ps-sheet__head--phone, .ps-sets, .ps-draw__title, .ps-step, .ps-stage__part, .ps-editor__hit,
.ps-screen__pic, .ps-onstage__when, .ps-pills, .ps-stepper { display: none; }
.ps-editor__info { display: contents; }
@media (max-width: 700px) {
  /* The editor is as tall as what the keyboard leaves visible. Controls use 1rem so iOS does not zoom. */
  .ps-editor { inset: var(--ps-editor-top, 0px) 0 auto; height: var(--ps-editor-h, 100dvh); }
  .ps-editor__notice { padding: 0.6rem 0.9rem; }
  .ps-editor__frame, .ps-editor__frame[data-mode] { position: relative;
    grid-template: "bar" auto "notice" auto "where" auto "write" minmax(0, 1fr) "modes" auto / minmax(0, 1fr); }
  .ps-editor__frame[data-mode="stage"] {
    grid-template: "bar" auto "notice" auto "head" auto "watch" auto "info" minmax(0, 1fr) "modes" auto / minmax(0, 1fr); }
  /* The stage keeps its size while Write hides it, so the player lays it out as it will show. */
  .ps-editor__frame[data-mode="write"] .ps-editor__watch { position: absolute; top: 0; left: 0; width: 100%; opacity: 0;
    clip-path: inset(50%); pointer-events: none; }
  .ps-editor__frame[data-mode="write"] :is(.ps-stagehead, .ps-editor__info, .ps-editor__inspector),
  .ps-editor__frame[data-mode="stage"] :is(.ps-where, .ps-editor__write) { display: none; }

  /* The bar: the mark, the talk's name, and ⋯. */
  .ps-editor__bar { grid-area: bar; display: flex; align-items: center; gap: 0.7rem; min-width: 0; height: 3.25rem;
    padding: 0 0.4rem 0 1.1rem; border-bottom: 1px solid var(--ps-line); }
  .ps-editor__home { grid-area: auto; flex: none; padding: 0; font-size: 1.2rem; margin: 0; }
  .ps-editor__bar .ps-editor__tools, .ps-editor__bar .ps-editor__make, .ps-editor__looks, .ps-editor__looks.is-open { display: none; }

  /* Write: the screen being written, then the outline. */
  .ps-editor__write { border-right: 0; }
  .ps-editor__write textarea, .ps-editor__mirror { font-size: 0.95rem; line-height: 1.75; padding: 0.75rem 1.1rem 2.5rem; }
  /* Typing: the keyboard is up, so only the outline shows above it. */
  .ps-editor__frame.is-typing { grid-template: "write" minmax(0, 1fr) / minmax(0, 1fr); }
  .ps-editor__frame.is-typing :is(.ps-editor__bar, .ps-editor__notice, .ps-where, .ps-modes) { display: none; }

  /* Stage: the screen large, its name above, what it holds below. */
  /* The stage is a miniature of its 16:9 self, played at a fixed size and scaled to the width. */
  .ps-editor__watch { aspect-ratio: 16 / 9; overflow: hidden; border: 0; touch-action: none; }
  .ps-editor__stage { inset: 0 auto auto 0; width: 640px; height: 360px; transform: scale(var(--ps-preview-scale, 0.6)); transform-origin: 0 0; }
  .ps-editor .ps-editor__stage .paperstage.is-live .ps-controls { display: none; }
  .ps-editor__info { grid-area: info; display: block; min-height: 0; overflow: auto; padding: 0.8rem 0 1rem; scrollbar-width: none; }

  /* The switch. */
  .ps-modes { grid-area: modes; display: block; padding: 0.6rem 1.1rem calc(0.7rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--ps-line); background: var(--color-bg, #f4ede0); }
  .ps-modes__track { position: relative; display: grid; grid-template-columns: 1fr 1fr; padding: 4px; border: 1px solid var(--ps-line);
    border-radius: 0.9rem; background: var(--ps-sheet); }
  .ps-modes__track::before { content: ""; position: absolute; inset: 4px auto 4px 4px; width: calc(50% - 4px); border-radius: 0.65rem;
    background: var(--color-text, #18132a); transition: transform 0.25s ease; }
  .ps-editor__frame[data-mode="stage"] .ps-modes__track::before { transform: translateX(100%); }
  .ps-modes button { position: relative; display: flex; align-items: center; justify-content: center; gap: 0.45rem; height: 2.75rem;
    border: 0; background: none; color: var(--ps-soft); cursor: pointer; font: 700 1.02rem/1 var(--font-sans, system-ui, sans-serif);
    transition: color 0.25s; }
  .ps-modes button[aria-pressed="true"] { color: var(--color-bg, #f4ede0); }
  .ps-modes svg { width: 1.15rem; height: 1.15rem; }

  /* Sheets: each panel rises from the bottom over a scrim. */
  .ps-editor__frame :is(${SHEET_PANELS}) { grid-area: auto; position: absolute; left: 0; right: 0; bottom: 0; top: auto; z-index: 31; margin: 0;
    max-height: calc(100% - 6.5rem); overflow: hidden auto; overscroll-behavior: contain; display: flex; flex-direction: column; flex-wrap: nowrap;
    align-items: stretch; gap: 0; padding: 0 1.1rem calc(1.25rem + env(safe-area-inset-bottom)); background: var(--ps-sheet);
    border: 0; border-top: 1px solid var(--ps-line-strong); border-radius: 1.4rem 1.4rem 0 0; box-shadow: 0 -20px 50px -10px rgb(0 0 0 / 0.6);
    animation: ps-sheet-up 0.28s cubic-bezier(0.2, 0.8, 0.2, 1); }
  .ps-editor__frame :is(${SHEET_PANELS})::before { content: ""; flex: none; align-self: center; width: 2.4rem; height: 5px; margin: 0.45rem 0 0.2rem;
    border-radius: 3px; background: var(--ps-line-strong); order: -3; }
  .ps-editor__frame :is(.ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector)[hidden] { display: none; }
  .ps-editor__frame :is(${SHEET_PANELS}) > * { flex: none; min-width: 0; }
  .ps-editor__frame .ps-editor__inspector { max-height: calc(100% - var(--ps-stage-bottom, 6.5rem)); }
  @keyframes ps-sheet-up { from { transform: translateY(40%); opacity: 0; } }
  .ps-editor__scrim { position: absolute; inset: 0; z-index: 30; background: rgb(5 4 15 / 0.55); }
  .ps-editor__frame.has-sheet .ps-editor__scrim { display: block; }
  .ps-editor__frame.has-sheet.is-light .ps-editor__scrim { background: rgb(5 4 15 / 0.2); }
  /* Over a picture's sheet the stage stays live: another picture is picked, the stage elsewhere closes it. */
  .ps-editor__frame.has-sheet.is-light .ps-editor__scrim { bottom: auto; height: var(--ps-stage-bottom, 0); pointer-events: none; }
  .ps-editor__frame.is-watching .ps-editor__effects { max-height: calc(100% - var(--ps-stage-bottom, 6.5rem)); }
}
.ps-editor__frame.has-sheet.is-watching .ps-editor__scrim { background: none; }
.ps-editor { --ps-line: var(--color-border, rgb(127 127 127 / 0.25)); --ps-line-strong: var(--color-border-light, rgb(127 127 127 / 0.4));
  --ps-sheet: var(--color-bg-subtle, #faf4e6); --ps-soft: var(--color-text-muted, #443c54); --ps-faint: var(--color-text-light, #6b6478);
  --ps-accent-soft: var(--color-accent-soft, color-mix(in srgb, var(--color-accent, #b8410c) 14%, transparent)); }
.ps-editor__talk { display: block; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--ps-soft); font-size: 0.95rem; }
.ps-editor__talk:not(:empty)::before { content: "/"; margin-right: 0.6rem; color: var(--ps-faint); }
.ps-editor__more { display: grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem; border: 0; border-radius: 0.75rem;
  background: none; color: inherit; cursor: pointer; }
.ps-editor__more svg { width: 1.4rem; height: 1.4rem; }
.ps-editor__more[aria-expanded="true"] { background: var(--color-bg-muted, #ebe2cb); }
.ps-num { flex: none; font: 600 0.8rem/1 var(--font-mono, ui-monospace, monospace); color: var(--color-accent, #b8410c); }
.ps-where { grid-area: where; display: flex; align-items: center; gap: 0.55rem; width: 100%; height: 2.6rem; padding: 0 0.4rem 0 1.1rem;
  border: 0; border-bottom: 1px solid var(--ps-line); background: var(--ps-sheet); color: inherit; text-align: left;
  font: 600 0.95rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-where__toggle { flex: none; margin-left: auto; height: 2.2rem; padding: 0 0.6rem; border: 0; border-radius: 0.5rem; background: none;
  color: var(--ps-soft); cursor: pointer; font: 500 0.85rem/1 var(--font-sans, system-ui, sans-serif); white-space: nowrap; }
.ps-where__toggle:hover, .ps-where__toggle:focus-visible { color: var(--color-text, #18132a); background: var(--color-bg-muted, #ebe2cb); }
.ps-where__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-editor__label { display: none; }
.ps-editor__hit { position: absolute; left: 0; right: 0; z-index: 0; pointer-events: none;
  background: color-mix(in srgb, var(--color-accent, #b8410c) 18%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent, #b8410c) 50%, transparent); }
.ps-editor__hit:not([hidden]) { display: block; }
.ps-stagehead { grid-area: head; display: block; padding: 0.5rem 0.75rem; }
.ps-stagehead__screen { display: flex; align-items: center; gap: 0.5rem; width: 100%; height: 2.75rem; padding: 0 0.9rem;
  border: 1px solid var(--ps-line); border-radius: 0.75rem; background: var(--ps-sheet); color: inherit; cursor: pointer; text-align: left;
  font: 600 1rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-stagehead__screen[aria-expanded="true"] { border-color: var(--color-accent, #b8410c); }
.ps-stagehead__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-stagehead__kind { flex: none; color: var(--ps-soft); font-weight: 500; white-space: nowrap; }
.ps-stagehead__kind:not(:empty)::before { content: "· "; }
.ps-stagehead__screen svg { flex: none; width: 1rem; height: 1rem; margin-left: auto; color: var(--ps-soft); }
.ps-step { display: flex; align-items: center; gap: 0.7rem; padding: 0 0.9rem 0 1.1rem; min-height: 3.2rem; color: var(--ps-soft); }
.ps-step__label b { color: var(--color-text, #18132a); }
.ps-step__go { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border-radius: 50%; border: 1px solid var(--ps-line-strong);
  background: none; color: inherit; cursor: pointer; }
.ps-step__go svg { width: 0.95rem; height: 0.95rem; }
.ps-step__go:disabled { opacity: 0.3; cursor: default; }
.ps-step__add { display: grid; place-items: center; width: 3.1rem; height: 3.1rem; margin-left: auto; border: 0; border-radius: 50%;
  background: var(--color-accent, #b8410c); color: var(--color-on-accent, var(--color-bg, #fff)); cursor: pointer;
  box-shadow: 0 10px 24px -8px rgb(0 0 0 / 0.55); }
.ps-step__add svg { width: 1.5rem; height: 1.5rem; }
.ps-stage__part { display: block; padding: 1.1rem 1.1rem 0; }
.ps-stage__part[hidden] { display: none; }
.ps-stage__label { margin: 0 0 0.5rem; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.09em;
  text-transform: uppercase; color: var(--ps-soft); }
.ps-stage__said { margin: 0; padding: 0.6rem 0.75rem; border-left: 3px solid var(--color-status-info-text, #7db3e8);
  border-radius: 0 0.6rem 0.6rem 0; background: color-mix(in srgb, var(--color-status-info-text, #7db3e8) 10%, transparent);
  color: var(--color-status-info-text, #7db3e8); font-size: 0.95rem; }
.ps-film { display: flex; gap: 0.5rem; overflow-x: auto; scrollbar-width: none; margin: 0 -1.1rem; padding: 0.15rem 1.1rem 0.25rem; }
.ps-film button { flex: none; width: 6.4rem; padding: 0; border: 0; background: none; color: var(--ps-soft); text-align: left; cursor: pointer;
  font: 500 0.74rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-film__mini { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 0.4rem;
  outline: 1px solid var(--ps-line); }
.ps-film__mini .ps-poster__title { font-size: 0.62rem; }
.ps-film__name { display: block; margin-top: 0.3rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-film__name b { margin-right: 0.25rem; font: 600 0.7rem/1 var(--font-mono, ui-monospace, monospace); color: var(--ps-faint); }
.ps-film button[aria-current="true"] { color: var(--color-text, #18132a); }
.ps-film button[aria-current="true"] .ps-film__mini { outline: 2px solid var(--color-accent, #b8410c); outline-offset: 1px; }
.ps-film button[aria-current="true"] b { color: var(--color-accent, #b8410c); }

/* On this screen, as chips to pick. */
.ps-editor__info .ps-editor__onstage { display: block; padding: 1.1rem 1.1rem 0; border: 0; background: none; }
.ps-editor__info .ps-editor__onstage[hidden] { display: none; }
.ps-editor__info .ps-onstage__label { display: block; margin: 0 0 0.5rem; font-size: 0.72rem; letter-spacing: 0.09em; color: var(--ps-soft); }
.ps-editor__info .ps-editor__onstage ul { gap: 0.5rem; margin: 0 -1.1rem; padding: 0 1.1rem; scrollbar-width: none; }
.ps-editor__info .ps-editor__onstage li, .ps-editor__info .ps-editor__onstage li.is-kept { border: 1px solid var(--ps-line); border-radius: 0.75rem;
  background: var(--ps-sheet); }
.ps-editor__info .ps-editor__onstage li.is-picked { border-color: var(--color-accent, #b8410c); background: var(--ps-accent-soft); }
.ps-editor__info .ps-onstage__pick { display: grid; grid-template: "thumb name" auto "thumb when" auto / 2.5rem auto; column-gap: 0.55rem;
  align-items: center; min-height: 3.25rem; padding: 0.35rem 0.8rem 0.35rem 0.4rem; max-width: 15rem; text-align: left; }
.ps-editor__info .ps-onstage__pick img { grid-area: thumb; width: 2.5rem; height: 2.5rem; padding: 0.2rem; border-radius: 0.5rem;
  background: #f3e8d0; }
.ps-editor__info .ps-onstage__pick span { grid-area: name; min-width: 0; font-size: 0.9rem; }
.ps-editor__info .ps-onstage__pick small { display: none; }
.ps-editor__info .ps-onstage__when { grid-area: when; display: block; font: 500 0.76rem/1.2 var(--font-sans, system-ui, sans-serif);
  color: var(--ps-soft); white-space: nowrap; }
.ps-editor__info .ps-onstage__off { display: none; }
.ps-details { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ps-details button { height: 2.3rem; padding: 0 0.9rem; border: 1px solid var(--ps-line-strong); border-radius: 1.15rem; background: none;
  color: inherit; cursor: pointer; font: 600 0.9rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-details button::before { content: "↓ "; color: var(--ps-soft); }
.ps-details button[aria-pressed="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); border-color: transparent; }
.ps-details button[aria-pressed="true"]::before { content: "↑ "; color: inherit; }
.ps-sheet__head, .ps-editor__inspector header { display: flex; align-items: center; gap: 0.75rem; margin: 0 -1.1rem 0.25rem;
  padding: 0.25rem 0.6rem 0.7rem 1.1rem; border-bottom: 1px solid var(--ps-line); }
.ps-sheet__head p { margin: 0; display: grid; min-width: 0; }
.ps-sheet__eyebrow, .ps-editor__inspector .ps-insp__kicker, .ps-screen__name span { font: 600 0.7rem/1.3 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.1em; text-transform: uppercase; color: var(--color-accent, #b8410c); }
.ps-sheet__head strong, .ps-editor__inspector header strong, .ps-screen__name strong { font: 700 1.25rem/1.2 var(--font-heading, Georgia, serif);
  color: var(--color-text, #18132a); }
.ps-sheet__close, .ps-editor__inspector .ps-insp__close { display: grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem;
  margin-left: auto; padding: 0; border: 0; border-radius: 0.75rem; background: none; color: inherit; cursor: pointer; font-size: 1.6rem; }
.ps-sheet__close svg { width: 1.4rem; height: 1.4rem; }
.ps-sheet__label { display: flex; justify-content: space-between; margin: 1rem 0 0.5rem; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.09em; text-transform: uppercase; color: var(--ps-soft); }
.ps-sheet__label em { font-style: normal; text-transform: none; letter-spacing: 0; font-size: 0.9rem; font-weight: 500; color: var(--color-text, #18132a); }
/* ⋯: how it looks, then what to do with it. */
.ps-menu__stages { display: grid; grid-template-columns: auto 1fr; gap: 0.45rem 0.6rem; align-items: center; }
.ps-menu__family { font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--ps-soft); white-space: nowrap; }
.ps-menu__pills { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.ps-menu__stage { min-height: 2rem; padding: 0.2rem 0.6rem; border: 1px solid var(--ps-line-strong); border-radius: 999px;
  background: none; color: inherit; cursor: pointer; white-space: nowrap; font: 500 0.84rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-menu__stage[aria-pressed="true"] { border-color: var(--color-text, #18132a); background: var(--color-text, #18132a); color: var(--color-bg, #fff); }
.ps-menu__swatch[hidden] { display: none; }
.ps-menu__papers { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.ps-menu__paper { width: 2.6rem; height: 2.6rem; border-radius: 50%; border: 3px solid var(--ps-line-strong); cursor: pointer;
  background: var(--swatch, linear-gradient(90deg, #e0cda6 50%, #f6ecd6 50%)); }
.ps-menu__paper[aria-pressed="true"] { border-color: var(--color-accent, #b8410c); box-shadow: inset 0 0 0 3px var(--ps-sheet); }
.ps-menu__rows { display: grid; margin-top: 0.8rem; }
.ps-menu__row { display: flex; align-items: center; gap: 1rem; padding: 0.75rem 0; border: 0; border-bottom: 1px solid var(--ps-line);
  background: none; color: inherit; text-align: left; cursor: pointer; }
.ps-menu__row b { display: block; font: 600 1.05rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-menu__row small { display: block; color: var(--ps-soft); font-size: 0.88rem; }
.ps-menu__icon { display: grid; place-items: center; flex: none; width: 2.6rem; height: 2.6rem; border-radius: 0.6rem; background: var(--color-bg-muted, #ebe2cb); }
.ps-menu__icon svg { width: 1.25rem; height: 1.25rem; }
.ps-menu__make { margin-top: 1.1rem; height: 3rem; border: 0; border-radius: 0.75rem; cursor: pointer;
  background: var(--color-accent, #b8410c); color: var(--color-on-accent, var(--color-bg, #fff)); font: 700 1.05rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-menu__fine { margin: 0.6rem 0 0; color: var(--ps-soft); font-size: 0.85rem; }

/* Add a picture: the sets as pills, the pieces in a grid, Draw it below. */
.ps-editor__pictures .ps-sheet__head { order: -2; }
.ps-sets { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.9rem 0 0.75rem; }
.ps-sets button { height: 2.3rem; padding: 0 0.9rem; border: 1px solid var(--ps-line-strong); border-radius: 1.15rem; background: none;
  color: inherit; cursor: pointer; font: 600 0.9rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-sets button[aria-pressed="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); border-color: transparent; }
.ps-editor__pictures [data-set-pick] { display: none; }
.ps-editor__pictures .ps-editor__group { order: 1; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.ps-editor__pictures .ps-editor__group[hidden] { display: none; }
.ps-editor__pictures [data-drawn]:not([hidden]) { margin-bottom: 0.5rem; }
.ps-editor__pictures .ps-editor__piece { width: auto; padding: 0.35rem 0.35rem 0.45rem; border: 1px solid var(--ps-line); border-radius: 0.75rem;
  background: var(--color-bg, #f4ede0); color: var(--ps-soft); font-size: 0.8rem; }
.ps-editor__pictures .ps-editor__piece img { height: 3.4rem; padding: 0.3rem; border-radius: 0.5rem; background: #f3e8d0; }
.ps-editor__pictures .ps-editor__draw { order: 2; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; margin-top: 1.1rem; padding: 0.9rem;
  border: 1px solid var(--ps-line-strong); border-radius: 0.9rem;
  background: linear-gradient(160deg, color-mix(in srgb, var(--color-accent, #b8410c) 10%, transparent), transparent 60%); }
.ps-draw__title { display: flex; align-items: baseline; justify-content: space-between; margin: 0; font: 700 1.1rem/1.2 var(--font-heading, Georgia, serif); }
.ps-draw__title small { font: 500 0.8rem/1.2 var(--font-sans, system-ui, sans-serif); color: var(--ps-soft); }
.ps-editor__pictures .ps-editor__draw input, .ps-editor__pictures .ps-editor__draw select, .ps-editor__access-ask input,
.ps-editor__writer textarea { width: 100%; order: 0; min-height: 2.9rem; padding: 0.6rem 0.75rem; border: 1px solid var(--ps-line-strong); border-radius: 0.65rem;
  background: var(--color-bg, #f4ede0); color: inherit; font: 500 1rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-editor__pictures .ps-editor__draw .ps-editor__toggle, .ps-editor__access-ask .ps-editor__toggle, .ps-editor__writer [data-writer-go] {
  height: 3rem; border: 0; border-radius: 0.75rem; background: var(--color-accent, #b8410c); color: var(--color-on-accent, var(--color-bg, #fff));
  font: 700 1rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-editor__pictures .ps-editor__access { order: 3; margin-top: 0.75rem; border: 1px solid var(--ps-line-strong); border-radius: 0.9rem; background: none; padding: 0.9rem; }
.ps-editor__access-ask { flex-direction: column; }
.ps-editor__writer .ps-editor__set { display: none; }
.ps-editor__writer { gap: 0.7rem; }
.ps-editor__writer [data-writer-undo] { height: 2.75rem; border-radius: 0.75rem; }

/* This screen: each kind a row with its picture and a tick. */
.ps-editor__effects .ps-sheet__head { display: none; }
.ps-screen__name { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; max-width: none; margin: 0 -1.1rem 0.25rem;
  padding: 0.25rem 0.6rem 0.7rem 1.1rem; border-bottom: 1px solid var(--ps-line); }
.ps-screen__name span { flex: 1 0 100%; }
.ps-screen__name strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-screen__name .ps-sheet__close { display: grid; margin-top: -1.2rem; }
.ps-screen__cards, .ps-editor__effects .ps-screen__cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; margin-top: 0.8rem; }
.ps-screen__card { grid-template: "pic name tick" auto "pic words tick" auto / 4rem minmax(0, 1fr) 1.9rem; column-gap: 0.75rem; align-items: center;
  padding: 0.55rem 0.75rem 0.55rem 0.5rem; border: 1px solid var(--ps-line); border-radius: 0.75rem; background: var(--color-bg, #f4ede0); }
.ps-screen__card::after { content: ""; grid-area: tick; width: 1.6rem; height: 1.6rem; border-radius: 50%; border: 1.5px solid var(--ps-line-strong); }
.ps-screen__card[aria-pressed="true"]::after { border-color: var(--color-accent, #b8410c);
  background: var(--color-accent, #b8410c) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M6 12.5l4 4 8-9' stroke='%230a0819' stroke-width='2.6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 70% no-repeat; }
.ps-screen__card[aria-pressed="true"] { background: var(--ps-accent-soft); }
.ps-screen__card[aria-pressed="true"] b::after { content: none; }
.ps-screen__card b { grid-area: name; font-size: 1.02rem; }
.ps-screen__card small { grid-area: words; font-size: 0.86rem; }
.ps-screen__pic { grid-area: pic; display: block; width: 4rem; height: 2.5rem; border-radius: 0.4rem; }
.ps-screen__views { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: 0.4rem; }
.ps-screen__views::before { content: "Look"; grid-column: 1 / -1; padding: 0.5rem 0; font: 600 0.72rem/1.2 var(--font-sans, system-ui, sans-serif);
  letter-spacing: 0.09em; text-transform: uppercase; color: var(--ps-soft); }
.ps-screen__views .ps-screen__card { display: block; height: 2.75rem; padding: 0; border: 1px solid var(--ps-line-strong); border-left-width: 0;
  border-radius: 0; background: none; text-align: center; }
.ps-screen__views .ps-screen__card:first-child { border-left-width: 1px; border-radius: 0.65rem 0 0 0.65rem; }
.ps-screen__views .ps-screen__card:last-child { border-radius: 0 0.65rem 0.65rem 0; }
.ps-screen__views .ps-screen__card::after, .ps-screen__views small, .ps-screen__views .ps-screen__pic { display: none; }
.ps-screen__views .ps-screen__card b { font-size: 0.95rem; }
.ps-screen__views .ps-screen__card[aria-pressed="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); }

/* This picture: its line's settings in plain controls. */
.ps-editor__frame .ps-editor__inspector { gap: 1rem; font-size: 0.9rem; }
.ps-insp__row > .ps-insp__label:first-child, .ps-insp__label--inline { flex-basis: 100%; margin-left: 0; }
/* Where on the left, its size on the right, as a phone has room for. */
.ps-insp__row:has(.ps-insp__places) { display: grid; grid-template: "where size" auto "places seg" auto / auto minmax(0, 1fr); gap: 0.5rem 1.1rem; align-items: start; }
.ps-insp__row:has(.ps-insp__places) > .ps-insp__label:first-child { grid-area: where; }
.ps-insp__row:has(.ps-insp__places) > .ps-insp__label--inline { grid-area: size; }
.ps-insp__row:has(.ps-insp__places) > .ps-insp__places { grid-area: places; }
.ps-insp__row:has(.ps-insp__places) > .ps-insp__seg { grid-area: seg; flex-wrap: wrap; }
.ps-insp__row:has(.ps-insp__places) .ps-insp__seg button { flex: 1 0 33%; border-bottom: 1px solid var(--ps-line); }
.ps-insp__depths { flex: 1; }
.ps-insp__depths button { width: auto; flex: 1; }
.ps-insp__hint { display: none; }
.ps-editor__inspector header img { width: 2.6rem; height: 2.6rem; padding: 0.25rem; border-radius: 0.6rem; background: #f3e8d0; }
.ps-insp__label { font-size: 0.72rem; letter-spacing: 0.09em; color: var(--ps-soft); }
.ps-insp__places { grid-template-columns: repeat(3, 2.1rem); gap: 4px; padding: 6px; border-radius: 0.75rem; background: #f3e8d0; }
.ps-insp__places button { width: 2.1rem; height: 1.5rem; border-radius: 5px; border: 1.5px solid rgb(29 22 38 / 0.22); }
.ps-insp__seg { flex: 1; border: 1px solid var(--ps-line-strong); border-radius: 0.6rem; overflow: hidden; }
.ps-insp__seg button { flex: 1; height: 2.4rem; border-right: 1px solid var(--ps-line); }
.ps-insp__depths button { height: calc(1.4rem + var(--step) * 0.4rem); border: 1px solid var(--ps-line-strong); border-radius: 0.4rem 0.4rem 0.2rem 0.2rem;
  background: var(--color-bg-muted, #ebe2cb); }
.ps-insp__depths button span { display: none; }
.ps-editor__inspector select, .ps-insp__press input { font-size: 1rem; height: 2.6rem; border: 1px solid var(--ps-line-strong); border-radius: 0.6rem;
  background: var(--color-bg, #f4ede0); }
.ps-editor__inspector select { flex: 1; min-width: 0; }
.ps-editor__inspector [data-insp-leave] { display: none; }
.ps-pills { display: flex; flex-wrap: wrap; gap: 0.4rem; flex-basis: 100%; }
.ps-pills button { height: 2.4rem; padding: 0 0.9rem; border: 1px solid var(--ps-line-strong); border-radius: 1.2rem; background: none; color: inherit;
  cursor: pointer; font: 600 0.9rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-pills button[aria-pressed="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); border-color: transparent; }
.ps-insp__press { display: inline-flex; align-items: center; height: 2.6rem; padding: 0 0 0 0.7rem; border: 1px solid var(--ps-line-strong);
  border-radius: 0.6rem; color: var(--ps-soft); white-space: nowrap; }
.ps-insp__press[hidden] { display: none; }
.ps-editor__inspector .ps-insp__press input { width: 1.8rem; height: auto; padding: 0; border: 0; background: none; text-align: center;
  font: 600 1rem/1 var(--font-mono, ui-monospace, monospace); color: var(--color-text, #18132a); -moz-appearance: textfield; appearance: textfield; }
.ps-insp__press input::-webkit-inner-spin-button, .ps-insp__press input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.ps-stepper { display: grid; place-items: center; width: 2.2rem; height: 100%; padding: 0; border: 0; background: none; color: var(--color-text, #18132a);
  cursor: pointer; font: 600 1.15rem/1 var(--font-sans, system-ui, sans-serif); }
.ps-insp__press { padding-left: 0.2rem; }
.ps-insp__remove { width: 100%; height: 2.75rem; border-radius: 0.75rem; border-width: 1px; }
.ps-editor__inspector footer { padding-top: 0.2rem; border-top: 0; }

/* Pictures later on a screen show faint until stepped to, and can be picked. */
.ps-editor__stage .paperstage.is-live .ps-actor.is-later img { pointer-events: auto; cursor: pointer; }
@media (min-width: 701px) {
  /* Side by side: the outline on the left, the stage on the right, the same screen in both. */
  .ps-editor__frame, .ps-editor__frame[data-mode] { position: relative;
    grid-template: "bar bar" auto "notice notice" auto "where head" auto "write watch" auto "write info" minmax(0, 1fr)
      / minmax(18rem, min(36rem, 38%)) minmax(0, 1fr); }
  .ps-editor__bar { gap: 0.6rem; height: 3.75rem; padding: 0 0.9rem 0 1.6rem; border-bottom: 1px solid var(--ps-line); }
  .ps-editor__home { margin: 0; }
  .ps-editor__bar .ps-editor__tools, .ps-editor__looks, .ps-editor__looks.is-open, .ps-editor__look-toggle { display: none; }
  .ps-editor__present { display: flex; align-items: center; gap: 0.45rem; height: 2.5rem; padding: 0 0.9rem; border: 1px solid var(--ps-line-strong);
    border-radius: 0.6rem; background: none; color: inherit; cursor: pointer; font: 600 0.95rem/1 var(--font-sans, system-ui, sans-serif); }
  .ps-editor__present:hover { background: var(--ps-sheet); }
  .ps-editor__present svg { width: 0.85rem; height: 0.85rem; }
  .ps-editor__bar .ps-editor__make { height: 2.5rem; padding: 0 1.1rem; border-radius: 0.6rem; }

  /* The outline: the screen being written above it. */
  .ps-where { height: 100%; min-height: 2.75rem; padding: 0 0.9rem 0 1.6rem; border-right: 1px solid var(--ps-line); }
  .ps-editor__write { border-right: 1px solid var(--ps-line); }

  /* The stage: its screen's name, the screen, then its steps, what stands on it, its note and every screen. */
  .ps-stagehead { padding: 0.9rem 2.5rem 0.75rem; }
  .ps-stagehead__screen { width: auto; min-width: min(100%, 26rem); max-width: 100%; }
  .ps-editor__watch { justify-self: start; width: min(calc(100% - 5rem), calc((100dvh - 26rem) * 16 / 9)); min-width: 18rem;
    aspect-ratio: 16 / 9; margin: 0 2.5rem; overflow: hidden; border-radius: 4px; box-shadow: 0 24px 50px -20px rgb(0 0 0 / 0.8); }
  .ps-editor .ps-editor__watch:not(:fullscreen) .ps-editor__stage .paperstage.is-live .ps-controls { display: none; }
  .ps-editor__watch:fullscreen { width: 100%; height: 100%; margin: 0; border-radius: 0; aspect-ratio: auto; background: #000; }
  .ps-editor__info { grid-area: info; display: grid; grid-template-columns: minmax(0, max-content) minmax(14rem, 1fr); gap: 0 2.2rem; align-content: start;
    min-height: 0; overflow: auto; padding: 0.9rem 2.5rem 1.5rem; }
  .ps-step { grid-column: 1 / -1; padding: 0; margin-bottom: 0.6rem; }
  .ps-step__add { width: 2.75rem; height: 2.75rem; }
  .ps-step__add svg { width: 1.3rem; height: 1.3rem; }
  .ps-stage__part, .ps-editor__info .ps-editor__onstage { padding: 0 0 1rem; }
  .ps-editor__info .ps-editor__onstage { grid-area: auto; grid-column: 1; min-width: 0; max-width: 34rem; }
  .ps-stage__note, .ps-stage__details { grid-column: 2; }
  .ps-stage__part:last-child { grid-column: 1 / -1; }
  .ps-editor__info .ps-editor__onstage ul { margin: 0; padding: 0; flex-wrap: wrap; overflow: visible; }
  .ps-film { margin: 0; padding: 0.15rem 0.15rem 0.4rem; }
  .ps-film button { width: 7.5rem; }

  /* Popovers: each panel opens beside what opened it, set where the script measures. */
  .ps-editor__frame :is(${SHEET_PANELS}) { grid-area: auto; position: absolute; z-index: 31; left: var(--ps-pop-x, 50%); top: var(--ps-pop-y, 5rem);
    width: 23rem; max-height: calc(100% - 5.5rem); margin: 0; overflow: hidden auto; overscroll-behavior: contain;
    display: flex; flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 0; padding: 0.9rem 1.1rem 1.1rem;
    background: var(--ps-sheet); border: 1px solid var(--ps-line-strong); border-radius: 1rem; box-shadow: 0 30px 60px -12px rgb(0 0 0 / 0.75);
    animation: ps-pop 0.18s ease-out; }
  .ps-editor__frame .ps-editor__pictures[data-pictures] { width: 27rem; }
  .ps-editor__frame .ps-editor__menu[data-menu] { width: 25rem; }
  .ps-editor__frame .ps-editor__inspector { gap: 0.8rem; }
  .ps-editor__frame :is(.ps-editor__pictures, .ps-editor__menu, .ps-editor__inspector)[hidden] { display: none; }
  .ps-editor__frame :is(${SHEET_PANELS}) > * { flex: none; min-width: 0; }
  .ps-sheet__head, .ps-editor__inspector header, .ps-screen__name { padding-top: 0; }
  @keyframes ps-pop { from { opacity: 0; transform: scale(0.97); } }
  .ps-editor__scrim { position: absolute; inset: 0; z-index: 30; background: rgb(5 4 15 / 0.2); }
  .ps-editor__frame.has-sheet .ps-editor__scrim { display: block; }
}
.ps-editor__frame .ps-editor__writer { gap: 0.7rem; }
`;

/**
 * The script that runs the modes inside the editor's own, after the
 * inspector, the strip and the Screen panel: it uses their outline field,
 * stage, picking and sheets.
 */
export const MODES_SCRIPT: string = String.raw`
${MODES_LOGIC}
  const narrow = window.matchMedia?.("(max-width: 700px)");
  const onPhone = () => narrow?.matches ?? false;
  const mode = () => form.dataset.mode;
  // A wide screen shows the stage beside the outline; a phone, in Stage.
  const stageShown = () => !onPhone() || mode() === "stage";
  const player = () => window.paperstage;
  const talk = form.querySelector("[data-talk]");
  const talkEyebrow = form.querySelector("[data-talk-eyebrow]");
  const where = form.querySelector("[data-where]");
  const whereNum = form.querySelector("[data-where-num]");
  const whereName = form.querySelector("[data-where-name]");
  const stageScreen = form.querySelector("[data-stage-screen]");
  const stageNum = form.querySelector("[data-stage-num]");
  const stageName = form.querySelector("[data-stage-name]");
  const stageKind = form.querySelector("[data-stage-kind]");
  const stepLabel = form.querySelector("[data-step-label]");
  const stepGo = form.querySelector("[data-step-go]");
  const addPicture = form.querySelector("[data-add-picture]");
  const noteBox = form.querySelector("[data-stage-note]");
  const noteText = form.querySelector("[data-stage-note-text]");
  const film = form.querySelector("[data-film]");
  const detailsBox = form.querySelector("[data-stage-details]");
  const detailsList = form.querySelector("[data-details]");
  // The detail open on stage, if one is.
  let detailOpen = null;
  const menu = form.querySelector("[data-menu]");
  const menuToggle = form.querySelector("[data-menu-toggle]");
  const scrim = form.querySelector("[data-scrim]");
  const code = form.querySelector(".ps-editor__code");
  const KIND_NAMES = { claim: "Plain", context: "Sets the scene", counter: "Two sides" };
  const playIcon = stepGo?.innerHTML ?? "";
  const replayIcon = ${JSON.stringify(ICONS.replay)};
  // The step shown on the stage's screen, counted from its first.
  let press = 0;
  // Where the writer was when they went to the stage.
  let writeCaret = null;
  const current = () => screenAt(text.value, here()).screen;
  const labelOf = (screen) => {
    const label = player()?.screens?.[screen]?.label;
    if (label) return label;
    return screen === 0 ? talkTitle() : screenSettings(text.value, screenHome(text.value, screen)).label;
  };
  const talkTitle = () => {
    const front = FRONT.exec(text.value);
    const named = front && /^title:\s*["']?(.+?)["']?\s*$/m.exec(front[1]);
    if (named) return named[1];
    const heading = /^#[ \t]+(.+)$/m.exec(text.value);
    return heading ? heading[1].trim() : "";
  };

  // Sheets: on a phone every panel rises from the bottom, one at a time.
  const panels = [...drawers.map(([, panel]) => panel), menu].filter(Boolean);
  const toggles = new Map(drawers.map(([button, panel]) => [panel, button]));
  toggles.set(effects, stageScreen);
  toggles.set(drawer, addPicture);
  toggles.set(menu, menuToggle);
  const isOpen = (panel) => (panel === menu ? !menu.hidden : shown(panel));
  // On a wide screen a panel opens beside what opened it: a picture beside
  // itself on the stage, else beside its chip; a panel below or beside its button.
  const anchorOf = (panel) => {
    if (panel === inspector) {
      const actor = stage.querySelector(".ps-actor.is-picked img");
      const box = actor?.getBoundingClientRect();
      if (box && box.width > 0) return actor;
      return form.querySelector(".ps-editor__onstage li.is-picked") ?? watch;
    }
    if (panel === effects) return stageScreen;
    if (panel === drawer) return addPicture;
    return menuToggle;
  };
  const placePopover = (panel) => {
    if (onPhone() || !panel || !isOpen(panel)) return;
    const anchor = anchorOf(panel);
    if (!anchor) return;
    const frame = form.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const box = { x: a.left - frame.left, y: a.top - frame.top, w: a.width, h: a.height };
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const gap = 14;
    let x;
    let y;
    if (panel === effects) {
      // Beside the stage, over the outline, so the stage shows what a tap does.
      x = box.x - gap - width;
      y = box.y;
    } else if (panel === menu || panel === writer) {
      x = box.x + box.w - width;
      y = box.y + box.h + gap;
    } else {
      x = box.x + box.w + gap + width < frame.width - 12 ? box.x + box.w + gap : box.x - gap - width;
      y = box.y + box.h / 2 - height / 2;
    }
    x = Math.max(12, Math.min(x, frame.width - width - 12));
    y = Math.max(64, Math.min(y, frame.height - height - 16));
    panel.style.setProperty("--ps-pop-x", Math.round(x) + "px");
    panel.style.setProperty("--ps-pop-y", Math.round(y) + "px");
  };
  const placeAll = () => {
    for (const panel of panels) placePopover(panel);
    if (inspector && !inspector.hidden) placePopover(inspector);
  };
  window.addEventListener("resize", placeAll);
  const syncSheets = () => {
    const open = panels.some(isOpen);
    const picture = onPhone() && mode() === "stage" && inspector && !inspector.hidden;
    form.classList.toggle("has-sheet", open || picture);
    form.classList.toggle("is-light", !open && picture);
    // The Screen sheet leaves the stage in sight, to show what it changes.
    const watching = Boolean(effects) && isOpen(effects);
    form.classList.toggle("is-watching", watching);
    if (watching && onPhone() && watch)
      form.style.setProperty("--ps-stage-bottom", Math.round(watch.getBoundingClientRect().bottom - form.getBoundingClientRect().top) + "px");
    placeAll();
    for (const panel of panels) {
      const button = toggles.get(panel);
      if (button) button.setAttribute("aria-expanded", String(isOpen(panel)));
    }
    if (drawers.length) for (const [button, panel] of drawers) button.setAttribute("aria-expanded", String(isOpen(panel)));
    if (stageScreen) stageScreen.setAttribute("aria-expanded", String(effects ? isOpen(effects) : false));
    if (addPicture) addPicture.setAttribute("aria-expanded", String(drawer ? isOpen(drawer) : false));
  };
  const closePicture = () => {
    if (!picked) return;
    inspector.querySelector("[data-insp-close]")?.click();
  };
  const closeSheets = () => {
    for (const panel of panels) {
      if (panel === menu) menu.hidden = true;
      else show(panel, false);
    }
    syncSheets();
  };
  const openSheet = (panel) => {
    if (!panel) return;
    const open = isOpen(panel);
    closeSheets();
    if (open) return;
    closePicture();
    if (panel === menu) menu.hidden = false;
    else show(panel, true);
    if (panel === effects) {
      sayScreen("");
      fillScreen();
    }
    panel.scrollTop = 0;
    syncSheets();
  };
  for (const [button] of drawers) button.addEventListener("click", syncSheets);
  menuToggle?.addEventListener("click", () => openSheet(menu));
  stageScreen?.addEventListener("click", () => openSheet(effects));
  addPicture?.addEventListener("click", () => openSheet(drawer));
  scrim?.addEventListener("click", () => {
    closeSheets();
    closePicture();
  });
  form.addEventListener("click", (event) => {
    const close = event.target.closest && event.target.closest("[data-sheet-close]");
    if (!close) return;
    closeSheets();
  });
  // The stage stays in sight above a picture's sheet.
  const measureStage = () => {
    if (!watch) return;
    const top = form.getBoundingClientRect().top;
    form.style.setProperty("--ps-stage-bottom", Math.round(watch.getBoundingClientRect().bottom - top) + "px");
  };
  afterInspect.push(() => {
    if (onPhone() && mode() === "stage" && picked) measureStage();
    syncSheets();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !(form.classList.contains("has-sheet") || picked)) return;
    closeSheets();
    closePicture();
  });
  // A closed picture leaves the caret on its screen, so it does not open again.
  inspector?.addEventListener("click", (event) => {
    if (!event.target.closest("[data-insp-close]")) return;
    // Beside the outline a picture closed while writing its line stays where the writer is.
    if (onPhone() ? mode() !== "stage" : document.activeElement === text) return;
    placeCaret(screenHome(text.value, current()));
    syncSheets();
  });

  // On a phone, when a picture leaves is a row of pills, and a press is
  // stepped with − and +: each stands for the field the inspector reads.
  const leave = inspector?.querySelector("[data-insp-leave]");
  const leavePills = document.createElement("div");
  leavePills.className = "ps-pills";
  if (leave) {
    for (const option of leave.options) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.dataset.leavePill = option.value;
      pill.textContent = option.textContent;
      leavePills.append(pill);
    }
    leave.after(leavePills);
    leavePills.addEventListener("click", (event) => {
      const pill = event.target.closest("[data-leave-pill]");
      if (!pill) return;
      leave.value = pill.dataset.leavePill;
      leave.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  inspector?.querySelectorAll('input[type="number"]').forEach((field) => {
    const step = (by, sign) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ps-stepper";
      button.textContent = sign;
      button.setAttribute("aria-label", by < 0 ? "One press earlier" : "One press later");
      button.addEventListener("click", () => {
        const low = Number(field.min) || 0;
        const high = Number(field.max) || 20;
        field.value = String(Math.max(low, Math.min(high, (Number(field.value) || 0) + by)));
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      return button;
    };
    field.before(step(-1, "−"));
    field.after(step(1, "+"));
  });
  afterInspect.push(() => {
    if (!leave) return;
    leavePills.querySelectorAll("[data-leave-pill]").forEach((pill) => pill.setAttribute("aria-pressed", String(pill.dataset.leavePill === leave.value)));
  });

  // The sets as pills on a phone, each standing for an option of the picker.
  const pills = drawer?.querySelector("[data-set-pills]");
  const fillPills = () => {
    if (!pills || !setPick) return;
    pills.replaceChildren(
      ...[...setPick.options].map((option) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.textContent = option.textContent;
        pill.dataset.set = option.value;
        pill.setAttribute("aria-pressed", String(option.value === setPick.value));
        return pill;
      }),
    );
  };
  pills?.addEventListener("click", (event) => {
    const pill = event.target.closest("button[data-set]");
    if (!pill || !setPick) return;
    setPick.value = pill.dataset.set;
    setPick.dispatchEvent(new Event("change"));
    fillPills();
  });
  if (setPick) new MutationObserver(fillPills).observe(setPick, { childList: true });
  fillPills();

  // The Write strip and the Stage header name the screen both modes are on.
  const fillNames = () => {
    const screen = current();
    const label = labelOf(screen);
    const title = talkTitle();
    if (talk) talk.textContent = title;
    if (talkEyebrow) talkEyebrow.textContent = title;
    if (whereNum) whereNum.textContent = screenNumber(screen);
    if (whereName) whereName.textContent = label;
    if (stageNum) stageNum.textContent = screenNumber(screen);
    if (stageName) stageName.textContent = label;
    if (stageKind) {
      const role = screenSettings(text.value, here()).attrs.role;
      stageKind.textContent = screen === 0 ? "Opening" : KIND_NAMES[typeof role === "string" ? role : "claim"] ?? "";
    }
    const kicker = effects?.querySelector(".ps-screen__name span");
    if (kicker) kicker.textContent = screen === 0 ? "The opening · 00" : "This screen · " + screenNumber(screen);
    const add = drawer?.querySelector("[data-add-eyebrow]");
    if (add) add.textContent = "Screen " + screenNumber(screen);
  };
  // How it looks, on the menu's tiles and swatches.
  const PAPER_NAMES = { "": "The stage's own", cream: "Cream", white: "White", kraft: "Kraft", black: "Black", indigo: "Indigo" };
  const fillLooks = () => {
    const look = named();
    const paper = namedPaper();
    menu?.querySelectorAll("[data-stage-tile]").forEach((tile) => tile.setAttribute("aria-pressed", String(tile.dataset.stageTile === look)));
    menu?.querySelectorAll("[data-paper-swatch]").forEach((swatch) => swatch.setAttribute("aria-pressed", String(swatch.dataset.paperSwatch === paper)));
    const name = menu?.querySelector("[data-paper-name]");
    if (name) name.textContent = PAPER_NAMES[paper] ?? paper;
  };
  menu?.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-stage-tile]");
    const swatch = event.target.closest("[data-paper-swatch]");
    if (tile && pick) {
      pick.value = tile.dataset.stageTile;
      pick.dispatchEvent(new Event("change"));
    } else if (swatch && paperPick) {
      paperPick.value = swatch.dataset.paperSwatch;
      paperPick.dispatchEvent(new Event("change"));
    } else if (event.target.closest("[data-menu-write]")) {
      openSheet(writer);
      writer?.querySelector("textarea")?.focus();
    } else if (event.target.closest("[data-menu-present]")) {
      closeSheets();
      player()?.openPresenter?.();
    } else if (event.target.closest("[data-menu-pdf]")) {
      closeSheets();
      player()?.savePdf?.();
    } else return;
    fillLooks();
  });

  // Stage: the screen at one of its steps, the later pictures faint.
  const stepsOf = (screen) => {
    const steps = player()?.steps ?? [];
    const out = [];
    steps.forEach((step, i) => {
      if (step.s === screen && step.recall === undefined) out.push(i);
    });
    return out;
  };
  const ghost = (steps) => {
    const p = player();
    if (!p?.layers) return;
    const at = p.position;
    const last = steps[steps.length - 1] ?? at;
    const face = p.step?.face ?? 0;
    for (const layer of p.layers) {
      if (layer.kind !== "actor" || !layer.node || !layer.body) continue;
      const later = layer.on > at && layer.on <= last && layer.face === face;
      layer.node.classList.toggle("is-later", later);
      if (later) layer.body.animate([{ transform: "none", visibility: "visible", opacity: 0.35 }], { duration: 0, fill: "forwards" });
    }
  };
  const fillFilm = () => {
    const p = player();
    if (!film || !p?.screens) return;
    const look = named();
    const poster = menu?.querySelector('[data-stage-tile="' + look + '"] .ps-poster') ?? menu?.querySelector(".ps-poster");
    const screens = p.screens.map((screen, i) => [i, screen]).filter(([, screen]) => screen.arrival !== undefined);
    const key = JSON.stringify([look, screens.map(([i]) => [i, labelOf(i)])]);
    if (film.dataset.key !== key) {
      film.dataset.key = key;
      film.replaceChildren(
        ...screens.map(([i]) => {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.filmScreen = String(i);
          const mini = document.createElement("span");
          mini.className = "ps-film__mini";
          if (poster) {
            const copy = poster.cloneNode(true);
            const words = copy.querySelector(".ps-poster__title");
            if (words) words.textContent = labelOf(i);
            mini.append(copy);
          }
          const name = document.createElement("span");
          name.className = "ps-film__name";
          const number = document.createElement("b");
          number.textContent = screenNumber(i);
          name.append(number, labelOf(i));
          button.append(mini, name);
          return button;
        }),
      );
    }
    const screen = current();
    film.querySelectorAll("[data-film-screen]").forEach((button) => {
      const on = Number(button.dataset.filmScreen) === screen;
      button.setAttribute("aria-current", String(on));
      if (on && mode() === "stage") button.scrollIntoView({ block: "nearest", inline: "center" });
    });
  };
  const fillNote = () => {
    if (!noteBox || !noteText) return;
    const notes = player()?.screens?.[current()]?.node?.querySelector(":scope > .ps-notes");
    const said = notes ? notes.textContent.replace(/\s+/g, " ").trim() : "";
    noteText.textContent = said;
    noteBox.hidden = said === "";
  };
  // The details behind the screen, each opened on stage from here.
  const fillDetails = () => {
    if (!detailsBox || !detailsList) return;
    const list = player()?.screens?.[current()]?.details ?? [];
    detailsBox.hidden = list.length === 0;
    detailsList.replaceChildren(
      ...list.map((detail, d) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.detail = String(d);
        button.setAttribute("aria-pressed", String(detailOpen === d));
        button.textContent = detail.label || "More";
        return button;
      }),
    );
  };
  detailsList?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-detail]");
    const p = player();
    if (!button || !p) return;
    const d = Number(button.dataset.detail);
    if (detailOpen === d) {
      detailOpen = null;
      p.closeOverlays?.();
    } else {
      detailOpen = d;
      p.openDetail?.(d);
    }
    fillDetails();
  });
  const showStage = (animate) => {
    fillNames();
    const p = player();
    if (!stageShown() || !p?.steps) return;
    let screen = current();
    let steps = stepsOf(screen);
    if (steps.length === 0) {
      // An opening with nothing on it plays no step: the first screen that does.
      const first = p.screens.findIndex((one) => one.arrival !== undefined);
      if (first < 0) return;
      placeCaret(screenHome(text.value, first));
      screen = first;
      steps = stepsOf(first);
      fillNames();
    }
    press = Math.max(0, Math.min(press, steps.length - 1));
    if (detailOpen !== null && detailOpen >= (p.screens[screen]?.details?.length ?? 0)) detailOpen = null;
    if (p.position !== steps[press] || p.detail !== detailOpen) {
      p.go(steps[press], { animate: Boolean(animate) });
      if (detailOpen !== null) p.openDetail?.(detailOpen);
    }
    ghost(steps);
    if (stepLabel) stepLabel.innerHTML = "Step <b>" + (press + 1) + "</b> of " + steps.length;
    if (stepGo) {
      const last = press >= steps.length - 1;
      stepGo.disabled = steps.length < 2;
      stepGo.innerHTML = last && steps.length > 1 ? replayIcon : playIcon;
      stepGo.setAttribute("aria-label", last ? "From the first step" : "Next step");
    }
    fillNote();
    fillDetails();
    fillFilm();
  };
  // Beside the outline the stage follows the caret: its step is the one the
  // stage was taken to.
  const pressShown = () => {
    if (onPhone()) return;
    const at = stepsOf(current()).indexOf(player()?.position ?? -1);
    if (at >= 0) press = at;
    detailOpen = player()?.detail ?? null;
  };
  afterPlay.push(() => {
    fillLooks();
    pressShown();
    showStage(false);
  });
  afterInspect.push(() => {
    if (onPhone()) return;
    pressShown();
    showStage(false);
  });
  stepGo?.addEventListener("click", () => {
    detailOpen = null;
    const steps = stepsOf(current());
    if (press >= steps.length - 1) {
      press = 0;
      showStage(false);
    } else {
      press += 1;
      showStage(true);
    }
  });
  const goTo = (screen) => {
    closeSheets();
    closePicture();
    placeCaret(screenHome(text.value, screen));
    press = 0;
    detailOpen = null;
    showStage(false);
    afterInspect.forEach((run) => run());
    // Beside the stage the outline shows the screen gone to.
    if (!onPhone()) reveal(screenHome(text.value, screen));
  };
  const goBy = (delta) => {
    const list = (player()?.screens ?? []).map((one, i) => (one.arrival !== undefined ? i : -1)).filter((i) => i >= 0);
    const next = list[list.indexOf(current()) + delta];
    if (next !== undefined) goTo(next);
  };
  // A Screen setting shown at once: the stage plays the step it changes,
  // then comes back to where the writer was. A look tilts the scenery.
  const screenSay = effects?.querySelector("[data-screen-say]");
  let showing = [];
  const sayScreen = (words) => {
    if (!screenSay) return;
    screenSay.textContent = words;
    screenSay.hidden = words === "";
  };
  const stopShowing = () => {
    showing.forEach(clearTimeout);
    showing = [];
  };
  const playStep = (from, to, words) => {
    const p = player();
    stopShowing();
    sayScreen(words);
    p.go(from, { animate: false });
    showing.push(setTimeout(() => player() === p && p.go(to, { animate: true }), 450));
    showing.push(setTimeout(() => {
      if (player() !== p) return;
      sayScreen("");
      p.go(stepsOf(current())[press] ?? from, { animate: false });
      showStage(false);
    }, 3400));
  };
  screenSet.push((button, was) => {
    const p = player();
    const screen = current();
    const steps = stepsOf(screen);
    if (!p?.steps || !steps.length) return;
    stopShowing();
    sayScreen("");
    const view = button.dataset.screenView;
    if (view) {
      const now = p.screens?.[screen]?.viewIs ?? "level";
      if (!p.hasViews || !p.setView || was === now) return;
      p.setView(was, false);
      requestAnimationFrame(() => requestAnimationFrame(() => player() === p && p.setView(now, true)));
      return;
    }
    const all = p.steps;
    if (button.hasAttribute("data-screen-clear")) {
      const before = steps[0] - 1;
      if (before < 0 || all[before].s === screen) return sayScreen("No screen comes before this one, so there is nothing to clear.");
      const on = button.getAttribute("aria-pressed") !== "true";
      return playStep(before, steps[0], on ? "Coming in. What was kept goes." : "Coming in. What was kept stays.");
    }
    const kind = button.dataset.screenKind;
    if (kind === "counter") {
      const back = steps.find((i) => all[i].face === 1);
      const front = steps.filter((i) => all[i].face === 0).pop();
      if (back === undefined || front === undefined) return;
      return playStep(front, back, "Turning it over.");
    }
    if (!kind) return;
    const last = steps[steps.length - 1];
    const next = all.findIndex((step, i) => i > last && step.s !== screen && step.recall === undefined);
    if (next < 0) return sayScreen("No screen after this one yet. Add one to see what stays.");
    playStep(last, next, kind === "context" ? "On to the next screen. Its pictures stay." : "On to the next screen. Its pictures go.");
  });
  film?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-film-screen]");
    if (button) goTo(Number(button.dataset.filmScreen));
  });

  // Write: the outline, the line from the stage marked until it is touched.
  const hit = form.querySelector("[data-hit]");
  // The field the writer sees, and a place in it: the words alone while the
  // stage directions are hidden.
  const fieldNow = () => (wordsOn ? wordsField : text);
  const placeIn = (at) => (wordsOn ? toWords(text.value, at) : at);
  const measure = (at) => {
    const field = fieldNow();
    const mirror = document.createElement("div");
    const style = getComputedStyle(field);
    for (const name of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingLeft", "paddingRight", "tabSize"])
      mirror.style[name] = style[name];
    mirror.style.position = "absolute";
    mirror.style.visibility = "hidden";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.overflowWrap = "break-word";
    mirror.style.boxSizing = "border-box";
    mirror.style.width = field.clientWidth + "px";
    mirror.textContent = field.value.slice(0, at) + "\u200b";
    document.body.append(mirror);
    const bottom = mirror.scrollHeight;
    mirror.remove();
    return { bottom, line: parseFloat(style.lineHeight) || 24 };
  };
  let hitAt = null;
  const placeHit = () => {
    if (!hit || hitAt === null) return;
    const field = fieldNow();
    const at = placeIn(hitAt);
    const start = field.value.lastIndexOf("\n", at - 1) + 1;
    const newline = field.value.indexOf("\n", at);
    const end = newline === -1 ? field.value.length : newline;
    const first = measure(start);
    const top = first.bottom - first.line;
    const bottom = measure(end).bottom;
    hit.style.top = top - field.scrollTop + "px";
    hit.style.height = bottom - top + "px";
    hit.hidden = false;
  };
  const clearHit = () => {
    hitAt = null;
    if (hit) hit.hidden = true;
  };
  text.addEventListener("scroll", placeHit);
  text.addEventListener("focus", clearHit);
  text.addEventListener("input", clearHit);

  const setMode = (next) => {
    form.dataset.mode = next;
    form.querySelectorAll(".ps-modes [data-mode-to]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.dataset.modeTo === next)),
    );
  };
  const toStage = () => {
    if (mode() === "stage") return;
    writeCaret = here();
    clearHit();
    if (typingIn()) document.activeElement.blur();
    closeSheets();
    setMode("stage");
    // A caret on a picture's line would open its sheet: the stage opens on the screen.
    if (actorAt(text.value, here())) placeCaret(screenHome(text.value, current()));
    press = 0;
    detailOpen = null;
    inspect();
    showStage(false);
  };
  const toWrite = (at, mark) => {
    const screen = current();
    closeSheets();
    closePicture();
    setMode("write");
    const back = writeCaret !== null && screenAt(text.value, writeCaret).screen === screen ? writeCaret : screenHome(text.value, screen);
    const target = at ?? back;
    placeCaret(target);
    fillNames();
    requestAnimationFrame(() => {
      reveal(target);
      if (mark) {
        hitAt = target;
        placeHit();
      } else clearHit();
    });
  };
  form.addEventListener("click", (event) => {
    const button = event.target.closest && event.target.closest("[data-mode-to]");
    if (!button) return;
    if (button.dataset.modeTo === "stage") toStage();
    else if (mode() !== "write") toWrite(null, false);
  });

  // On the stage a swipe goes to the next or previous screen; a tap on its
  // words writes them. A picture is picked as before.
  let swipe = null;
  // The words tapped: written once the tap's click has landed, so it never
  // lands on the outline and brings the keyboard up.
  let tapped = null;
  const onStage = (event) =>
    stageShown() && !document.fullscreenElement && !(event.target.closest && event.target.closest(".ps-actor img, button, a, summary"));
  watch?.addEventListener("pointerdown", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    swipe = { x: event.clientX, y: event.clientY };
  }, true);
  watch?.addEventListener("pointerup", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    if (!swipe) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return goBy(dx < 0 ? 1 : -1);
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 10) return;
    tapped = "";
    const block = event.target.closest && event.target.closest("h1, h2, h3, h4, p, li, blockquote, figcaption, td, th");
    if (!block || !stage.contains(block) || block.closest(".ps-notes")) return;
    tapped = block.textContent || "";
  }, true);
  watch?.addEventListener("click", (event) => {
    if (!onStage(event)) return;
    event.stopPropagation();
    if (tapped === null) return;
    const words = tapped;
    tapped = null;
    if (picked) return closePicture();
    if (words !== "") toWrite(wordsAt(text.value, current(), words), true);
  }, true);

  // While the keyboard is up, only the outline shows, the caret's line in it.
  const keepCaret = () => {
    if (!typingIn()) return;
    const field = fieldNow();
    const box = measure(field.selectionStart);
    const top = box.bottom - box.line;
    if (top < field.scrollTop || box.bottom > field.scrollTop + field.clientHeight)
      field.scrollTop = Math.max(0, box.bottom - field.clientHeight / 2);
  };
  const typing = () => {
    const up = onPhone() && mode() === "write" && typingIn() && Boolean(viewport) && viewport.height < window.innerHeight - 120;
    if (form.classList.contains("is-typing") === up) return;
    form.classList.toggle("is-typing", up);
    requestAnimationFrame(keepCaret);
  };
  viewport?.addEventListener("resize", typing);
  text.addEventListener("focus", () => setTimeout(typing, 300));
  text.addEventListener("blur", typing);
  // Writing in Write follows the caret into its screen.
  document.addEventListener("selectionchange", () => {
    if (typingIn() && mode() === "write") fillNames();
  });
  // A form sent from the stage with no outline shows the outline to fill.
  form.addEventListener("invalid", () => {
    if (mode() === "stage") toWrite(null, false);
  }, true);
  // Present: the stage takes the whole screen, and plays from where it is.
  const present = form.querySelector("[data-present]");
  present?.addEventListener("click", () => {
    closeSheets();
    closePicture();
    if (!watch?.requestFullscreen) return player()?.setMode?.("present");
    watch.requestFullscreen().then(() => player()?.setMode?.("present")).catch(() => {});
  });
  // The stage's own keys, and presenting, move it without the editor: the
  // editor then takes up the screen and step the stage stands at.
  const followPlayer = () => {
    const p = player();
    const step = p?.steps?.[p.position];
    if (!step || !stageShown() || document.fullscreenElement) return;
    if (step.s !== current()) {
      placeCaret(screenHome(text.value, step.s));
      if (!onPhone()) reveal(screenHome(text.value, step.s));
    }
    const at = stepsOf(step.s).indexOf(p.position);
    if (at >= 0) press = at;
    detailOpen = p.detail ?? null;
    showStage(false);
    afterInspect.forEach((run) => run());
  };
  const STAGE_KEYS = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", " ", "PageDown", "PageUp", "Home", "End"];
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || "")) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (STAGE_KEYS.includes(event.key) || /^[0-9]$/.test(event.key)) setTimeout(followPlayer, 0);
  });
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement) return;
    if (player()?.mode === "present") player().setMode?.("reading");
    followPlayer();
  });
  // A screen with a detail already has one: its card goes to it.
  effects?.addEventListener("click", (event) => {
    const card = event.target.closest && event.target.closest("[data-screen-detail]");
    if (!card || card.getAttribute("aria-pressed") !== "true") return;
    event.stopPropagation();
    const bounds = screenBounds(text.value, current());
    const first = bounds && headings(text.value).find((h) => h.level === 3 && h.at > bounds.start && h.at < bounds.end);
    if (first) toWrite(first.at, true);
  }, true);
  narrow?.addEventListener?.("change", () => {
    closeSheets();
    showStage(false);
  });
  setMode("write");
  fillLooks();
  fillNames();
`;
