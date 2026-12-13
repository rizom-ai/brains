import type { SIZES } from "@brains/paperstage-format";

/**
 * Placing a picture by hand on the editor's stage: drag the picked picture
 * to move it, pull a corner or pinch to size it. A picture stands at one of
 * nine places and in one of six sizes, so where it is dropped snaps to the
 * nearest; each gesture rewrites its line once, as one edit to undo.
 */

/** Each size's share of the stage's width, as the format draws it on a wide stage. */
const SIZE_SHARES: Readonly<Record<(typeof SIZES)[number], number>> = {
  xs: 0.08,
  s: 0.14,
  m: 0.24,
  l: 0.36,
  xl: 0.52,
  full: 1,
};

/**
 * The placing logic: the place and size nearest to what a hand did, and a
 * new picture as a screen takes it. Plain browser JavaScript, run after
 * OUTLINE_LOGIC, so the tests run it as the page does.
 */
export const PLACING_LOGIC: string = String.raw`
// The place nearest to a point on the stage, each side a share of it from 0 to 1.
function nearestPlace(x, y) {
  const third = (v) => (v < 1 / 3 ? 0 : v < 2 / 3 ? 1 : 2);
  const rows = [["top-left", "top", "top-right"], ["left", "center", "right"], ["bottom-left", "bottom", "bottom-right"]];
  return rows[third(y)][third(x)];
}
// The size nearest to a picture's own made bigger or smaller by a factor.
function nearestSize(size, factor) {
  const shares = ${JSON.stringify(SIZE_SHARES)};
  const want = (shares[size] || shares.m) * factor;
  let best = "m";
  for (const name of Object.keys(shares))
    if (Math.abs(Math.log(shares[name] / want)) < Math.abs(Math.log(shares[best] / want))) best = name;
  return best;
}
// The place an arrow key moves a picture to, among the nine; an edge holds it.
function placeByKey(place, key) {
  const rows = [["top-left", "top", "top-right"], ["left", "center", "right"], ["bottom-left", "bottom", "bottom-right"]];
  const row = Math.max(0, rows.findIndex((one) => one.includes(place || "center")));
  const column = Math.max(0, rows[row].indexOf(place || "center"));
  const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[key] || [0, 0];
  const clamp = (v) => Math.max(0, Math.min(2, v));
  return rows[clamp(row + by[0])][clamp(column + by[1])];
}
// The size + makes a picture (= too, on its key) or − makes it, among the six.
function sizeByKey(size, key) {
  const sizes = Object.keys(${JSON.stringify(SIZE_SHARES)});
  const at = Math.max(0, sizes.indexOf(size || "m"));
  const by = key === "+" || key === "=" ? 1 : key === "-" || key === "−" ? -1 : 0;
  return sizes[Math.max(0, Math.min(sizes.length - 1, at + by))];
}
// A picture put on the caret's screen leaves with it, unless the screen
// sets the scene: whatever its set kept is let go.
function newPicture(text, at, actor) {
  if (!/^<!--\s*\.actor\b/.test(actor)) return actor;
  if (screenSettings(text, at).attrs.role === "context") return actor;
  return readActor(actor).keep ? writeActor(actor, { keep: null }) : actor;
}
`;

/** The frame round the picked picture, its corners to pull, and how to move it. */
export function placingHandles(): string {
  const corners = ["top-left", "top-right", "bottom-left", "bottom-right"]
    .map(
      (corner) =>
        `<button type="button" class="ps-handles__corner" data-handle="${corner}" aria-label="Pull to size" tabindex="-1"></button>`,
    )
    .join("");
  return `<div class="ps-handles" data-handles tabindex="0" role="group" aria-label="The picture's place: arrow keys move it, + and − size it" hidden>${corners}</div><p class="ps-handles__how" data-handles-how hidden>Drag to move · pull a corner to size</p>`;
}

