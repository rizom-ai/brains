import { ANCHORS, PART_MOVES, SIZES } from "@brains/paperstage-format";
import { escapeHtml } from "@brains/utils/string-utils";

/**
 * The outline logic the editor's script runs to act on a picture: find the
 * picture line the caret is on, read and rewrite its settings, know which
 * screen, side and detail the caret is in, and where a new picture goes.
 * Plain browser JavaScript, so the tests can run it as the page does.
 */
export const OUTLINE_LOGIC: string = String.raw`
const ACTOR_LINE = /<!--\s*\.actor\b[\s\S]*?-->/g;
const PLACE_WORDS = ${JSON.stringify(ANCHORS)};
const FRONT_MATTER = /^---\n[\s\S]*?\n---(?:\n|$)/;
function actorAt(text, at) {
  for (const m of text.matchAll(ACTOR_LINE)) {
    const end = m.index + m[0].length;
    if (at >= m.index && at <= end) return { start: m.index, end, source: m[0] };
    if (m.index > at) break;
  }
  return null;
}
function actorTokens(source) {
  const body = source.replace(/^<!--\s*\.[a-z]+:?/, "").replace(/-->$/, "");
  const out = [];
  for (const m of body.matchAll(/([A-Za-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
    const value = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : true;
    if (value === true && PLACE_WORDS.includes(m[1])) out.push(["place", m[1]]);
    else out.push([m[1], value]);
  }
  return out;
}
function readActor(source) {
  return Object.fromEntries(actorTokens(source));
}
function writeActor(source, changes) {
  return writeDirective("actor", source, changes);
}
// A directive's settings with some changed; null drops one. Nothing left
// writes nothing.
function writeDirective(kind, source, changes) {
  const list = actorTokens(source);
  for (const [key, value] of Object.entries(changes)) {
    const at = list.findIndex((token) => token[0] === key);
    if (value === null) {
      if (at >= 0) list.splice(at, 1);
    } else if (at >= 0) list[at] = [key, value];
    else list.push([key, value]);
  }
  const attrs = list.map(([key, value]) =>
    value === true ? key : key + '="' + String(value).replace(/"/g, "'") + '"',
  );
  return attrs.length ? "<!-- ." + kind + ": " + attrs.join(" ") + " -->" : "";
}
// Where screens and details start, as the stage reads them: a ## or ###
// heading, or a --- break after a blank line; nothing in fenced code.
function headings(text) {
  const front = FRONT_MATTER.exec(text);
  const from = front ? front[0].length : 0;
  const out = [];
  let at = from;
  let previous = "";
  let fenced = false;
  for (const line of text.slice(from).split("\n")) {
    if (line.startsWith("\x60\x60\x60")) fenced = !fenced;
    else if (!fenced) {
      const heading = /^(#{2,3})[ \t]/.exec(line);
      if (heading) out.push({ at, level: heading[1].length });
      else if (/^-{3,}\s*$/.test(line) && previous.trim() === "") out.push({ at, level: 2 });
    }
    previous = line;
    at += line.length + 1;
  }
  return out;
}
function screenAt(text, at) {
  let screen = 0;
  let detail = -1;
  let since = 0;
  for (const h of headings(text)) {
    if (h.at > at) break;
    if (h.level === 2) {
      screen += 1;
      detail = -1;
      since = h.at;
    } else if (screen > 0) detail += 1;
  }
  const face =
    detail < 0 && screen > 0 && /<!--\s*\.back\s*-->/.test(text.slice(since, at)) ? 1 : 0;
  return { screen, face, detail };
}
function screenBounds(text, screen) {
  const front = FRONT_MATTER.exec(text);
  const starts = headings(text).filter((h) => h.level === 2).map((h) => h.at);
  const start = screen === 0 ? (front ? front[0].length : 0) : starts[screen - 1];
  if (start === undefined) return null;
  return { start, end: starts[screen] ?? text.length };
}
function actorInScreen(text, screen, src, nth) {
  const bounds = screenBounds(text, screen);
  if (!bounds) return null;
  let seen = 0;
  for (const m of text.matchAll(ACTOR_LINE)) {
    if (m.index < bounds.start || m.index >= bounds.end) continue;
    if (readActor(m[0]).src !== src) continue;
    if (seen === nth) return { start: m.index, end: m.index + m[0].length, source: m[0] };
    seen += 1;
  }
  return null;
}
const SCREEN_LINE = /<!--\s*\.screen\b[\s\S]*?-->/;
const REMOVE_LINE = /<!--\s*\.remove:?\s+([^\s"'=>]+)([\s\S]*?)-->/g;
const BACK_LINE = /<!--\s*\.back\s*-->/;
// A screen's body: from its heading to its first detail.
function bodyOf(text, screen) {
  const bounds = screenBounds(text, screen);
  if (!bounds) return null;
  const detail = headings(text).find((h) => h.level === 3 && h.at > bounds.start && h.at < bounds.end);
  return { start: bounds.start, end: detail ? detail.at : bounds.end };
}
// The part of the outline the caret's view stands on: a detail, or a
// screen's body; on a counter, the side the caret is on.
function partAt(text, where) {
  const bounds = screenBounds(text, where.screen);
  if (!bounds) return null;
  if (where.detail >= 0) {
    const inner = headings(text).filter((h) => h.at > bounds.start && h.at < bounds.end);
    const from = inner.filter((h) => h.level === 3)[where.detail];
    if (!from) return null;
    const next = inner.find((h) => h.at > from.at);
    return { start: from.at, end: next ? next.at : bounds.end };
  }
  const body = bodyOf(text, where.screen);
  const back = BACK_LINE.exec(text.slice(body.start, body.end));
  if (!back) return body;
  const split = body.start + back.index;
  return where.face === 1
    ? { start: split + back[0].length, end: body.end, back: true }
    : { start: body.start, end: split };
}
function actorsIn(text, start, end, from) {
  const out = [];
  for (const m of text.matchAll(ACTOR_LINE)) {
    if (m.index < start || m.index >= end) continue;
    const attrs = readActor(m[0]);
    out.push({
      src: typeof attrs.src === "string" ? attrs.src : "",
      alt: typeof attrs.alt === "string" ? attrs.alt : "",
      id: typeof attrs.id === "string" ? attrs.id : "",
      keep: attrs.keep === true && !attrs.leave,
      start: m.index,
      end: m.index + m[0].length,
      from,
    });
  }
  return out;
}
// What stands on the caret's screen: what earlier screens keep on stage,
// then the screen's own pictures.
function standing(text, at) {
  const where = screenAt(text, at);
  let kept = [];
  for (let screen = 0; screen <= where.screen; screen += 1) {
    const here = screen === where.screen;
    const body = bodyOf(text, screen);
    if (!body) continue;
    const words = text.slice(body.start, body.end);
    const line = SCREEN_LINE.exec(words);
    const settings = line ? readActor(line[0]) : {};
    if (settings.clear) kept = [];
    const gone = new Set();
    for (const m of words.matchAll(REMOVE_LINE)) {
      const beat = Number((/beat\s*=\s*["']?(\d+)/.exec(m[2]) || [])[1] || 0);
      if (!here || beat === 0) gone.add(m[1]);
    }
    kept = kept.filter((item) => !(item.id && gone.has(item.id)));
    if (here) {
      const part = partAt(text, where);
      const own = part ? actorsIn(text, part.start, part.end, null) : [];
      return where.detail >= 0 ? own : [...kept, ...own];
    }
    const carries = settings.role === "context" || settings.move === "stay" || settings.move === "fold";
    for (const item of actorsIn(text, body.start, body.end, screen))
      if (item.keep || (carries && !readActor(text.slice(item.start, item.end)).leave)) kept.push(item);
  }
  return kept;
}
// Takes a picture off the caret's screen: its own line goes; a picture an
// earlier screen keeps gets a name and a removal on this screen.
function takeOff(text, at, item) {
  if (item.from === null) {
    const cut = removal(text, item.start, item.end);
    return { text: text.slice(0, cut.start) + text.slice(cut.end), caret: cut.start };
  }
  const source = text.slice(item.start, item.end);
  const named = readActor(source).id;
  let name = typeof named === "string" ? named : "";
  let line = source;
  if (!name) {
    const taken = new Set([...text.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]));
    const base = (item.src || "picture").replace(/[^\w-]+/g, "-");
    name = base;
    for (let n = 2; taken.has(name); n += 1) name = base + "-" + n;
    line = writeActor(source, { id: name });
  }
  const where = screenAt(text, at);
  const part = partAt(text, { screen: where.screen, face: where.face, detail: -1 });
  const spot = part && part.back ? part.start : pictureSpot(text, screenBounds(text, where.screen).start);
  const added = "\n\n<!-- .remove: " + name + " -->";
  const withRemoval = text.slice(0, spot) + added + text.slice(spot);
  return {
    text: withRemoval.slice(0, item.start) + line + withRemoval.slice(item.end),
    caret: spot + added.length + line.length - source.length,
  };
}
// A screen's name: its heading's words, or a --- screen's first words.
function screenLabel(words) {
  const heading = /^##[ \t]+(.*)$/m.exec(words);
  if (heading) return heading[1].trim();
  const first = words.split("\n").find((line) => line.trim() !== "" && !/^\s*(-{3,}\s*$|<!--)/.test(line));
  return first ? first.replace(/^\s*([#>]+|[-*+]|\d+[.)])\s*/, "").replace(/[*_\x60~]/g, "").trim() : "";
}
// The caret's screen (the one a detail is behind) as its settings say. The
// opening is named by its title.
function screenSettings(text, at) {
  const where = screenAt(text, at);
  const body = bodyOf(text, where.screen);
  if (!body) return { screen: where.screen, label: "", attrs: {}, details: 0 };
  const words = text.slice(body.start, body.end);
  const line = SCREEN_LINE.exec(words);
  const title = where.screen === 0 ? /^#[ \t]+(.*)$/m.exec(words) : null;
  return {
    screen: where.screen,
    label: title ? title[1].trim() : screenLabel(words),
    attrs: line ? readActor(line[0]) : {},
    details: headings(text).filter((h) => h.level === 3 && h.at > body.start && h.at < screenBounds(text, where.screen).end).length,
  };
}
// Changes the caret's screen's settings where they are, or writes them under
// its heading (the opening's under its title, else at its top); the caret
// stays on the words it was on.
function setScreenAttrs(text, at, changes) {
  const where = screenAt(text, at);
  const body = bodyOf(text, where.screen);
  if (!body) return null;
  const line = SCREEN_LINE.exec(text.slice(body.start, body.end));
  const shift = (from, to, by) => (at >= to ? at + by : at > from ? from : at);
  if (line) {
    const start = body.start + line.index;
    const end = start + line[0].length;
    const next = writeDirective("screen", line[0], changes);
    const cut = next ? { start, end } : removal(text, start, end);
    // A caret in settings taken out stands on the blank line before, never
    // on the line after, which may be a picture's.
    const gone = !next && at >= cut.start && at <= cut.end && cut.start > 0 && text[cut.start - 1] === "\n";
    return {
      text: text.slice(0, cut.start) + next + text.slice(cut.end),
      caret: gone ? cut.start - 1 : shift(cut.start, cut.end, next.length - (cut.end - cut.start)),
    };
  }
  const next = writeDirective("screen", "<!-- .screen: -->", changes);
  if (!next) return { text, caret: at };
  const opening = text.slice(body.start, body.end);
  const title = where.screen === 0 ? /^#[ \t]/m.exec(opening) : null;
  if (where.screen === 0 && !title) {
    const first = opening.search(/\S/);
    const spot = body.start + (first < 0 ? 0 : first);
    const added = next + "\n\n";
    return { text: text.slice(0, spot) + added + text.slice(spot), caret: shift(spot - 1, spot, added.length) };
  }
  const from = title ? body.start + title.index : body.start;
  const newline = text.indexOf("\n", from);
  const spot = newline === -1 ? text.length : newline;
  const added = "\n\n" + next;
  return { text: text.slice(0, spot) + added + text.slice(spot), caret: at > spot ? at + added.length : at };
}
// Where a new detail goes: after the screen's last words.
function detailSpot(text, at) {
  const bounds = screenBounds(text, screenAt(text, at).screen);
  let end = bounds.end;
  while (end > bounds.start && /\s/.test(text[end - 1])) end -= 1;
  return end;
}
function removal(text, start, end) {
  if (text.slice(end, end + 2) === "\n\n") return { start, end: end + 2 };
  if (text.slice(start - 2, start) === "\n\n") return { start: start - 2, end };
  if (text[end] === "\n") return { start, end: end + 1 };
  return { start, end };
}
function pictureSpot(text, at) {
  // A caret in the front matter adds to the first line after it.
  const front = FRONT_MATTER.exec(text);
  if (front && at < front[0].length) {
    const next = text.slice(front[0].length).search(/\S/);
    if (next >= 0) return pictureSpot(text, front[0].length + next);
  }
  const inside = actorAt(text, at);
  if (inside) return inside.end;
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  const newline = text.indexOf("\n", at);
  const lineEnd = newline === -1 ? text.length : newline;
  if (!/^#{1,3}(?!#)[ \t]/.test(text.slice(lineStart, lineEnd))) return lineEnd;
  const settings = /^\n\n<!--\s*\.screen:[^>]*?-->/.exec(text.slice(lineEnd));
  return settings ? lineEnd + settings[0].length : lineEnd;
}
function diff(before, after) {
  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before[start] === after[start]) start += 1;
  let tail = 0;
  while (
    tail < shortest - start &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail += 1;
  return { start, end: before.length - tail, text: after.slice(start, after.length - tail) };
}
`;

