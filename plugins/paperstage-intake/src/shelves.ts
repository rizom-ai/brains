import {
  CUTOUT_SETS,
  PAPERSTAGE_SHELVES,
  type PaperstageShelf,
} from "@brains/paperstage-format";
import { escapeHtml } from "@brains/utils/string-utils";
import { sheetClose } from "./modes";
import { PASTE_PAGE_PATH } from "./state";

/** Each shelf as a visitor reads it. */
export const SHELF_NAMES: Readonly<Record<PaperstageShelf, string>> = {
  people: "People",
  nature: "Nature",
  city: "City",
  work: "Work",
  objects: "Objects",
  sky: "Sky",
};

/** The shelves of the pieces drawn with the format, which no brain content sorts. */
export const CUTOUT_SHELVES: Readonly<Record<string, PaperstageShelf>> = {
  "landscape-mountains": "nature",
  "landscape-hills": "nature",
  "landscape-pines": "nature",
  "landscape-moon": "sky",
  "landscape-cloud": "sky",
  "landscape-star": "sky",
};

/** The format's drawn pieces that are on a shelf, as the add sheet lists them. */
const CUTOUT_PIECES = CUTOUT_SETS.flatMap((set) =>
  set.pieces.flatMap((piece) => {
    const shelf = CUTOUT_SHELVES[piece.id];
    return shelf
      ? [
          {
            id: piece.id,
            alt: piece.name,
            actor: piece.actor,
            shelf,
            stages: [],
            cutout: true,
          },
        ]
      : [];
  }),
);

/**
 * Finding a picture: what a search finds across the shelves, and the
 * pictures a screen's own words call for. No model is asked; the words are
 * matched. Plain browser JavaScript, run after OUTLINE_LOGIC, so the tests
 * run it as the page does.
 */
export const SHELF_LOGIC: string = String.raw`
const SHELF_STOP = new Set("the and for you your are with that this what from have not but all its our they them can will was were has had how why who when where more most some any every each into onto out about just than then there here also like make made very own get one two let".split(" "));
function shelfTokens(words) {
  return String(words).toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== "");
}
function shelfStem(word) {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && /(sh|ch|x|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}
// A piece's own words: what it shows, and the shelf it is on.
function pieceWords(piece) {
  return [...shelfTokens(piece.alt), ...shelfTokens(piece.shelf || "")];
}
// How well one word asked for fits a piece's word: the same word 2, its start 1.
function wordFit(asked, word) {
  const stem = shelfStem(asked);
  if (shelfStem(word) === stem) return 2;
  if (word.startsWith(stem) || (stem.length >= 5 && word.includes(stem))) return 1;
  return 0;
}
// Every piece the words asked for find, each word found in it; the best first.
function findPieces(pieces, query) {
  const asked = shelfTokens(query);
  if (asked.length === 0) return [];
  const scored = [];
  for (const piece of pieces) {
    const words = pieceWords(piece);
    let score = 0;
    let all = true;
    for (const one of asked) {
      const best = Math.max(0, ...words.map((word) => wordFit(one, word)));
      if (best === 0) all = false;
      score += best;
    }
    if (all) scored.push([score, piece]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map(([, piece]) => piece);
}
// The pieces a screen's words name, the most named first; the rest of the
// count filled with pieces that suit the stage, then any.
function suggestPieces(pieces, words, count, look) {
  const said = shelfTokens(words).filter((word) => word.length >= 3 && !SHELF_STOP.has(word)).map(shelfStem);
  const scored = [];
  for (const piece of pieces) {
    const own = new Set(shelfTokens(piece.alt).map(shelfStem));
    let score = 0;
    for (const word of said) if (own.has(word)) score += 1;
    if (score > 0) scored.push([score, piece]);
  }
  const named = scored.sort((a, b) => b[0] - a[0]).map(([, piece]) => piece);
  const suits = (piece) => !piece.stages || piece.stages.length === 0 || piece.stages.includes(look);
  const out = [];
  for (const piece of [...named, ...pieces.filter(suits), ...pieces]) {
    if (out.length >= count) break;
    if (!out.includes(piece)) out.push(piece);
  }
  return out;
}
// A screen's words as the stage shows them: its directions left out.
function screenWords(text, screen) {
  const bounds = screenBounds(text, screen);
  if (!bounds) return "";
  return text
    .slice(bounds.start, bounds.end)
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .map((line) => line.replace(/^\s{0,3}(#{1,6}[ \t]+|>\s*|[-*+][ \t]+|\d+[.)][ \t]+)/, "").replace(/[*_\x60~]/g, "").trim())
    .filter((line) => line !== "" && !/^-{3,}$/.test(line))
    .join("\n");
}
`;