export const PLACING_CSS = `
.ps-handles { position: absolute; z-index: 4; pointer-events: none; border: 2px solid var(--color-accent, #b8410c); border-radius: 2px; }
.ps-handles[hidden], .ps-handles__how[hidden] { display: none; }
.ps-handles:focus-visible { outline: 2px solid var(--color-accent, #b8410c); outline-offset: 3px; box-shadow: 0 0 0 5px var(--ps-accent-soft, transparent); }
.ps-handles__corner { position: absolute; width: 1.5rem; height: 1.5rem; margin: -0.75rem; padding: 0; border: 0; background: none;
  pointer-events: auto; cursor: nwse-resize; touch-action: none; }
.ps-handles__corner::after { content: ""; position: absolute; inset: 0.3rem; border-radius: 50%; background: #fff;
  border: 2px solid var(--color-accent, #b8410c); box-shadow: 0 1px 3px rgb(0 0 0 / 0.35); }
.ps-handles__corner[data-handle="top-left"] { left: 0; top: 0; }
.ps-handles__corner[data-handle="top-right"] { right: 0; top: 0; cursor: nesw-resize; }
.ps-handles__corner[data-handle="bottom-left"] { left: 0; bottom: 0; cursor: nesw-resize; }
.ps-handles__corner[data-handle="bottom-right"] { right: 0; bottom: 0; }
.ps-handles__how { position: absolute; z-index: 5; left: 50%; top: 0.6rem; transform: translateX(-50%); margin: 0; pointer-events: none;
  padding: 0.3rem 0.7rem; border-radius: 999px; background: rgb(24 19 42 / 0.82); color: #fff; white-space: nowrap;
  font: 500 0.75rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-editor__stage .paperstage.is-live .ps-actor.is-picked > .ps-body > img { cursor: grab; touch-action: none; }
.ps-editor__frame.is-placing .ps-editor__stage .paperstage.is-live .ps-actor.is-picked > .ps-body > img { cursor: grabbing; }
.ps-editor__frame.is-placing .ps-handles__how { display: none; }
`;

/**
 * The script that places by hand inside the editor's own, after the
 * inspector and the modes: it uses the picked picture, its line and the
 * undoable edit. While a hand moves a picture the stage shows it there; let
 * go, the line takes the nearest place or size.
 */