/** How a picture comes in, as a visitor reads it. */
const MOVE_NAMES: Readonly<Record<(typeof PART_MOVES)[number], string>> = {
  none: "Appears at once",
  fade: "Fades in",
  drop: "Drops in",
  pop: "Pops up",
  "slide-left": "Slides in from the right",
  "slide-right": "Slides in from the left",
  rise: "Rises",
  hinge: "Swings in",
  stomp: "Stomps down",
  wobble: "Pops in and rocks",
  grow: "Grows",
  peel: "Peels in",
  squash: "Springs up",
  raise: "Swings up",
  turn: "Turns round",
};

const SIZE_NAMES: Readonly<Record<(typeof SIZES)[number], string>> = {
  xs: "XS",
  s: "S",
  m: "M",
  l: "L",
  xl: "XL",
  full: "Full width",
};

const DEPTH_STEPS = [
  ["far", "Far off"],
  ["back", "At the back"],
  ["middle", "In the middle"],
  ["near", "Near"],
  ["front", "Up front"],
] as const;

/**
 * "This picture": what a visitor changes about the picture they picked, in
 * plain words. The editor's script fills it from the picture's line and
 * rewrites that line as they choose.
 */
export function inspectorPanel(): string {
  const places = ANCHORS.map(
    (place) =>
      `<button type="button" data-insp-place="${place}" aria-label="${place.replace("-", " ")}" title="${place.replace("-", " ")}"></button>`,
  ).join("");
  const sizes = SIZES.map(
    (size) =>
      `<button type="button" data-insp-size="${size}">${SIZE_NAMES[size]}</button>`,
  ).join("");
  const depths = DEPTH_STEPS.map(
    ([depth, name], index) =>
      `<button type="button" data-insp-depth="${depth}" style="--step:${index}" title="${name}"><span>${escapeHtml(name)}</span></button>`,
  ).join("");
  const moves = PART_MOVES.map(
    (move) => `<option value="${move}">${MOVE_NAMES[move]}</option>`,
  ).join("");
  return `<section class="ps-editor__inspector" data-inspector hidden aria-label="This picture">
<header><img data-insp-thumb alt=""><p><span class="ps-insp__kicker">This picture</span><strong data-insp-name></strong></p><button type="button" class="ps-insp__close" data-insp-close aria-label="Close">×</button></header>
<div class="ps-insp__row"><span class="ps-insp__label">Where</span><div class="ps-insp__places">${places}</div><span class="ps-insp__label ps-insp__label--inline">Size</span><div class="ps-insp__seg">${sizes}</div></div>
<div class="ps-insp__row"><span class="ps-insp__label">How far back</span><div class="ps-insp__depths">${depths}</div></div>
<div class="ps-insp__row"><span class="ps-insp__label">Comes in</span><select data-insp-enter aria-label="How it comes in"><option value="">Slides in from its edge</option>${moves}</select><label class="ps-insp__press">on press <input type="number" min="0" max="20" inputmode="numeric" data-insp-beat aria-label="The press it comes on"></label></div>
<div class="ps-insp__row"><span class="ps-insp__label">Leaves</span><select data-insp-leave aria-label="When it leaves"><option value="screen">With this screen</option><option value="press">On a later press</option><option value="keep">Stays for the next screens</option></select><label class="ps-insp__press" data-insp-leave-at>on press <input type="number" min="1" max="20" inputmode="numeric" data-insp-leave-beat aria-label="The press it leaves on"></label></div>
<footer><span class="ps-insp__hint">Press 0 comes with the screen; each press of → plays the next.</span><button type="button" class="ps-insp__remove" data-insp-remove>Take it off this screen</button></footer>
</section>`;
}