/**
 * "Add a picture": a search first, then four pictures this screen's words
 * call for, the shelves, and Draw it. Typing searches every shelf at once.
 * The script fills it; drawing, and the ask for an email, are the editor's.
 */
export function addSheet(draw: string, access: string): string {
  const head = `<header class="ps-sheet__head ps-sheet__head--phone"><p><span class="ps-sheet__eyebrow" data-add-eyebrow>This screen</span><strong>Add a picture</strong></p>${sheetClose()}</header>`;
  const find = `<label class="ps-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" data-find placeholder="Find a picture: tree, person, phone…" aria-label="Find a picture" autocomplete="off" enterkeyhint="search"><button type="button" class="ps-find__clear" data-find-clear aria-label="Clear" hidden>${ICON_CLEAR}</button></label>`;
  const shelves = PAPERSTAGE_SHELVES.map(
    (shelf) =>
      `<button type="button" data-shelf-pill="${shelf}" aria-pressed="false">${escapeHtml(SHELF_NAMES[shelf])}</button>`,
  ).join("");
  const browse = `<div class="ps-add__browse" data-add-browse><p class="ps-sheet__label">For this screen <em>from your words</em></p><div class="ps-add__grid" data-suggest></div><p class="ps-sheet__label">Shelves</p><div class="ps-sets ps-add__shelves" data-shelves>${shelves}</div><div class="ps-add__grid" data-shelf hidden></div><div class="ps-add__yours"><p class="ps-sheet__label">Your pictures</p><div class="ps-add__grid ps-editor__group" data-drawn hidden></div></div></div>`;
  const found = `<div class="ps-add__found" data-add-found hidden><p class="ps-sheet__label" data-found-count></p><div class="ps-add__grid" data-found></div></div>`;
  const card = `<button type="button" class="ps-add__draw" data-draw-open><b data-draw-name>Draw it</b><small data-draw-note>Describe it; drawn in this stage's style</small></button>`;
  return `<div class="ps-editor__pictures ps-add" id="ps-editor-pictures" data-pictures hidden>${head}${find}${browse}${found}${card}${draw}${access}</div>`;
}

const ICON_CLEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;

export const ADD_CSS = `
.ps-editor__frame .ps-add { gap: 0; }
.ps-add .ps-sheet__head { order: 0; }
.ps-find { display: flex; align-items: center; gap: 0.5rem; margin: 0.35rem 0 0.2rem; padding: 0 0.4rem 0 0.8rem; min-height: 2.9rem;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-field); color: var(--ps-soft); }
.ps-find:focus-within { border-color: var(--ps-accent); box-shadow: 0 0 0 3px var(--ps-accent-soft); }
.ps-find svg { flex: none; width: 1.05rem; height: 1.05rem; }
.ps-find input { flex: 1; min-width: 0; height: 2.7rem; border: 0; outline: 0; background: none; color: var(--color-text, #18132a);
  font: 500 1rem/1.2 var(--font-sans, system-ui, sans-serif); -webkit-appearance: none; appearance: none; }
.ps-find input::-webkit-search-cancel-button { display: none; }
.ps-find__clear { display: grid; place-items: center; flex: none; width: 2.2rem; height: 2.2rem; border: 0; background: none; color: inherit; cursor: pointer; }
.ps-find__clear[hidden] { display: none; }
.ps-find__clear svg { width: 1rem; height: 1rem; }
.ps-add .ps-sheet__label { margin: 0.85rem 0 0.45rem; }
.ps-add .ps-sheet__label em { font-size: 0.8rem; color: var(--ps-soft); }
.ps-add__browse[hidden], .ps-add__found[hidden], .ps-add__grid[hidden], .ps-add__draw[hidden], .ps-add [data-draw][hidden] { display: none; }
.ps-add__yours:has(> [data-drawn][hidden]) { display: none; }
.ps-editor__frame .ps-add .ps-add__grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.5rem; }
.ps-add__shelves { margin: 0; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
.ps-add__shelves button { flex: none; }
.ps-add [data-shelf]:not([hidden]) { margin-top: 0.6rem; }
.ps-editor__frame .ps-add .ps-editor__piece { position: relative; width: auto; aspect-ratio: 1; padding: 0.3rem; gap: 0; justify-content: center;
  border: 1px solid var(--ps-line); border-radius: var(--ps-r-card); background: #f3e8d0; }
.ps-editor__frame .ps-add .ps-editor__piece img { width: 100%; height: 100%; padding: 0; border-radius: 0; background: none; object-fit: contain; }
.ps-add .ps-editor__piece .ps-editor__name { display: none; }
.ps-add__shelf { position: absolute; left: 0.25rem; bottom: 0.25rem; padding: 0.05rem 0.3rem; border-radius: 0.3rem;
  background: rgb(250 244 230 / 0.9); color: #4d4560; font: 600 0.62rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-add__draw { display: grid; justify-items: center; gap: 0.15rem; margin-top: 0.9rem; padding: 0.6rem 0.9rem; text-align: center; cursor: pointer;
  border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); color: var(--color-text, #18132a); background: var(--ps-field); }
.ps-add__draw b { font: 600 1rem/1.25 var(--font-sans, system-ui, sans-serif); }
.ps-add__draw small { font: 500 0.8rem/1.3 var(--font-sans, system-ui, sans-serif); color: var(--ps-soft); }
.ps-add__draw:hover, .ps-add__draw:focus-visible { border-color: var(--ps-soft); }
.ps-editor__frame .ps-add .ps-editor__draw { margin-top: 0.9rem; }
/* Adding leaves the stage in plain sight above the sheet. */
.ps-editor__frame.has-sheet:has(.ps-add:not([hidden])) .ps-editor__scrim { background: rgb(5 4 15 / 0.2); }
`;

