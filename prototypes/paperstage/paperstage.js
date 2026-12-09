// Paperstage renderer: layers that slide in from the edge they are attached to,
// stack at their anchor, and come off one by one. Plain DOM and the Web
// Animations API.
import { renderMarkdown } from "./markdown.js";
import { MOVES, ORIGINS, easingFor } from "./moves.js";
import { sideOf } from "./parse.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
/** Stages whose parts move smoothly instead of in stop-motion steps. */
const SMOOTH_STAGES = ["rizom"];
let smoothMoves = false;
const h = (tag, className, html) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (html !== undefined) el.innerHTML = html;
  return el;
};

/** The stages a paperstage can be dressed in. */
export const STAGES = ["paper", "night", "site", "rizom"];

/** The curtain's backdrop when a paperstage names none: the stage's own. The
 * rizom stage's night is its title screen, so it needs none. */
const DEFAULT_BACKDROP = { rizom: "none" };

const SLIDE_IN_MS = 850;
const SLIDE_OUT_MS = 650;
const SLIDE_IN = "cubic-bezier(0.22, 1, 0.36, 1)";
const SLIDE_OUT = "cubic-bezier(0.55, 0, 0.75, 0.1)";
const STAGGER_MS = 90;
const TURN_MS = 380;
const THREAD_MS = 1700;
const THREAD_BACK_MS = 900;
const THREAD_EASE = "cubic-bezier(0.45, 0, 0.25, 1)";
const SVG_NS = "http://www.w3.org/2000/svg";
/** How far the scene moves for a view, as a share of the stage's height. */
/** Each depth is a plane: a layer stands behind every layer of a nearer
 * plane, whatever order they came on in. */
const DEPTH_Z = { back: 0, middle: 200000, front: 400000 };
const VIEW_SHIFT = { down: -0.25, level: 0, up: 0.15 };

/** Off stage, beyond the edge a layer slides from. */
const OFFSTAGE = {
  left: "translate3d(-105vw, 0, 0)",
  right: "translate3d(105vw, 0, 0)",
  top: "translate3d(0, -105vh, 0)",
  bottom: "translate3d(0, 105vh, 0)",
};

function resolveSrc(src, base) {
  try {
    const url = new URL(src, base);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : "";
  } catch {
    return "";
  }
}

/** Build the DOM for one face. Returns its parts, each a layer. */
function renderFace(face, faceEl, base, actorsById = new Map()) {
  const parts = [];
  const anchors = new Map();

  for (const spec of face.parts) {
    const part = h("div", `part ${spec.kind}`);
    const body = h("div", "part-body");
    part.append(body);
    let anchor = null;

    if (spec.kind === "thread") {
      if (spec.straight) part.classList.add("straight");
      // A main strand, a finer one beside it and two tendrils, drawn later
      // between the two layers it names.
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("aria-hidden", "true");
      for (const kind of ["main", "fine", "tendril", "tendril"]) {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("class", `strand ${kind}`);
        path.setAttribute("pathLength", "1");
        svg.append(path);
      }
      body.append(svg);
      faceEl.append(part);
    } else if (spec.kind === "block") {
      body.innerHTML = renderMarkdown(spec.markdown);
      if (spec.heading) part.classList.add("heading");
      anchor = anchors.get(spec.place);
      if (!anchor) {
        anchor = h("div", "anchor");
        anchor.dataset.place = spec.place;
        anchors.set(spec.place, anchor);
        faceEl.append(anchor);
      }
      anchor.append(part);
    } else {
      const img = h("img");
      img.src = resolveSrc(spec.src, base);
      img.alt = spec.alt;
      img.draggable = false;
      body.append(img);
      part.dataset.size = spec.size;
      part.dataset.place = spec.place;
      const parent = spec.on ? actorsById.get(spec.on) : null;
      if (parent) part.classList.add("child");
      (parent?.body ?? faceEl).append(part);
      if (spec.id) actorsById.set(spec.id, { body, spec });
      if (parent) spec.parent = parent.spec;
    }
    parts.push({ spec, el: part, body, anchor, state: "init", rank: 0 });
  }
  return parts;
}

/** Final look of a part, for print. */
function applyStatic(part) {
  const { spec, body } = part;
  if (spec.kind === "thread") {
    part.el.style.display = "none";
    return;
  }
  if (spec.leave !== undefined) {
    part.el.style.display = "none";
    return;
  }
  if (!spec.enter) return;
  const move = MOVES[spec.enter];
  const frames = move.frames;
  body.style.transformOrigin = ORIGINS[spec.pivot ?? move.pivot ?? "center"];
  Object.assign(body.style, { ...frames[frames.length - 1], offset: "" });
}

/** The edge a layer slides from and back to: its own unless it names one. */
const sideFor = (spec) => spec.from ?? sideOf(spec.place);