export const INSPECTOR_CSS = `
.ps-editor__inspector { grid-area: write; align-self: end; z-index: 6; margin: 0 0.8rem 0.8rem; display: grid; gap: 0.7rem;
  padding: 0.85rem 1rem 0.9rem; background: var(--color-bg, #f4ede0); border: 2px solid var(--color-text, #18132a);
  box-shadow: 0 -16px 32px -20px rgba(0, 0, 0, 0.45); font-size: 0.85rem; }
.ps-editor__inspector[hidden] { display: none; }
.ps-editor__inspector header { display: flex; align-items: center; gap: 0.7rem; }
.ps-editor__inspector header img { width: 3rem; height: 2.4rem; object-fit: contain; background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__inspector header img:not([src]) { visibility: hidden; }
.ps-editor__inspector header p { margin: 0; display: grid; min-width: 0; }
.ps-insp__kicker, .ps-insp__label { font: 600 0.68rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.07em;
  text-transform: uppercase; color: var(--color-text-muted, #443c54); }
.ps-editor__inspector strong { font: 700 1rem/1.2 var(--font-heading, Georgia, serif); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-insp__close { margin-left: auto; align-self: start; border: 0; background: none; color: inherit; font-size: 1.4rem; line-height: 1; cursor: pointer; padding: 0 0.2rem; }
.ps-insp__row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.7rem; }
.ps-insp__row > .ps-insp__label:first-child { flex: 0 0 6.5rem; }
.ps-insp__label--inline { margin-left: 0.6rem; }
.ps-insp__places { display: grid; grid-template-columns: repeat(3, 1.6rem); gap: 3px; }
.ps-insp__places button { width: 1.6rem; height: 1.05rem; padding: 0; border: 2px solid var(--color-text, #18132a); background: transparent; cursor: pointer; }
.ps-insp__places button[aria-pressed="true"] { background: var(--color-accent, #b8410c); border-color: var(--color-accent, #b8410c); }
.ps-insp__seg { display: inline-flex; border: 2px solid var(--color-text, #18132a); }
.ps-insp__seg button { border: 0; border-right: 2px solid var(--color-text, #18132a); background: transparent; color: inherit;
  padding: 0.25rem 0.55rem; font: 600 0.78rem/1.2 var(--font-sans, system-ui, sans-serif); cursor: pointer; }
.ps-insp__seg button:last-child { border-right: 0; }
.ps-insp__seg button[aria-pressed="true"], .ps-insp__depths button[aria-pressed="true"] { background: var(--color-text, #18132a); color: var(--color-bg, #f4ede0); }
.ps-insp__depths { display: flex; align-items: flex-end; gap: 4px; }
.ps-insp__depths button { width: 4.4rem; height: calc(1.5rem + var(--step) * 0.35rem); display: flex; align-items: flex-end; justify-content: center; cursor: pointer;
  border: 2px solid var(--color-text, #18132a); color: inherit; padding: 0 0 0.1rem;
  background: color-mix(in srgb, var(--color-text, #18132a) calc(6% + var(--step) * 8%), transparent);
  font: 600 0.66rem/1.1 var(--font-sans, system-ui, sans-serif); }
.ps-editor__inspector select, .ps-insp__press input { font: 600 0.82rem/1.2 var(--font-sans, system-ui, sans-serif); padding: 0.3rem 0.45rem;
  border: 2px solid var(--color-text, #18132a); background: transparent; color: inherit; }
.ps-insp__press { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--color-text-muted, #443c54); }
.ps-insp__press input { width: 3.4rem; }
.ps-insp__press[hidden] { display: none; }
.ps-editor__inspector footer { display: flex; align-items: center; gap: 0.8rem; padding-top: 0.6rem;
  border-top: 1px solid color-mix(in srgb, var(--color-text, #18132a) 20%, transparent); }
.ps-insp__hint { flex: 1; font-size: 0.76rem; color: var(--color-text-muted, #443c54); }
.ps-insp__remove { border: 2px solid var(--color-accent, #b8410c); color: var(--color-accent, #b8410c); background: transparent;
  padding: 0.35rem 0.7rem; font: 700 0.8rem/1.2 var(--font-sans, system-ui, sans-serif); cursor: pointer; }
.ps-insp__remove:hover { background: var(--color-accent, #b8410c); color: var(--color-on-accent, #fff); }
/* On the editor's stage a picture can be picked: it takes the pointer. */
.ps-editor__stage .paperstage.is-live .ps-actor.is-on img { pointer-events: auto; cursor: pointer; }
.ps-editor__stage .paperstage.is-live .ps-actor.is-on img:hover { outline: 2px dashed var(--color-accent, #b8410c); outline-offset: 3px; }
.ps-editor__stage .paperstage.is-live .ps-actor.is-picked > .ps-body > img { outline: 3px solid var(--color-accent, #b8410c); outline-offset: 4px; }
`;