/**
 * The script that runs the add sheet inside the editor's own, after its
 * drawing: it reads the brain's sets and puts a piece on the screen as the
 * drawer always has, through each tile's actor.
 */
export const ADD_SCRIPT: string = String.raw`
${SHELF_LOGIC}
  const SHELF_NAMES = ${JSON.stringify(SHELF_NAMES)};
  // Every piece on a shelf: the format's drawn ones, then the brain's.
  const shelved = ${JSON.stringify(CUTOUT_PIECES)};
  const find = drawer?.querySelector("[data-find]");
  const findClear = drawer?.querySelector("[data-find-clear]");
  const browse = drawer?.querySelector("[data-add-browse]");
  const foundBox = drawer?.querySelector("[data-add-found]");
  const foundCount = drawer?.querySelector("[data-found-count]");
  const foundGrid = drawer?.querySelector("[data-found]");
  const suggestGrid = drawer?.querySelector("[data-suggest]");
  const shelfPills = drawer?.querySelector("[data-shelves]");
  const shelfGrid = drawer?.querySelector("[data-shelf]");
  const drawOpen = drawer?.querySelector("[data-draw-open]");
  const drawName = drawer?.querySelector("[data-draw-name]");
  const drawNote = drawer?.querySelector("[data-draw-note]");
  const tile = (one, badge) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ps-editor__piece";
    button.dataset.actor = one.actor;
    button.title = one.alt;
    button.setAttribute("aria-label", one.alt);
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    if (one.cutout) {
      img.dataset.src = one.id;
      img.src = url(named(), one.id);
    } else img.src = one.url;
    button.append(img);
    if (badge && SHELF_NAMES[one.shelf]) {
      const shelf = document.createElement("span");
      shelf.className = "ps-add__shelf";
      shelf.textContent = SHELF_NAMES[one.shelf];
      button.append(shelf);
    }
    return button;
  };
  // The shelved pieces, those whose set suits the stage first.
  const bySuit = (list) => {
    const look = named();
    const suits = (one) => !one.stages || one.stages.length === 0 || one.stages.includes(look);
    return [...list.filter(suits), ...list.filter((one) => !suits(one))];
  };
  const onShelf = (shelf) => bySuit(shelved.filter((one) => one.shelf === shelf));
  let suggestedFor = "";
  const fillSuggest = () => {
    if (!suggestGrid) return;
    const words = screenWords(text.value, screenAt(text.value, here()).screen);
    const key = JSON.stringify([words, named(), shelved.length]);
    if (key === suggestedFor) return;
    suggestedFor = key;
    suggestGrid.replaceChildren(...suggestPieces(bySuit(shelved), words, 4, named()).map((one) => tile(one, false)));
  };
  const openShelf = (shelf) => {
    shelfPills?.querySelectorAll("[data-shelf-pill]").forEach((pill) => pill.setAttribute("aria-pressed", String(pill.dataset.shelfPill === shelf)));
    if (!shelfGrid) return;
    shelfGrid.hidden = !shelf;
    shelfGrid.replaceChildren(...(shelf ? onShelf(shelf).map((one) => tile(one, false)) : []));
  };
  shelfPills?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-shelf-pill]");
    if (!pill) return;
    openShelf(pill.getAttribute("aria-pressed") === "true" ? null : pill.dataset.shelfPill);
  });
  const quoted = (words) => "Draw “" + words + "”";
  const search = () => {
    const query = find?.value.trim() ?? "";
    if (browse) browse.hidden = query !== "";
    if (foundBox) foundBox.hidden = query === "";
    if (findClear) findClear.hidden = query === "";
    if (query === "") {
      if (drawName) drawName.textContent = "Draw it";
      if (drawNote) drawNote.textContent = "Describe it; drawn in this stage's style";
      return;
    }
    const results = findPieces(bySuit(shelved), query);
    if (foundCount) foundCount.textContent = results.length === 0 ? "No pictures" : results.length === 1 ? "1 picture" : results.length + " pictures";
    foundGrid?.replaceChildren(...results.map((one) => tile(one, true)));
    if (drawName) drawName.textContent = (results.length > 0 ? "Not quite it? " : "") + quoted(query);
    if (drawNote) drawNote.textContent = "Free with your email · drawn in this stage's style";
  };
  find?.addEventListener("input", search);
  find?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });
  findClear?.addEventListener("click", () => {
    if (find) find.value = "";
    search();
    find?.focus();
  });
  // Draw it opens the drawing box, with what was searched for described.
  drawOpen?.addEventListener("click", () => {
    const query = find?.value.trim() ?? "";
    if (draw) draw.hidden = false;
    drawOpen.hidden = true;
    if (query !== "" && drawPrompt) {
      drawPrompt.value = query;
      ask();
    } else drawPrompt?.focus();
  });
  // Swapping a picture: the sheet opens for it, and the piece picked takes
  // its place in the same line, every setting kept.
  const addTitle = drawer?.querySelector(".ps-sheet__head strong");
  let swapping = null;
  const swapTo = (actor) => {
    const line = swapping;
    swapping = null;
    if (!line || text.value.slice(line.start, line.end) !== line.source) return;
    const chosen = readActor(actor);
    const next = writeActor(line.source, { src: chosen.src, alt: chosen.alt || null });
    closeSheets();
    edit(line.start, line.end, next, line.start + next.length - 3);
  };
  const swapPicture = (line) => {
    if (!line) return;
    const kept = { start: line.start, end: line.end, source: line.source };
    openSheet(drawer);
    freshAdd();
    swapping = kept;
    if (addTitle) addTitle.textContent = "Swap picture";
  };
  // Opened again, the sheet starts from the screen it is on.
  const freshAdd = () => {
    swapping = null;
    if (addTitle) addTitle.textContent = "Add a picture";
    if (find) find.value = "";
    search();
    openShelf(null);
    if (draw) draw.hidden = true;
    if (drawOpen) drawOpen.hidden = false;
    fillSuggest();
    if (!coarse) requestAnimationFrame(() => drawer && !drawer.hidden && find?.focus({ preventScroll: true }));
  };
  form.querySelector("[data-add-picture]")?.addEventListener("click", freshAdd);
  toggle?.addEventListener("click", freshAdd);
  afterPlay.push(() => {
    if (drawer && !drawer.hidden) fillSuggest();
  });
  // The brain's published sets: every piece of them served, those on a
  // shelf offered.
  fetch("${PASTE_PAGE_PATH}/sets.json")
    .then((response) => (response.ok ? response.json() : { sets: [] }))
    .then(({ sets }) => {
      for (const set of sets)
        for (const one of set.pieces) {
          served[one.id] = one.url;
          if (one.shelf && SHELF_NAMES[one.shelf]) shelved.push({ ...one, stages: set.stages });
        }
      for (const image of form.querySelectorAll('[data-start-art]')) {
        const id = image.dataset.startArt;
        if (Object.hasOwn(served, id)) image.src = served[id];
      }
      suggestedFor = "";
      if (drawer && !drawer.hidden) fillSuggest();
      refreshPreview();
    })
    .catch(() => {});
`;