/**
 * Move a layer on or off. A layer slides from its edge unless it names a
 * move of its own; a counter's sides turn, narrowing to the edge and opening.
 */
function setLayer(layer, target, { animate, delay, turn }) {
  if (layer.state === target) return;
  // The first placing is never animated.
  const motion = animate && layer.state !== "init" && !reducedMotion.matches;
  layer.state = target;
  const { spec, body } = layer;
  for (const animation of body.getAnimations()) animation.cancel();
  const on = target === "on";
  layer.el.classList.toggle("is-on", on);

  if (spec.kind === "thread") {
    // Its strands show it or hide it; a back side's thread must not inherit
    // the hidden face.
    body.style.visibility = "visible";
    const strands = [...body.querySelectorAll("path")];
    strands.forEach((path, i) => {
      for (const animation of path.getAnimations()) animation.cancel();
      path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: motion ? (on ? THREAD_MS : THREAD_BACK_MS) : 0,
        delay: motion ? delay + (on ? i * 260 : (strands.length - i) * 80) : 0,
        easing: THREAD_EASE,
        fill: "both",
        direction: on ? "normal" : "reverse",
      });
    });
    return;
  }

  // A child that comes with its parent moves with it.
  if (spec.parent && spec.beat === spec.parent.beat && !spec.enter && on) {
    body.animate([{ transform: "none" }], { duration: 0, fill: "forwards" });
    return;
  }

  if (turn) {
    const frames = [
      { transform: "scaleX(1) skewY(0deg)", visibility: "visible" },
      { transform: "scaleX(0.04) skewY(-2deg)", visibility: "visible" },
    ];
    body.style.transformOrigin = "50% 50%";
    body.animate(on ? [...frames].reverse() : frames, {
      duration: motion ? TURN_MS : 0,
      delay: motion && on ? TURN_MS : 0,
      easing: "steps(5, end)",
      fill: "both",
    });
    if (!on)
      body.animate([{ visibility: "hidden" }], {
        duration: 0,
        delay: motion ? TURN_MS : 0,
        fill: "forwards",
      });
    return;
  }

  const named = on ? spec.enter : (spec.exit ?? spec.enter);
  if (named && named !== "none") {
    const move = MOVES[named];
    body.style.transformOrigin = ORIGINS[spec.pivot ?? move.pivot ?? "center"];
    const animation = body.animate(move.frames, {
      duration: motion ? move.duration : 0,
      delay: motion ? delay : 0,
      easing: smoothMoves ? "cubic-bezier(0.22, 1, 0.36, 1)" : easingFor(move),
      fill: "both",
      direction: on ? "normal" : "reverse",
    });
    if (on && move.loop && !reducedMotion.matches) {
      animation.finished
        .then(() => {
          if (layer.state !== "on") return;
          body.animate(move.loop, {
            duration: 700,
            iterations: Infinity,
            easing: "steps(4, end)",
            composite: "add",
          });
        })
        .catch(() => {});
    }
    return;
  }

  const offstage = {
    transform: OFFSTAGE[sideFor(spec)],
    visibility: "visible",
  };
  const onstage = { transform: "translate3d(0, 0, 0)", visibility: "visible" };
  body.animate(on ? [offstage, onstage] : [onstage, offstage], {
    duration: motion ? (on ? SLIDE_IN_MS : SLIDE_OUT_MS) : 0,
    delay: motion ? delay : 0,
    easing: on ? SLIDE_IN : SLIDE_OUT,
    fill: "both",
  });
  if (!on)
    body.animate([{ visibility: "hidden" }], {
      duration: 0,
      delay: motion ? SLIDE_OUT_MS + delay : 0,
      fill: "forwards",
    });
}

/** How far back a layer stands in its stack: 0 in front. */
function setRank(layer, rank, animate, dark = false) {
  if (layer.rank === rank) return;
  layer.rank = rank;
  const { body } = layer;
  body.style.transition = animate && !reducedMotion.matches ? "" : "none";
  layer.el.classList.toggle("is-back", rank > 0);
  if (dark) {
    // What is lit is what matters now: the layers behind stay where they
    // are and go dark; text behind still rises out of the way.
    const text = layer.spec.kind === "block";
    body.style.scale =
      rank && !text ? String(1 - Math.min(rank, 3) * 0.03) : "";
    body.style.translate = rank && text ? `0 ${-rank * 9}vh` : "";
    body.style.filter = rank
      ? text
        ? `opacity(${Math.max(0.18, 1 - rank * 0.55)})`
        : `brightness(${Math.max(0.16, 0.42 - (rank - 1) * 0.12)}) saturate(0.5)`
      : "";
    return;
  }
  // Text behind rises clearly above the front line, smaller and fainter, so
  // a stack of lines reads one behind the other; a cut-out behind shrinks,
  // dims and rises a little.
  const text = layer.spec.kind === "block";
  body.style.scale = rank
    ? String(Math.max(0.55, 1 - rank * (text ? 0.12 : 0.08)))
    : "";
  body.style.translate = rank ? `0 ${-rank * (text ? 10 : 1.6)}vh` : "";
  body.style.filter = rank
    ? text
      ? `opacity(${Math.max(0.25, 1 - rank * 0.38)}) blur(${rank * 0.5}px)`
      : `brightness(${Math.max(0.5, 1 - rank * 0.14)}) saturate(${Math.max(0.4, 1 - rank * 0.2)})`
    : "";
  layer.el.classList.toggle("is-back", rank > 0);
}