export const PLACING_SCRIPT: string = String.raw`
  const handles = form.querySelector("[data-handles]");
  const handlesHow = form.querySelector("[data-handles-how]");
  let placedOnce = false;
  const pickedActor = () => (picked ? stage.querySelector(".ps-actor.is-picked") : null);
  const pickedImage = () => pickedActor()?.querySelector(":scope > .ps-body > img") ?? null;
  const frameHandles = () => {
    if (!handles || !watch) return;
    const img = pickedImage();
    const box = img?.getBoundingClientRect();
    const shown = Boolean(box && box.width > 0 && stageShown());
    handles.hidden = !shown;
    if (handlesHow) handlesHow.hidden = !shown || placedOnce;
    if (!shown) return;
    const frame = watch.getBoundingClientRect();
    handles.style.left = box.left - frame.left + "px";
    handles.style.top = box.top - frame.top + "px";
    handles.style.width = box.width + "px";
    handles.style.height = box.height + "px";
  };
  // A picture enters as it is picked: the frame follows it till it stands.
  const settleHandles = () => {
    frameHandles();
    requestAnimationFrame(frameHandles);
    setTimeout(frameHandles, 350);
    setTimeout(frameHandles, 900);
  };
  afterInspect.push(settleHandles);
  afterPlay.push(settleHandles);
  window.addEventListener("resize", settleHandles);
  // One hand at a time: what it moves, from where, and the fingers down.
  let gesture = null;
  const fingers = new Map();
  // Fingers left down after a pinch, and when a hand last placed: neither is a tap or a swipe.
  const spent = new Set();
  let placedAt = 0;
  const apart = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const beginPlacing = (kind, event) => {
    const actor = pickedActor();
    const img = pickedImage();
    if (!actor || !img || !picked) return null;
    const box = img.getBoundingClientRect();
    const frame = stage.getBoundingClientRect();
    return {
      kind,
      actor,
      line: picked,
      box,
      frame,
      // The stage on a phone is a scaled miniature: a hand's pixels are fewer of its own.
      scale: frame.width / (stage.offsetWidth || frame.width),
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      dy: 0,
      factor: 1,
      from: Math.hypot(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2)) || 1,
      span: apart() || 1,
      moved: false,
    };
  };
  const showPlacing = () => {
    if (!gesture) return;
    const style = gesture.actor.style;
    style.translate = gesture.dx / gesture.scale + "px " + gesture.dy / gesture.scale + "px";
    style.scale = String(gesture.factor);
    frameHandles();
  };
  const unshowPlacing = (one) => {
    one.actor.style.translate = "";
    one.actor.style.scale = "";
  };
  const commitPlacing = (one) => {
    unshowPlacing(one);
    form.classList.remove("is-placing");
    if (one.moved) placedAt = Date.now();
    if (!one.moved || picked?.start !== one.line.start) return settleHandles();
    const attrs = readActor(one.line.source);
    const changes = {};
    if (one.kind === "move") {
      const x = (one.box.left + one.box.width / 2 + one.dx - one.frame.left) / one.frame.width;
      const y = (one.box.top + one.box.height / 2 + one.dy - one.frame.top) / one.frame.height;
      const place = nearestPlace(x, y);
      if (place !== (attrs.place || "center")) changes.place = place;
    } else {
      const size = nearestSize(typeof attrs.size === "string" ? attrs.size : "m", one.factor);
      if (size !== (attrs.size || "m")) changes.size = size;
    }
    placedOnce = true;
    if (Object.keys(changes).length > 0) change(changes);
    settleHandles();
  };
  // Down on the picked picture moves it; on a corner, or a second finger, sizes it.
  form.addEventListener("pointerdown", (event) => {
    if (!watch?.contains(event.target) || !stageShown()) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (picked && fingers.size === 2) {
      if (gesture) unshowPlacing(gesture);
      gesture = beginPlacing("size", event);
      if (gesture) gesture.from = 0;
      event.stopPropagation();
      return;
    }
    const corner = event.target.closest && event.target.closest("[data-handle]");
    const onPicked = event.target === pickedImage();
    if (!corner && !onPicked) return;
    gesture = beginPlacing(corner ? "size" : "move", event);
    if (!gesture) return;
    event.preventDefault();
    if (corner) event.stopPropagation();
  }, true);
  window.addEventListener("pointermove", (event) => {
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!gesture) return;
    if (gesture.kind === "move") {
      gesture.dx = event.clientX - gesture.x;
      gesture.dy = event.clientY - gesture.y;
      if (Math.hypot(gesture.dx, gesture.dy) > 4) gesture.moved = true;
    } else if (gesture.from === 0) {
      // A pinch: how far apart the fingers are now, against how far they started.
      gesture.factor = Math.max(0.15, apart() / gesture.span);
      if (Math.abs(gesture.factor - 1) > 0.04) gesture.moved = true;
    } else {
      const box = gesture.box;
      const now = Math.hypot(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2));
      gesture.factor = Math.max(0.15, now / gesture.from);
      if (Math.abs(gesture.factor - 1) > 0.04) gesture.moved = true;
    }
    if (!gesture.moved) return;
    form.classList.add("is-placing");
    event.preventDefault();
    showPlacing();
  }, { passive: false });
  const liftPlacing = (event) => {
    fingers.delete(event.pointerId);
    if (spent.delete(event.pointerId)) return event.stopPropagation();
    if (!gesture) return;
    const one = gesture;
    // A pinch ends with its first finger up; the other then does nothing.
    gesture = null;
    for (const id of fingers.keys()) spent.add(id);
    if (one.moved) event.stopPropagation();
    commitPlacing(one);
  };
  window.addEventListener("pointerup", liftPlacing, true);
  window.addEventListener("pointercancel", (event) => {
    fingers.delete(event.pointerId);
    if (!gesture) return;
    unshowPlacing(gesture);
    gesture = null;
    form.classList.remove("is-placing");
    settleHandles();
  }, true);
  // A drag ends in a click on the stage: it is not a tap.
  form.addEventListener("click", (event) => {
    if (watch?.contains(event.target) && Date.now() - placedAt < 400) event.stopPropagation();
  }, true);
  // Focused, the frame places by key: an arrow moves the picture a place, + and − size it.
  handles?.addEventListener("keydown", (event) => {
    if (!picked || event.metaKey || event.ctrlKey || event.altKey) return;
    const attrs = readActor(picked.source);
    const place = attrs.place || "center";
    const size = typeof attrs.size === "string" ? attrs.size : "m";
    const changes = {};
    if (event.key.startsWith("Arrow")) {
      const next = placeByKey(place, event.key);
      if (next !== place) changes.place = next;
    } else if (["+", "=", "-", "−"].includes(event.key)) {
      const next = sizeByKey(size, event.key);
      if (next !== size) changes.size = next;
    } else return;
    // The stage's own keys step the talk: not while the frame has them.
    event.preventDefault();
    event.stopPropagation();
    placedOnce = true;
    if (Object.keys(changes).length > 0) change(changes);
    settleHandles();
  });
  stage.addEventListener("dragstart", (event) => {
    if (event.target === pickedImage()) event.preventDefault();
  });
`;
