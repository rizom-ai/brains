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
import { MINE_PATH, PASTE_LIFETIME_DAYS } from "./state";
import { layerStrip, lensTools } from "./stage-tools";
import { GALLERY_PATH, TUTORIAL_PATH } from "./paper";

/**
 * Write and Stage: on a phone the editor is two modes on the same screen of
 * the talk. Write is the outline; Stage is the screen, changed by touching
 * it. The switch sits at the bottom; what prepares the paperstage waits
 * behind ⋯. A wide screen shows the two side by side, its sheets opening as
 * popovers beside what opened them.
 */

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
  stages: PAPERSTAGE_STAGES.filter((stage) => stageFamily(stage) === family),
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

/** A stage's name where it is picked: Site plays in the site's own colors. */
export const stageLabel = (stage: string): string =>
  stage === "site" ? "Your site's colors" : title(stage);

/** The icons the modes use, drawn in the text's color. */
export const ICONS = {
  help: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="12" cy="17.2" r="1.1" fill="currentColor"/></svg>`,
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
  video: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16 10l5-3v10l-5-3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none"/></svg>`,
} as const;

/** A sheet's close button: on a phone each panel is a sheet that closes. */
export const sheetClose = (): string =>
  `<button type="button" class="ps-sheet__close" data-sheet-close aria-label="Close">${ICONS.close}</button>`;

/** The editor's own actions in the bar: Play, and the ⋯ that opens the menu. */
export function barExtras(play: string): string {
  return `${play}<button type="button" class="ps-icon ps-editor__more" data-menu-toggle aria-expanded="false" aria-controls="ps-editor-menu" aria-label="More">${ICONS.more}</button>`;
}

/** Write's strip: the screen being written, and the stage directions hidden or shown. */
export function whereStrip(): string {
  return `<div class="ps-where" data-where><span class="ps-num" data-where-num></span><span class="ps-where__name" data-where-name></span>${directionsToggle()}</div>`;
}

/** Stage's header: the screen's name and what it does, which opens the Screen sheet. */
export function stageHead(): string {
  return `<div class="ps-stagehead"><button type="button" class="ps-stagehead__screen" data-stage-screen aria-controls="ps-editor-effects" aria-expanded="false"><span class="ps-num" data-stage-num></span><span class="ps-stagehead__name" data-stage-name></span><span class="ps-stagehead__kind" data-stage-kind></span>${ICONS.down}</button>${lensTools()}</div>`;
}

/**
 * Under the stage: the screen's steps with the + beside them, what stands on
 * it, its note, and every screen to go to.
 */
export function stageInfo(onStage: string): string {
  const step = `<div class="ps-step"><button type="button" data-undo-move hidden>Undo move</button><span class="ps-step__label" data-step-label>Step <b>1</b> of 1</span><button type="button" class="ps-step__go" data-step-go aria-label="Next step">${ICONS.play}</button><button type="button" class="ps-step__add" data-add-picture aria-controls="ps-cues" aria-haspopup="dialog" aria-expanded="false" aria-label="Add to your talk">${ICONS.plus}</button></div>`;
  const note = `<div class="ps-stage__part ps-stage__note" data-stage-note hidden><p class="ps-stage__label">Your note</p><p class="ps-stage__said" data-stage-note-text></p></div>`;
  const details = `<div class="ps-stage__part ps-stage__details" data-stage-details hidden><p class="ps-stage__label">Behind this screen</p><div class="ps-details" data-details></div></div>`;
  const film = `<details class="ps-stage__part ps-stage__screens" open><summary>Screens</summary><div class="ps-film" data-film></div></details>`;
  return `<section class="ps-editor__info" data-stage-info aria-label="This screen">${step}${layerStrip()}${onStage}${note}${details}${film}</section>`;
}

/** The switch at the bottom of a phone. */
export function modeSwitch(): string {
  return `<div class="ps-modes"><div class="ps-modes__track" role="radiogroup" aria-label="Write or stage"><button type="button" role="radio" data-mode-to="write" aria-checked="true" tabindex="0">${ICONS.write}<span>Write</span></button><button type="button" role="radio" data-mode-to="stage" aria-checked="false" tabindex="-1">${ICONS.stage}<span>Stage</span></button></div><span class="ps-draft-state" data-draft-state role="status"></span></div>`;
}

/**
 * What ⋯ opens: on a phone Gallery and My paperstages first, as the bar has
 * them on a wide screen; then how the talk looks, Write it, presenting and
 * PDF; and on a phone the share action last, as in the bar.
 */
export function menuSheet(submitLabel: string): string {
  // A row per family, its stages as pills. Each keeps its poster, hidden,
  // for the screens' miniatures.
  const tiles = STAGE_GROUPS.map(
    ({ family, stages }) =>
      `<span class="ps-menu__family">${FAMILY_NAMES[family]}</span><div class="ps-menu__pills">${stages
        .map(
          (stage) =>
            `<button type="button" class="ps-menu__stage" data-stage-tile="${stage}" aria-pressed="false"><span class="ps-menu__swatch" hidden>${renderToStaticMarkup(PaperstagePoster({ title: "Aa", stage }))}</span><span>${stageLabel(stage)}</span></button>`,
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
<nav class="ps-menu__site" aria-label="Site"><a href="${GALLERY_PATH}">Gallery</a><a href="${MINE_PATH}">My paperstages</a></nav>
<p class="ps-sheet__label">Stage</p><div class="ps-menu__stages">${tiles}</div>${redrawCard()}
<p class="ps-sheet__label">Paper color <em data-paper-name>The stage's own</em></p><div class="ps-menu__papers">${swatches}</div>
<div class="ps-menu__rows">${row("data-menu-write", ICONS.sparkle, "Write it", "Rewrite the outline with AI")}${row("data-menu-present", ICONS.presenter, "Presenter view", "Your notes and what comes next")}${row("data-menu-pdf", ICONS.pdf, "Save as PDF", "One page per screen")}${row("data-menu-video", ICONS.video, "Save as video", "The talk played and recorded")}<a class="ps-menu__row" href="${TUTORIAL_PATH}"><span class="ps-menu__icon">${ICONS.help}</span><span><b>How Paperstage works</b><small>The tutorial, played</small></span></a></div>
<p class="ps-share-info"><span data-draft-state></span> <span data-sharing>${submitLabel === "Save" ? "Save updates the same link." : `Anyone with the link can view your talk. It expires in ${PASTE_LIFETIME_DAYS} days unless you keep it.`}</span></p><button class="ps-btn ps-btn--primary ps-btn--big ps-menu__make" type="submit">${escapeHtml(submitLabel)}</button>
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