export class Paperstage {
  constructor(root, model, { base, mode, stage, backdrop }) {
    // The stage it is dressed in, and the curtain's backdrop: the file's
    // choice unless the address overrides it.
    const stageName = stage ?? model.meta.stage ?? "paper";
    this.stageName = STAGES.includes(stageName) ? stageName : "paper";
    smoothMoves = SMOOTH_STAGES.includes(this.stageName);
    if (this.stageName !== stageName)
      model.warnings.push(`Unknown stage "${stageName}", using "paper".`);
    this.backdrop =
      backdrop ??
      model.meta.backdrop ??
      DEFAULT_BACKDROP[this.stageName] ??
      "ridges";
    this.root = root;
    this.model = model;
    this.base = base;
    this.mode = mode;
    this.screens = model.screens;
    this.steps = [];
    for (const entry of model.path) {
      if (entry.recall) {
        const previous = this.steps[this.steps.length - 1];
        this.steps.push({ ...previous, recall: entry.screen });
        continue;
      }
      const s = entry.screen;
      const screen = this.screens[s];
      screen.arrival = this.steps.length;
      screen.faces.forEach((face, f) => {
        for (let beat = 0; beat <= face.beats; beat++)
          this.steps.push({ s, face: f, beat });
      });
    }
    this.position = 0;
    this.detail = null;
    this.build();
    this.schedule();
  }