/**
 * The script that runs "This picture" inside the editor's own: it uses the
 * editor's outline field, stage, pieces and its undoable edit.
 */
export const INSPECTOR_SCRIPT: string = String.raw`
  const inspector = form.querySelector("[data-inspector]");
  let picked = null;
  // What runs once the picked picture is known again.
  const afterInspect = [];
  const idOfUrl = (address) => {
    if (!address) return null;
    for (const [id, value] of Object.entries(served)) if (value === address) return id;
    const cut = /\/cutouts\/[a-z]+\/([A-Za-z0-9_-]+)\.svg$/.exec(address);
    return cut ? cut[1] : null;
  };
  const thumbOf = (src) => served[src] || (PIECES.includes(src) ? url(named(), src) : "");
  // The screen a node on stage belongs to, by the player's own count; a
  // detail belongs to the screen it opens from.
  const screenNode = (index) => window.paperstage?.screens?.[index]?.node ?? null;
  const screenIndex = (node) => {
    if (!node) return -1;
    if (node.classList.contains("ps-detail")) return Number(node.dataset.parent);
    return (window.paperstage?.screens ?? []).findIndex((screen) => screen.node === node);
  };
  const mark = (found) => {
    stage.querySelectorAll(".ps-actor.is-picked").forEach((el) => el.classList.remove("is-picked"));
    if (!found) return;
    const src = readActor(found.source).src;
    const where = screenAt(text.value, found.start);
    const screen = screenNode(where.screen);
    if (!screen) return;
    let nth = 0;
    for (const m of text.value.matchAll(ACTOR_LINE)) {
      if (m.index >= found.start) break;
      if (screenAt(text.value, m.index).screen === where.screen && readActor(m[0]).src === src) nth += 1;
    }
    const same = [...screen.querySelectorAll(".ps-actor img")].filter((img) => idOfUrl(img.getAttribute("src")) === src);
    same[nth]?.closest(".ps-actor")?.classList.add("is-picked");
  };
  const pressed = (attr, value) =>
    inspector.querySelectorAll("[" + attr + "]").forEach((button) =>
      button.setAttribute("aria-pressed", String(button.getAttribute(attr) === value)),
    );
  const fill = (found) => {
    const actor = readActor(found.source);
    const thumb = inspector.querySelector("[data-insp-thumb]");
    const address = thumbOf(actor.src);
    if (address) thumb.setAttribute("src", address);
    else thumb.removeAttribute("src");
    inspector.querySelector("[data-insp-name]").textContent = actor.alt || actor.src || "A picture";
    pressed("data-insp-place", actor.place || "center");
    pressed("data-insp-size", actor.size || "m");
    pressed("data-insp-depth", actor.depth || "middle");
    inspector.querySelector("[data-insp-enter]").value = typeof actor.enter === "string" ? actor.enter : "";
    const beat = Number(actor.beat) || 0;
    inspector.querySelector("[data-insp-beat]").value = String(beat);
    const leave = actor.keep ? "keep" : actor.leave ? "press" : "screen";
    inspector.querySelector("[data-insp-leave]").value = leave;
    inspector.querySelector("[data-insp-leave-at]").hidden = leave !== "press";
    inspector.querySelector("[data-insp-leave-beat]").value = String(Number(actor.leave) || beat + 1);
  };
  const inspect = () => {
    if (!inspector) return;
    // Writing the words alone picks no picture: its line is hidden.
    const found = wordsOn && document.activeElement === wordsField ? null : actorAt(text.value, here());
    // The panels open one at a time: a picked picture closes them.
    if (found && !picked)
      for (const [button, panel] of drawers) {
        show(panel, false);
        button.setAttribute("aria-expanded", "false");
      }
    picked = found;
    inspector.hidden = !found;
    if (found) fill(found);
    mark(found);
    afterInspect.forEach((run) => run());
  };
  // The stage shows the screen the caret is in, every press played, and
  // opens the detail the caret is in.
  const follow = () => {
    const player = window.paperstage;
    if (!player || !player.steps || (!typingIn() && !picked)) return;
    const at = screenAt(text.value, here());
    let last = -1;
    player.steps.forEach((step, i) => { if (step.s === at.screen && step.face === at.face) last = i; });
    if (last < 0) player.steps.forEach((step, i) => { if (step.s === at.screen) last = i; });
    if (last < 0) return;
    const detail = at.detail < 0 ? null : at.detail;
    if (player.position === last && player.detail === detail) return;
    player.go(last, { animate: false });
    if (detail !== null) player.openDetail(detail);
  };
  afterPlay.push(() => { follow(); inspect(); });
  let caretTimer = 0;
  document.addEventListener("selectionchange", () => {
    if (!typingIn()) return;
    clearTimeout(caretTimer);
    caretTimer = setTimeout(() => { follow(); inspect(); }, 120);
  });
  // Shows a place in the outline a third of the way down the field, or in
  // the words while the stage instructions are hidden.
  const reveal = (at) => {
    const field = wordsOn ? wordsField : text;
    const before = wordsOn ? wordsOf(text.value).slice(0, toWords(text.value, at)) : text.value.slice(0, at);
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
    mirror.textContent = before;
    document.body.append(mirror);
    const top = mirror.scrollHeight;
    mirror.remove();
    field.scrollTop = Math.max(0, top - field.clientHeight / 3);
  };
  const change = (changes) => {
    if (!picked) return;
    const next = writeActor(picked.source, changes);
    edit(picked.start, picked.end, next, picked.start + next.length - 3);
  };
  inspector?.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || !picked) return;
    if (button.hasAttribute("data-insp-close")) {
      picked = null;
      inspector.hidden = true;
      mark(null);
      afterInspect.forEach((run) => run());
      return;
    }
    if (button.hasAttribute("data-insp-remove")) {
      const cut = removal(text.value, picked.start, picked.end);
      edit(cut.start, cut.end, "", cut.start);
      return;
    }
    const place = button.getAttribute("data-insp-place");
    if (place) return change({ place });
    const size = button.getAttribute("data-insp-size");
    if (size) return change({ size });
    const depth = button.getAttribute("data-insp-depth");
    if (depth) return change({ depth });
  });
  inspector?.addEventListener("change", (event) => {
    const field = event.target;
    if (!picked) return;
    const beat = Number(inspector.querySelector("[data-insp-beat]").value) || 0;
    if (field.matches("[data-insp-enter]")) change({ enter: field.value || null });
    else if (field.matches("[data-insp-beat]")) change({ beat: beat > 0 ? String(beat) : null });
    else if (field.matches("[data-insp-leave]")) {
      if (field.value === "keep") change({ keep: true, leave: null });
      else if (field.value === "press") {
        const at = Math.max(beat + 1, Number(inspector.querySelector("[data-insp-leave-beat]").value) || 0);
        change({ keep: null, leave: String(at) });
      } else change({ keep: null, leave: null });
    } else if (field.matches("[data-insp-leave-beat]")) {
      const at = Math.max(beat + 1, Number(field.value) || 0);
      change({ keep: null, leave: String(at) });
    }
  });
  // A picture on stage is picked by pointing at it: its line in the outline
  // is found by the screen it plays in and the picture it shows.
  const pickOnStage = (event) => {
    const img = event.target.closest && event.target.closest(".ps-actor img");
    if (!img) return;
    event.stopPropagation();
    if (event.type !== "pointerup") return;
    const id = idOfUrl(img.getAttribute("src"));
    const screen = img.closest(".ps-screen");
    if (!id || !screen) return;
    const same = [...screen.querySelectorAll(".ps-actor img")].filter((other) => idOfUrl(other.getAttribute("src")) === id);
    const found = actorInScreen(text.value, screenIndex(screen), id, same.indexOf(img));
    if (!found) return;
    placeCaret(found.end - 3);
    if (!coarse) text.focus({ preventScroll: true });
    reveal(found.start);
    inspect();
  };
  stage.addEventListener("pointerdown", pickOnStage, true);
  stage.addEventListener("pointerup", pickOnStage, true);
`;