  build() {
    this.root.innerHTML = "";
    this.stageEl = h("div", "stage");
    this.stageEl.dataset.mode = this.mode;
    this.root.dataset.stage = this.stageName;

    // Everything that plays stands in one world; a view moves it up or down
    // as flown scenery moves, while the words stay where they are.
    this.worldEl = h("div", "world");
    this.stageEl.append(this.worldEl);
    let view = "level";
    for (const screen of this.screens) {
      view = screen.view ?? view;
      screen.viewIs = view;
    }
    if (this.screens.some((screen) => screen.view))
      this.worldEl.classList.add("tall");

    // The rizom stage stands flats in depth, scenery that moves with a view,
    // and hangs one lamp. It has no frame: the night runs to the edges.
    if (this.stageName === "rizom") {
      const back = h("div", "set");
      back.setAttribute("aria-hidden", "true");
      for (const flat of ["far", "middle"])
        back.append(h("div", `flat flat-${flat}`));
      this.worldEl.append(back);
      this.lampEl = h("div", "lamp");
      this.lampEl.setAttribute("aria-hidden", "true");
    }

    // Every layer of every screen, in one scene. An actor may stand on one
    // from an earlier screen, so the names are the paperstage's, not the face's.
    this.layers = [];
    this.detailLayers = [];
    this.actorsById = new Map();
    let act = 0;
    this.screens.forEach((screen) => {
      if (screen.title) screen.act = String(++act).padStart(2, "0");
    });
    this.screens.forEach((screen, j) => {
      const faces = this.renderScreen(screen, j);
      faces.forEach((parts, f) =>
        parts.forEach((layer) =>
          this.layers.push({ ...layer, screen: j, face: f }),
        ),
      );
      screen.details.forEach((detail, d) => {
        const detailParts = this.renderScreen(detail, j, true)[0] ?? [];
        detailParts.forEach((layer) =>
          this.detailLayers.push({ ...layer, screen: j, detail: d, face: 0 }),
        );
      });
    });
    // The records above are copies: point the DOM bookkeeping at them.
    for (const layer of [...this.layers, ...this.detailLayers])
      layer.el._layer = layer;

    if (this.lampEl) {
      this.lampEl.classList.add("fixed");
      this.worldEl.append(this.lampEl);
    }
    this.controls = h("nav", "controls");
    this.root.append(this.stageEl, this.controls, this.renderPrint());
    new ResizeObserver(() => this.routeThreads()).observe(this.stageEl);
    new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        "--controls-height",
        `${this.controls.offsetHeight}px`,
      );
    }).observe(this.controls);
    this.bindInput();
  }

  renderScreen(screen, index, isDetail = false) {
    const scene = h("section", isDetail ? "scene detail" : "scene");
    scene.id = isDetail ? screen.id : `screen-${index}`;
    scene.setAttribute("aria-label", screen.label || this.model.meta.title);
    if (!screen.title && !isDetail) scene.classList.add("curtain");
    this.worldEl.append(scene);
    const faces = screen.faces.map((face, f) => {
      const faceEl = h("div", `face ${f === 0 ? "front" : "back"}`);
      scene.append(faceEl);
      const parts = renderFace(face, faceEl, this.base, this.actorsById);
      if (screen.act && !isDetail)
        for (const part of parts)
          if (part.spec.heading) {
            part.el.dataset.act = screen.act;
            part.el.style.setProperty("--act", `"${screen.act} — "`);
          }
      // A counter's back keeps its heading's place: the words it brings sit
      // under the act label, which stays through the turn.
      const heading = f > 0 && screen.faces[0].parts.find((p) => p.heading);
      const anchor =
        heading &&
        faceEl.querySelector(`:scope > .anchor[data-place="${heading.place}"]`);
      if (anchor) {
        const spacer = h("div", "part block heading spacer");
        spacer.innerHTML = `<div class="part-body">${renderMarkdown(heading.markdown)}</div>`;
        spacer.style.visibility = "hidden";
        spacer.setAttribute("aria-hidden", "true");
        if (screen.act) spacer.style.setProperty("--act", `"${screen.act} — "`);
        anchor.prepend(spacer);
      }
      if (!screen.title && !isDetail && f === 0) {
        const backdrop = this.renderBackdrop(faceEl);
        if (backdrop) parts.unshift(backdrop);
        // The title card: what the curtain says, under its maker's name.
        for (const part of parts)
          if (part.spec.kind === "block") {
            part.el.classList.add("title-card");
            const maker = this.model.meta.author;
            if (maker)
              part.el.style.setProperty("--maker", JSON.stringify(maker));
          }
      }
      return parts;
    });
    return faces;
  }

  /** The curtain's backdrop: a layer of its own, rising from below. */
  renderBackdrop(faceEl) {
    if (this.backdrop === "none") return null;
    const part = h("div", "part backdrop-layer");
    const body = h("div", "part-body");
    part.append(body);
    if (this.backdrop === "ridges") {
      for (const depth of [3, 2, 1]) {
        const ridge = h("div", `ridge ridge-${depth}`);
        ridge.setAttribute("aria-hidden", "true");
        body.append(ridge);
      }
    } else {
      const src = resolveSrc(this.backdrop, this.base);
      if (!src) {
        this.model.warnings.push(
          `Backdrop "${this.backdrop}" is not an image; none shown.`,
        );
        return null;
      }
      const image = h("img", "backdrop");
      image.src = src;
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      body.append(image);
    }
    faceEl.prepend(part);
    return {
      spec: {
        kind: "backdrop",
        place: "bottom",
        beat: 0,
        order: -2,
        from: "bottom",
      },
      el: part,
      body,
      anchor: null,
      state: "init",
      rank: 0,
    };
  }

  renderPrint() {
    const outline = h("div", "print-outline");
    const page = (screen, faceIndex) => {
      const pageEl = h(
        "section",
        screen.title ? "print-page" : "print-page curtain",
      );
      const faceEl = h("div", "face front");
      pageEl.append(faceEl);
      renderFace(screen.faces[faceIndex], faceEl, this.base).forEach(
        applyStatic,
      );
      outline.append(pageEl);
    };
    for (const screen of this.screens) {
      screen.faces.forEach((_, f) => page(screen, f));
      for (const detail of screen.details)
        detail.faces.forEach((_, f) => page(detail, f));
    }
    return outline;
  }

  /** The step index where screen j shows face f at beat b. */
  stepOf(j, f, b) {
    return this.steps.findIndex(
      (step) =>
        step.s === j &&
        step.face === f &&
        step.beat === b &&
        step.recall === undefined,
    );
  }

  /**
   * When each layer comes and goes, as step indices: it is on from \`on\`
   * until \`off\`. A layer goes when its screen moves on, unless it is kept;
   * on its own leave beat; when a later cue removes it by name; when a
   * counter turns away from its side; or when a screen clears the stage.
   */
  schedule() {
    const total = this.steps.length;
    const ends = this.screens.map((_, j) => {
      const arrival = this.screens[j].arrival;
      if (arrival === undefined) return -1;
      let i = arrival;
      while (i < total && this.steps[i].s === j) i++;
      return i;
    });
    const removals = [];
    const clears = [];
    this.screens.forEach((screen, k) => {
      if (screen.arrival === undefined) return;
      if (screen.clear) clears.push(screen.arrival);
      screen.faces.forEach((face, f) =>
        (face.removes ?? []).forEach((r) =>
          removals.push({ name: r.name, at: this.stepOf(k, f, r.beat) }),
        ),
      );
    });

    for (const layer of this.layers) {
      const screen = this.screens[layer.screen];
      const { spec } = layer;
      layer.on = this.stepOf(layer.screen, layer.face, spec.beat);
      if (layer.on === -1) {
        layer.on = Infinity;
        layer.off = Infinity;
        continue;
      }
      const kept =
        spec.keep ||
        (spec.parent?.keep ?? false) ||
        screen.role === "context" ||
        screen.move === "stay" ||
        screen.move === "fold";
      const offs = [];
      if (!kept) offs.push(ends[layer.screen]);
      if (spec.leave !== undefined)
        offs.push(this.stepOf(layer.screen, layer.face, spec.leave));
      const turns = screen.role === "counter" && screen.faces.length > 1;
      if (turns && layer.face === 0 && !spec.heading) {
        offs.push(this.stepOf(layer.screen, 1, 0));
        layer.turnsOff = true;
      }
      if (turns && layer.face === 1) layer.turnsOn = true;
      const name = spec.id ?? spec.parent?.id;
      for (const r of removals)
        if (name && r.name === name && r.at > layer.on) offs.push(r.at);
      if (kept) for (const at of clears) if (at > layer.on) offs.push(at);
      layer.off = Math.min(total, ...offs.filter((i) => i >= 0));
      // The step a layer stands at in a recall: as its screen last showed it.
      layer.recallOn =
        layer.on < ends[layer.screen] && layer.off >= ends[layer.screen];
    }
  }

  get step() {
    return this.steps[this.position];
  }

  /** Which layers are on at a step, and which are recalled to the front. */
  onAt(k) {
    const step = this.steps[k];
    const states = this.layers.map((layer) => {
      const on = layer.on <= k && k < layer.off;
      const recalled =
        step.recall !== undefined &&
        layer.screen === step.recall &&
        layer.recallOn;
      return { layer, on: on || recalled, front: recalled };
    });
    // A thread is drawn only while both the layers it joins stand.
    const standing = new Set(
      states
        .filter((s) => s.on && s.layer.spec.kind !== "thread")
        .map((s) => s.layer.spec.id)
        .filter(Boolean),
    );
    for (const state of states)
      if (state.layer.spec.kind === "thread")
        state.on =
          state.on && state.layer.spec.ends.every((n) => standing.has(n));
    return states;
  }

  /** The layer a name points at now: the standing one, else the last. */
  named(name) {
    const all = this.layers.filter(
      (l) => l.spec.id === name && l.spec.kind !== "thread",
    );
    return all.findLast((l) => l.state === "on") ?? all[all.length - 1];
  }

  /** Lay every thread's strands between the layers it joins. */
  routeThreads() {
    if (!this.layers) return;
    // Threads are drawn in the world, so they move with it.
    const box = this.worldEl.getBoundingClientRect();
    for (const layer of this.layers) {
      if (layer.spec.kind !== "thread") continue;
      const ends = layer.spec.ends.map((name) => this.named(name));
      if (ends.some((end) => !end)) continue;
      const [a, b] = ends.map((end) => {
        const r = end.el.getBoundingClientRect();
        return {
          x: r.left - box.left + r.width / 2,
          y: r.top - box.top + r.height / 2,
          w: r.width / 2,
          h: r.height / 2,
        };
      });
      const paths = layer.body.querySelectorAll("path");
      const strands = threadStrands(
        a,
        b,
        layer.spec.straight,
        layer.spec.id ?? layer.spec.ends.join(">"),
      );
      paths.forEach((path, i) => path.setAttribute("d", strands[i] ?? ""));
    }
  }

  /** Move the world to a view: the scenery travels, the words stay put. */
  setView(view, animate) {
    const height = this.stageEl.clientHeight;
    this.viewTarget = (VIEW_SHIFT[view] ?? 0) * height;
    const world = this.worldEl;
    world.style.setProperty("--below", `${-VIEW_SHIFT.down * height}px`);
    world.style.setProperty("--above", `${VIEW_SHIFT.up * height}px`);
    world.style.setProperty("--stage-h", `${height}px`);
    world.classList.toggle("still", !animate || reducedMotion.matches);
    world.style.setProperty("--view", `${this.viewTarget}px`);
  }

  /** Where the world stands now, mid-move or not. */
  viewNow() {
    const transform = getComputedStyle(this.worldEl).transform;
    return transform && transform !== "none" ? new DOMMatrix(transform).m42 : 0;
  }

  /** The lamp follows what just came on; a detail or the curtain is lit in the middle. */
  aimLamp(states, k) {
    if (!this.lampEl) return;
    const step = this.steps[k];
    let x = 50;
    let y = 50;
    const screen = this.screens[step.s];
    const lit = states.filter(
      ({ layer, on, front }) =>
        on && (front || layer.on === k) && layer.spec.kind === "actor",
    );
    if (this.detail === null && screen.title && lit.length) {
      const box = this.stageEl.getBoundingClientRect();
      // Aim where they will stand once the view has moved, not where they are.
      const moving = this.viewTarget - this.viewNow();
      const rects = lit.map(({ layer }) => layer.el.getBoundingClientRect());
      const left = Math.min(...rects.map((r) => r.left));
      const right = Math.max(...rects.map((r) => r.right));
      const top = Math.min(...rects.map((r) => r.top)) + moving;
      const bottom = Math.max(...rects.map((r) => r.bottom)) + moving;
      x = (((left + right) / 2 - box.left) / box.width) * 100;
      y = (((top + bottom) / 2 - box.top) / box.height) * 100;
    } else if (this.detail === null && screen.title && this.lampAt) {
      ({ x, y } = this.lampAt);
    }
    this.lampAt = { x, y };
    this.stageEl.style.setProperty("--lamp-x", `${x.toFixed(1)}%`);
    this.stageEl.style.setProperty("--lamp-y", `${y.toFixed(1)}%`);
  }

  apply({ animate = true } = {}) {
    const k = this.position;
    const step = this.step;
    const states = this.onAt(k);

    // Who enters now, in order, so the scene assembles rather than appears.
    let entering = 0;
    const sorted = [...states].sort(
      (a, b) =>
        a.layer.on - b.layer.on || a.layer.spec.order - b.layer.spec.order,
    );
    // Words arriving where words are leaving wait until the old ones clear.
    const clearing = new Set(
      states
        .filter(
          ({ layer, on }) =>
            !on && layer.state === "on" && layer.spec.kind === "block",
        )
        .map(({ layer }) => layer.spec.place),
    );
    for (const { layer, on } of sorted) {
      const coming = on && layer.state !== "on";
      const waits =
        coming &&
        animate &&
        layer.spec.kind === "block" &&
        clearing.has(layer.spec.place);
      setLayer(layer, on ? "on" : "off", {
        animate,
        delay: coming
          ? (waits ? SLIDE_OUT_MS * 0.7 : 0) + entering++ * STAGGER_MS
          : 0,
        // A counter's cut-outs turn while their screen shows; with it, they
        // slide. Words slide as any narration does, and a front part that
        // names its exit leaves by it.
        turn:
          layer.spec.kind !== "block" &&
          (layer.turnsOn || (layer.turnsOff && !layer.spec.exit)) &&
          step.s === layer.screen &&
          step.recall === undefined,
      });
    }

    this.routeThreads();

    // Stacks: at each anchor the newest group stands in front, the rest behind.
    // A detail or a recall stands in front of everything.
    // A screen's layers stand together, both sides of a counter included.
    const groupKey = (layer) => `${layer.screen}`;
    // The heading names its screen and is never pushed back.
    const unranked = (layer) =>
      layer.spec.kind === "backdrop" ||
      layer.spec.kind === "thread" ||
      layer.spec.heading ||
      layer.spec.parent;
    const height = (state) =>
      (state.front ? 1e6 : 0) +
      (state.layer.on === Infinity ? 0 : state.layer.on);
    const spots = new Map();
    for (const state of states) {
      if (!state.on || unranked(state.layer)) continue;
      const spot = state.layer.spec.place;
      const list = spots.get(spot) ?? [];
      list.push(state);
      spots.set(spot, list);
    }
    const overlay = this.detail !== null || step.recall !== undefined;
    for (const state of states) {
      const { layer } = state;
      if (!state.on) continue;
      let rank = 0;
      if (!unranked(layer)) {
        const list = spots.get(layer.spec.place) ?? [];
        const groups = [
          ...new Set(
            [...list]
              .sort((a, b) => height(b) - height(a))
              .map((s) => groupKey(s.layer)),
          ),
        ];
        rank = groups.indexOf(groupKey(layer));
      }
      if (overlay && !state.front) rank += 1;
      setRank(layer, rank, animate, this.stageName === "rizom");
      const z =
        10 +
        DEPTH_Z[layer.spec.depth ?? "middle"] +
        Math.round(height(state)) * 10 +
        (layer.spec.order ?? 0);
      layer.el.style.zIndex = String(z);
      if (layer.anchor)
        layer.anchor.style.zIndex = String(
          Math.max(Number(layer.anchor.style.zIndex) || 0, z),
        );
    }
    for (const { layer, on } of states)
      if (
        !on &&
        layer.anchor &&
        ![...layer.anchor.children].some((c) => c._layer?.state === "on")
      )
        layer.anchor.style.zIndex = "";

    // The frame and the scenery come on with the first screen, not before.
    this.stageEl.classList.toggle("opening", !this.screens[step.s].title);
    this.applyDetails(animate);
    this.setView(this.screens[step.s].viewIs, animate);
    this.aimLamp(states, k);
    this.renderControls();
    const screen = this.screens[step.s];
    const id =
      this.detail !== null
        ? screen.details[this.detail].id
        : screen.title
          ? screen.id
          : "";
    history.replaceState(
      null,
      "",
      id ? `#${id}` : location.pathname + location.search,
    );
    document.title = `${screen.label || this.model.meta.title} · Paperstage`;
  }

  applyDetails(animate) {
    let entering = 0;
    for (const layer of this.detailLayers) {
      const open = layer.screen === this.step.s && this.detail === layer.detail;
      setLayer(layer, open ? "on" : "off", {
        animate,
        delay: open && layer.state !== "on" ? entering++ * STAGGER_MS : 0,
        turn: false,
      });
      if (open) layer.el.style.zIndex = String(2e7 + (layer.spec.order ?? 0));
    }
  }

  go(position, { animate = true } = {}) {
    const clamped = Math.max(0, Math.min(this.steps.length - 1, position));
    const near = Math.abs(clamped - this.position) === 1;
    this.position = clamped;
    this.detail = null;
    this.apply({ animate: animate && near });
  }

  next() {
    if (this.detail !== null) {
      const details = this.screens[this.step.s].details;
      if (this.detail + 1 < details.length)
        return this.openDetail(this.detail + 1);
      return this.closeOverlays();
    }
    this.go(this.position + 1);
  }

  prev() {
    if (this.detail !== null) {
      if (this.detail > 0) return this.openDetail(this.detail - 1);
      return this.closeOverlays();
    }
    this.go(this.position - 1);
  }

  jump(screenIndex) {
    const screen = this.screens[screenIndex];
    if (screen && screen.arrival !== undefined) this.go(screen.arrival);
  }

  openDetail(index = 0) {
    const details = this.screens[this.step.s].details;
    if (!details[index]) return;
    this.detail = index;
    this.apply();
  }

  closeOverlays() {
    if (this.detail === null) return;
    this.detail = null;
    this.apply();
  }

  setMode(mode) {
    this.mode = mode;
    this.stageEl.dataset.mode = mode;
    this.root.dataset.mode = mode;
    const url = new URL(location.href);
    if (mode === "present") url.searchParams.set("mode", "present");
    else url.searchParams.delete("mode");
    history.replaceState(null, "", url);
    this.renderControls();
  }

  nextLabel() {
    const step = this.steps[this.position + 1];
    if (this.detail !== null) return "Next detail";
    if (!step) return "End";
    if (step.recall !== undefined)
      return `Recall: ${this.screens[step.recall].label || this.model.meta.title}`;
    if (step.s === this.step.s && this.step.recall === undefined)
      return step.face !== this.step.face ? "Turn over ↻" : "Continue";
    const title = this.screens[step.s].label;
    return title ? `Next: ${title}` : "Next";
  }

  renderControls() {
    const c = this.controls;
    c.innerHTML = "";
    const button = (label, onClick, className = "") => {
      const b = h("button", className);
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", (event) => {
        event.stopPropagation();
        onClick();
      });
      return b;
    };
    const { s } = this.step;
    const screen = this.screens[s];
    const nav = h("div", "nav");
    nav.append(button("←", () => this.prev(), "prev"));
    const nextButton = button(
      `${this.nextLabel()} →`,
      () => this.next(),
      "next",
    );
    nextButton.disabled =
      this.position === this.steps.length - 1 && this.detail === null;
    nav.append(nextButton);
    c.append(nav);

    const extra = h("div", "extra");
    if (this.detail !== null) {
      extra.append(
        button(
          `↑ Back to ${screen.label || "the stage"}`,
          () => this.closeOverlays(),
          "back",
        ),
      );
    } else {
      screen.details.forEach((detail, d) =>
        extra.append(
          button(`↓ ${detail.label}`, () => this.openDetail(d), "detail"),
        ),
      );
    }
    c.append(extra);

    const meta = h("div", "meta");
    const dots = h("div", "dots");
    this.screens.forEach((sc, j) => {
      const dot = button("", () => this.jump(j), j === s ? "dot on" : "dot");
      dot.title = sc.label || this.model.meta.title;
      dot.setAttribute("aria-label", dot.title);
      dots.append(dot);
    });
    meta.append(dots);
    if (this.model.warnings.length) {
      const warn = h("span", "warnings", `${this.model.warnings.length} ⚠`);
      warn.title = this.model.warnings.join("\n");
      meta.append(warn);
    }
    meta.append(
      button(this.mode === "present" ? "Reading mode" : "Present ▶", () =>
        this.setMode(this.mode === "present" ? "reading" : "present"),
      ),
    );
    meta.append(button("◐", toggleTheme, "theme"));
    c.append(meta);
  }

  bindInput() {
    document.addEventListener("keydown", (event) => {
      if (
        event.target instanceof HTMLElement &&
        /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)
      )
        return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key;
      if (key === "ArrowRight" || key === " " || key === "PageDown")
        this.next();
      else if (key === "ArrowLeft" || key === "PageUp" || key === "Backspace")
        this.prev();
      else if (key === "ArrowDown")
        this.detail === null ? this.openDetail(0) : this.next();
      else if (key === "ArrowUp" || key === "Escape") this.closeOverlays();
      else if (/^[0-9]$/.test(key)) this.jump(Number(key));
      else if (key === "Home") this.go(0);
      else if (key === "End") this.go(this.steps.length - 1);
      else if (key === "p")
        this.setMode(this.mode === "present" ? "reading" : "present");
      else if (key === "t") toggleTheme();
      else if (key === "f")
        document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen();
      else return;
      event.preventDefault();
    });

    let start = null;
    this.stageEl.addEventListener("pointerdown", (event) => {
      start = { x: event.clientX, y: event.clientY };
    });
    this.stageEl.addEventListener("pointerup", (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return;
      if (Math.abs(dx) > Math.abs(dy)) dx < 0 ? this.next() : this.prev();
      else if (dy < 0)
        this.openDetail(this.detail === null ? 0 : this.detail + 1);
      else this.closeOverlays();
    });
  }

  start(hash) {
    let position = 0;
    let detail = null;
    if (hash) {
      this.screens.forEach((screen) => {
        if (screen.id === hash && screen.arrival !== undefined)
          position = screen.arrival;
        screen.details.forEach((d, i) => {
          if (d.id === hash && screen.arrival !== undefined) {
            position = screen.arrival;
            detail = i;
          }
        });
      });
    }
    this.position = position;
    this.detail = detail;
    this.root.dataset.mode = this.mode;
    this.apply({ animate: false });
  }
}

export function toggleTheme() {
  const html = document.documentElement;
  const current =
    html.dataset.theme ??
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  html.dataset.theme = current === "dark" ? "light" : "dark";
  localStorage.setItem("paperstage-theme", html.dataset.theme);
}

/** A small deterministic random, so a thread looks the same on every showing. */
function seeded(text) {
  let seed = 0;
  for (const char of text) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Where the line between two boxes leaves the first one, a little inside its edge. */
function exitPoint(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const scale = Math.min(
    dx ? from.w / Math.abs(dx) : Infinity,
    dy ? from.h / Math.abs(dy) : Infinity,
    1,
  );
  return { x: from.x + dx * scale * 0.7, y: from.y + dy * scale * 0.7 };
}

/**
 * The strands of a thread between two boxes: a main strand that sags like a
 * root, a finer one that wanders beside it, and two tendrils branching off.
 */
function threadStrands(a, b, straight, seedText) {
  const random = seeded(seedText);
  const p0 = exitPoint(a, b);
  const p3 = exitPoint(b, a);
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  // A root sags; the flatter it runs, the deeper it dips, as roots under
  // the ground between two trunks do.
  const sag = straight
    ? 0
    : length * (0.16 + 0.18 * (Math.abs(dx) / length)) + 12;
  const curve = (wander) => {
    const w1 = (random() - 0.5) * wander;
    const w2 = (random() - 0.5) * wander;
    return [
      p0,
      { x: p0.x + dx * 0.3 + nx * w1, y: p0.y + dy * 0.3 + sag + ny * w1 },
      { x: p0.x + dx * 0.7 + nx * w2, y: p0.y + dy * 0.7 + sag + ny * w2 },
      p3,
    ];
  };
  const at = ([q0, q1, q2, q3], t) => {
    const u = 1 - t;
    const f = (k) =>
      u * u * u * q0[k] +
      3 * u * u * t * q1[k] +
      3 * u * t * t * q2[k] +
      t * t * t * q3[k];
    return { x: f("x"), y: f("y") };
  };
  const d = (q) =>
    `M${q[0].x.toFixed(1)} ${q[0].y.toFixed(1)} C${q
      .slice(1)
      .map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ")}`;
  const main = curve(straight ? 0 : length * 0.12);
  const fine = curve(straight ? length * 0.03 : length * 0.3);
  if (straight) return [d(main), d(fine), "", ""];
  const tendril = (t) => {
    const start = at(main, t);
    const side = random() < 0.5 ? -1 : 1;
    const reach = 18 + random() * 34;
    const end = {
      x: start.x + nx * side * reach + dx * 0.04,
      y: start.y + ny * side * reach + Math.abs(reach) * 0.4,
    };
    const mid = {
      x: (start.x + end.x) / 2 + (random() - 0.5) * 14,
      y: (start.y + end.y) / 2 + (random() - 0.5) * 14,
    };
    return `M${start.x.toFixed(1)} ${start.y.toFixed(1)} Q${mid.x.toFixed(1)} ${mid.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  };
  return [
    d(main),
    d(fine),
    tendril(0.32 + random() * 0.1),
    tendril(0.62 + random() * 0.1),
  ];
}
