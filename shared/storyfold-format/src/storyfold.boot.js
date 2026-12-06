/**
 * Storyfold renderer, served at /scripts/storyfold.js on routes that render the
 * storyfold-detail template. The page reads as an outline without it; it turns
 * the outline into the live storyfold: layers that slide in from the edge they
 * are attached to, stack at their anchor with the newest in front, and come
 * off one by one, revealing what stands behind.
 *
 * Plain DOM and the Web Animations API.
 */
(() => {
  "use strict";

  const FRAME_MS = 83;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Each move is an entrance, from "not there" to "in place"; an exit plays a
  // move in reverse. All but `fade` are stepped at about 12 frames a second.
  const MOVES = {
    none: { duration: 0, frames: [{ opacity: 0 }, { opacity: 1 }] },
    fade: {
      duration: 350,
      smooth: true,
      frames: [{ opacity: 0 }, { opacity: 1 }],
    },
    drop: {
      duration: 750,
      frames: [
        { opacity: 0, transform: "translateY(-120vh) rotate(-10deg)" },
        {
          opacity: 1,
          transform: "translateY(-110vh) rotate(-10deg)",
          offset: 0.04,
        },
        { transform: "translateY(0) rotate(5deg)", offset: 0.6 },
        { transform: "translateY(-7%) rotate(-2deg)", offset: 0.8 },
        { opacity: 1, transform: "translateY(0) rotate(0deg)" },
      ],
    },
    pop: {
      duration: 420,
      frames: [
        { opacity: 0, transform: "scale(0)" },
        { opacity: 1, transform: "scale(1.25)", offset: 0.55 },
        { transform: "scale(0.92)", offset: 0.8 },
        { opacity: 1, transform: "scale(1)" },
      ],
    },
    "slide-left": {
      duration: 800,
      frames: [
        { opacity: 1, transform: "translateX(120vw) rotate(4deg)" },
        { transform: "translateX(-6%) rotate(-3deg)", offset: 0.75 },
        { opacity: 1, transform: "translateX(0) rotate(0deg)" },
      ],
    },
    "slide-right": {
      duration: 800,
      frames: [
        { opacity: 1, transform: "translateX(-120vw) rotate(-4deg)" },
        { transform: "translateX(6%) rotate(3deg)", offset: 0.75 },
        { opacity: 1, transform: "translateX(0) rotate(0deg)" },
      ],
    },
    rise: {
      duration: 750,
      frames: [
        { opacity: 1, transform: "translateY(120vh)" },
        { transform: "translateY(-5%)", offset: 0.75 },
        { opacity: 1, transform: "translateY(0)" },
      ],
    },
    hinge: {
      duration: 800,
      pivot: "bottom-left",
      frames: [
        { opacity: 1, transform: "rotate(0deg)" },
        { transform: "rotate(-112deg)", offset: 0.6 },
        { transform: "rotate(-92deg)", offset: 0.8 },
        { opacity: 1, transform: "rotate(-100deg)" },
      ],
    },
    stomp: {
      duration: 650,
      pivot: "bottom",
      frames: [
        { opacity: 1, transform: "translateY(-130vh) scale(1, 1)" },
        { transform: "translateY(0) scale(1, 1)", offset: 0.45 },
        { transform: "translateY(0) scale(1.12, 0.82)", offset: 0.58 },
        { transform: "translateY(-4%) scale(0.97, 1.04)", offset: 0.75 },
        { opacity: 1, transform: "translateY(0) scale(1, 1)" },
      ],
    },
    wobble: {
      duration: 420,
      loop: [
        { transform: "rotate(-4deg)" },
        { transform: "rotate(4deg)" },
        { transform: "rotate(-4deg)" },
      ],
      frames: [
        { opacity: 0, transform: "scale(0)" },
        { opacity: 1, transform: "scale(1.2)", offset: 0.6 },
        { opacity: 1, transform: "scale(1)" },
      ],
    },
    grow: {
      duration: 900,
      steps: 6,
      frames: [
        { opacity: 1, transform: "scale(0)" },
        { opacity: 1, transform: "scale(1)" },
      ],
    },
    peel: {
      duration: 700,
      pivot: "left",
      frames: [
        {
          opacity: 1,
          clipPath: "inset(0 100% 0 0)",
          transform: "rotate(-4deg)",
        },
        { opacity: 1, clipPath: "inset(0 0% 0 0)", transform: "rotate(0deg)" },
      ],
    },
    squash: {
      duration: 500,
      pivot: "bottom",
      frames: [
        { opacity: 1, transform: "scale(1.35, 0.03)" },
        { transform: "scale(0.9, 1.15)", offset: 0.6 },
        { opacity: 1, transform: "scale(1, 1)" },
      ],
    },
  };

  // Puppet joints: a piece drawn in its raised pose swings up into it.
  MOVES.raise = {
    duration: 900,
    pivot: "center",
    frames: [
      { opacity: 1, transform: "rotate(58deg)" },
      { transform: "rotate(-8deg)", offset: 0.75 },
      { opacity: 1, transform: "rotate(0deg)" },
    ],
  };
  // A piece drawn facing one way turns round to face it.
  MOVES.turn = {
    duration: 500,
    steps: 5,
    frames: [
      { opacity: 1, transform: "scaleX(-1)" },
      { opacity: 1, transform: "scaleX(1)" },
    ],
  };

  /** Whether parts move smoothly instead of in stop-motion steps: the stage's `--sf-motion`. */
  let smoothMoves = false;

  /**
   * A stage's switches, read from its stylesheet: a stage is a rule
   * `.storyfold[data-stage="name"]` that sets the `--sf-*` tokens and these,
   * so a site's theme can define one. Unset, they are the paper stage's.
   */
  function readSwitches(root) {
    const style = getComputedStyle(root);
    const value = (name) => style.getPropertyValue(name).trim();
    return {
      stage: value("--sf-stage"),
      smooth: value("--sf-motion") === "smooth",
      dark: value("--sf-pushed-back") === "dark",
      lamp: value("--sf-spotlight") === "on",
      set: value("--sf-flats") === "on",
    };
  }
  const SMOOTH = "cubic-bezier(0.22, 1, 0.36, 1)";

  const ORIGINS = {
    "top-left": "0% 0%",
    top: "50% 0%",
    "top-right": "100% 0%",
    left: "0% 50%",
    center: "50% 50%",
    right: "100% 50%",
    "bottom-left": "0% 100%",
    bottom: "50% 100%",
    "bottom-right": "100% 100%",
  };

  function easingFor(move) {
    if (move.smooth) return "ease-out";
    const steps =
      move.steps || Math.max(2, Math.round(move.duration / FRAME_MS));
    return `steps(${steps}, end)`;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function moveOf(name) {
    return MOVES[name] || MOVES.none;
  }

  function number(value) {
    return value === undefined ? undefined : Number(value);
  }

  const ASK_PATH = "/storyfold/answer";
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
  /** Each depth is a plane: a layer stands behind every layer of a nearer one. */
  const DEPTH_Z = { back: 0, middle: 200000, front: 400000 };
  /** How far the world moves for a view, as a share of the stage's height. */
  const VIEW_SHIFT = { down: -0.25, level: 0, up: 0.15 };
  const OFFSTAGE = {
    left: "translate3d(-105vw, 0, 0)",
    right: "translate3d(105vw, 0, 0)",
    top: "translate3d(0, -105vh, 0)",
    bottom: "translate3d(0, 105vh, 0)",
  };

  /** The edge a layer at an anchor slides from: its own side; centred layers rise. */
  function sideOf(place) {
    if (!place) return "bottom";
    if (place.endsWith("left")) return "left";
    if (place.endsWith("right")) return "right";
    if (place === "top") return "top";
    return "bottom";
  }

  /** A layer as the page states it in its data attributes. */
  function readLayer(node, order) {
    const parentNode = node.parentElement
      ? node.parentElement.closest(".sf-actor")
      : null;
    // An actor names its anchor; a block takes its anchor's; the backdrop rises.
    const anchorNode = node.closest(".sf-anchor");
    const place =
      node.dataset.place || (anchorNode ? anchorNode.dataset.place : "bottom");
    const kind = node.classList.contains("sf-backdrop-layer")
      ? "backdrop"
      : node.classList.contains("sf-thread")
        ? "thread"
        : node.classList.contains("sf-actor")
          ? "actor"
          : "block";
    const body = node.querySelector(":scope > .sf-body");
    let ends;
    if (kind === "thread") {
      try {
        ends = JSON.parse(node.dataset.ends || "[]");
      } catch {
        ends = [];
      }
      // A main strand, a finer one beside it and two tendrils, laid later.
      if (body && !body.querySelector("svg")) {
        const svg = document.createElementNS(SVG_NS, "svg");
        for (const strand of ["main", "fine", "tendril", "tendril"]) {
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute("class", `sf-strand sf-${strand}`);
          path.setAttribute("pathLength", "1");
          svg.append(path);
        }
        body.append(svg);
      }
    }
    return {
      node,
      body,
      kind,
      ends,
      straight: node.hasAttribute("data-straight"),
      heading: node.classList.contains("sf-heading"),
      depth: node.dataset.depth,
      onName: node.dataset.on,
      anchor: node.closest(".sf-anchor"),
      parentNode,
      place,
      order,
      beat: number(node.dataset.beat) || 0,
      leave: number(node.dataset.leave),
      enter: node.dataset.enter,
      exit: node.dataset.exit,
      pivot: node.dataset.pivot,
      from: node.dataset.from,
      keep: node.hasAttribute("data-keep"),
      name: node.dataset.name,
      state: "init",
      rank: 0,
    };
  }

  function readFaces(screenNode) {
    return [
      ...screenNode.querySelectorAll(":scope > .sf-flipper > .sf-face"),
    ].map((face) => {
      let removes = [];
      try {
        removes = JSON.parse(face.dataset.removes || "[]");
      } catch {
        removes = [];
      }
      const layers = [...face.querySelectorAll(".sf-part")].map(readLayer);
      // A child actor belongs to the layer it is on.
      for (const layer of layers) {
        if (layer.parentNode)
          layer.parent = layers.find((l) => l.node === layer.parentNode);
      }
      return {
        layers,
        removes,
        beats: Math.max(
          0,
          ...layers.map((l) => Math.max(l.beat, l.leave || 0)),
          ...removes.map((r) => r.beat || 0),
        ),
      };
    });
  }

  /** Move a layer on or off: slide from its edge, its own move, or a counter's turn. */
  function setLayer(layer, target, animate, delay, turn) {
    if (layer.state === target || !layer.body) return;
    const motion = animate && layer.state !== "init" && !reducedMotion.matches;
    layer.state = target;
    const body = layer.body;
    for (const animation of body.getAnimations()) animation.cancel();
    const on = target === "on";
    layer.node.classList.toggle("is-on", on);

    // A thread draws itself stroke by stroke and withdraws the same way. Its
    // strands show it or hide it; its body is never hidden.
    if (layer.kind === "thread") {
      body.style.visibility = "visible";
      const strands = [...body.querySelectorAll("path")];
      strands.forEach((path, i) => {
        for (const animation of path.getAnimations()) animation.cancel();
        path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
          duration: motion ? (on ? THREAD_MS : THREAD_BACK_MS) : 0,
          delay: motion
            ? delay + (on ? i * 260 : (strands.length - i) * 80)
            : 0,
          easing: THREAD_EASE,
          fill: "both",
          direction: on ? "normal" : "reverse",
        });
      });
      return;
    }

    // A child that comes with its parent moves with it.
    if (
      layer.parent &&
      layer.beat === layer.parent.beat &&
      !layer.enter &&
      on
    ) {
      body.animate([{ transform: "none", visibility: "visible" }], {
        duration: 0,
        fill: "forwards",
      });
      return;
    }

    if (turn) {
      const frames = [
        { transform: "scaleX(1) skewY(0deg)", visibility: "visible" },
        { transform: "scaleX(0.04) skewY(-2deg)", visibility: "visible" },
      ];
      body.style.transformOrigin = "50% 50%";
      body.animate(on ? frames.slice().reverse() : frames, {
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

    const named = on ? layer.enter : layer.exit || layer.enter;
    if (named && named !== "none" && MOVES[named]) {
      const move = MOVES[named];
      body.style.transformOrigin =
        ORIGINS[layer.pivot || move.pivot || "center"];
      const animation = body.animate(move.frames, {
        duration: motion ? move.duration : 0,
        delay: motion ? delay : 0,
        easing: smoothMoves ? SMOOTH : easingFor(move),
        fill: "both",
        direction: on ? "normal" : "reverse",
      });
      // A move's frames say nothing of visibility: shown while it plays on,
      // hidden once it has played off.
      if (!on && motion)
        body.animate([{ visibility: "visible" }, { visibility: "visible" }], {
          duration: move.duration + delay,
        });
      body.animate([{ visibility: on ? "visible" : "hidden" }], {
        duration: 0,
        delay: motion && !on ? move.duration + delay : 0,
        fill: "forwards",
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
      transform: OFFSTAGE[layer.from || sideOf(layer.place)],
      visibility: "visible",
    };
    const onstage = {
      transform: "translate3d(0, 0, 0)",
      visibility: "visible",
    };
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
  function setRank(layer, rank, animate, dark) {
    if (layer.rank === rank || !layer.body) return;
    layer.rank = rank;
    const style = layer.body.style;
    style.transition = animate && !reducedMotion.matches ? "" : "none";
    layer.node.classList.toggle("is-back", rank > 0);
    if (dark) {
      // What is lit is what matters now: a layer behind stays where it is
      // and goes dark; words behind still rise out of the way.
      const text = layer.kind === "block";
      style.scale = rank && !text ? String(1 - Math.min(rank, 3) * 0.03) : "";
      style.translate = rank && text ? `0 ${-rank * 9}vh` : "";
      style.filter = rank
        ? text
          ? `opacity(${Math.max(0.18, 1 - rank * 0.55)})`
          : `brightness(${Math.max(0.16, 0.42 - (rank - 1) * 0.12)}) saturate(0.5)`
        : "";
      return;
    }
    // Text behind rises clearly above the front line, smaller and fainter,
    // so a stack of lines reads one behind the other; a cut-out behind
    // shrinks, dims and rises a little.
    const text = layer.kind === "block";
    style.scale = rank
      ? String(Math.max(0.55, 1 - rank * (text ? 0.12 : 0.08)))
      : "";
    style.translate = rank ? `0 ${-rank * (text ? 10 : 1.6)}vh` : "";
    style.filter = rank
      ? text
        ? `opacity(${Math.max(0.25, 1 - rank * 0.38)}) blur(${rank * 0.5}px)`
        : `brightness(${Math.max(0.5, 1 - rank * 0.14)}) saturate(${Math.max(0.4, 1 - rank * 0.2)})`
      : "";
    layer.node.classList.toggle("is-back", rank > 0);
  }

  /** A small deterministic random, so a thread looks the same every showing. */
  function seeded(text) {
    let seed = 0;
    for (const char of text) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  }

  /** Where the line between two boxes leaves the first, a little inside its edge. */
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
   * The strands of a thread between two boxes. A straight thread is a line
   * of light; otherwise a main strand sags like a root (the flatter it runs,
   * the deeper), with a finer one beside it and two tendrils branching off.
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
    const at = (q, t) => {
      const u = 1 - t;
      const f = (k) =>
        u * u * u * q[0][k] +
        3 * u * u * t * q[1][k] +
        3 * u * t * t * q[2][k] +
        t * t * t * q[3][k];
      return { x: f("x"), y: f("y") };
    };
    const n = (v) => v.toFixed(1);
    const d = (q) =>
      `M${n(q[0].x)} ${n(q[0].y)} C${q
        .slice(1)
        .map((p) => `${n(p.x)} ${n(p.y)}`)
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
        y: start.y + ny * side * reach + reach * 0.4,
      };
      const mid = {
        x: (start.x + end.x) / 2 + (random() - 0.5) * 14,
        y: (start.y + end.y) / 2 + (random() - 0.5) * 14,
      };
      return `M${n(start.x)} ${n(start.y)} Q${n(mid.x)} ${n(mid.y)} ${n(end.x)} ${n(end.y)}`;
    };
    return [
      d(main),
      d(fine),
      tendril(0.32 + random() * 0.1),
      tendril(0.62 + random() * 0.1),
    ];
  }

  class Storyfold {
    constructor(root) {
      this.root = root;
      this.title = root.dataset.title || document.title;
      const switches = readSwitches(root);
      this.dark = switches.dark;
      this.hasLamp = switches.lamp;
      root.classList.toggle("has-spotlight", switches.lamp);
      this.hasSet = switches.set;
      smoothMoves = switches.smooth;
      // A stage the site does not define plays on the paper stage.
      const stated = root.dataset.stage;
      if (stated && switches.stage !== stated)
        console.warn(
          `Storyfold: stage "${stated}" is not defined on this site; showing it on paper.`,
        );
      this.stage = root.querySelector(".sf-stage");
      const pathNode = root.querySelector(".sf-path");
      const screenNodes = [
        ...this.stage.querySelectorAll(":scope > .sf-screen:not(.sf-detail)"),
      ];
      this.screens = screenNodes.map((node) => ({
        node,
        id: node.id,
        label: node.dataset.label || "",
        role: node.dataset.role || "claim",
        move: node.dataset.move || "open",
        clear: node.hasAttribute("data-clear"),
        view: node.dataset.view,
        faces: readFaces(node),
        details: [],
      }));
      // A view holds until a later screen names another.
      let view = "level";
      for (const screen of this.screens) {
        view = screen.view || view;
        screen.viewIs = view;
      }
      this.hasViews = this.screens.some((screen) => screen.view);
      for (const node of this.stage.querySelectorAll(":scope > .sf-detail")) {
        const parent = this.screens[Number(node.dataset.parent)];
        if (!parent) continue;
        const face = readFaces(node)[0];
        parent.details.push({
          node,
          id: node.id,
          label: node.dataset.label || "",
          layers: face ? face.layers : [],
        });
      }
      let path = [];
      try {
        path = JSON.parse(pathNode ? pathNode.textContent : "[]");
      } catch {
        path = [];
      }
      if (!Array.isArray(path) || !path.length) {
        path = this.screens.map((_, screen) => ({ screen }));
      }

      this.steps = [];
      for (const entry of path) {
        const screen = this.screens[entry.screen];
        if (!screen) continue;
        if (entry.recall) {
          const previous = this.steps[this.steps.length - 1];
          if (previous) this.steps.push({ ...previous, recall: entry.screen });
          continue;
        }
        screen.arrival = this.steps.length;
        screen.faces.forEach((face, f) => {
          for (let beat = 0; beat <= face.beats; beat++) {
            this.steps.push({ s: entry.screen, face: f, beat });
          }
        });
      }
      this.layers = [];
      this.screens.forEach((screen, j) =>
        screen.faces.forEach((face, f) =>
          face.layers.forEach((layer) => {
            layer.screen = j;
            layer.face = f;
            this.layers.push(layer);
          }),
        ),
      );
      // A cut-out may stand on one from an earlier screen: move it onto it.
      this.layers.forEach((layer, i) => {
        if (!layer.onName || layer.parent) return;
        const parent = this.layers
          .slice(0, i)
          .filter((l) => l.kind === "actor" && l.name === layer.onName)
          .pop();
        if (!parent || !parent.body) return;
        parent.body.append(layer.node);
        layer.parent = parent;
      });
      this.position = 0;
      this.detail = null;
      this.mode =
        new URLSearchParams(location.search).get("mode") === "present"
          ? "present"
          : "reading";
      this.schedule();
      this.build();
    }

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
      const ends = this.screens.map((screen, j) => {
        if (screen.arrival === undefined) return -1;
        let i = screen.arrival;
        while (i < total && this.steps[i].s === j) i++;
        return i;
      });
      const removals = [];
      const clears = [];
      this.screens.forEach((screen, k) => {
        if (screen.arrival === undefined) return;
        if (screen.clear) clears.push(screen.arrival);
        screen.faces.forEach((face, f) =>
          face.removes.forEach((r) =>
            removals.push({ name: r.name, at: this.stepOf(k, f, r.beat || 0) }),
          ),
        );
      });
      for (const layer of this.layers) {
        const screen = this.screens[layer.screen];
        layer.on = this.stepOf(layer.screen, layer.face, layer.beat);
        if (layer.on === -1) {
          layer.on = Infinity;
          layer.off = Infinity;
          continue;
        }
        // A heading names its screen, so a screen that keeps its layers on
        // keeps them without its heading: the next screen names itself.
        const kept =
          layer.keep ||
          (layer.parent ? layer.parent.keep : false) ||
          (!layer.heading &&
            (screen.role === "context" ||
              screen.move === "stay" ||
              screen.move === "fold"));
        const offs = [];
        if (!kept) offs.push(ends[layer.screen]);
        if (layer.leave !== undefined)
          offs.push(this.stepOf(layer.screen, layer.face, layer.leave));
        const turns = screen.role === "counter" && screen.faces.length > 1;
        layer.turns = turns;
        // The heading names the whole screen: it stays through the turn.
        if (turns && layer.face === 0 && !layer.heading)
          offs.push(this.stepOf(layer.screen, 1, 0));
        const name =
          layer.name || (layer.parent ? layer.parent.name : undefined);
        for (const r of removals)
          if (name && r.name === name && r.at > layer.on) offs.push(r.at);
        if (kept) for (const at of clears) if (at > layer.on) offs.push(at);
        layer.off = Math.min(total, ...offs.filter((i) => i >= 0));
        layer.recallOn =
          layer.on < ends[layer.screen] && layer.off >= ends[layer.screen];
      }
    }

    build() {
      // Everything that plays stands in one world; a view moves it as flown
      // scenery moves, while the words, the lamp and the night stay put.
      this.world = el("div", "sf-world");
      if (this.hasViews) this.world.classList.add("is-tall");
      this.world.append(...this.stage.querySelectorAll(":scope > .sf-screen"));
      this.stage.append(this.world);
      if (this.hasSet) {
        const set = el("div", "sf-set");
        set.setAttribute("aria-hidden", "true");
        set.append(
          el("div", "sf-flat sf-flat-far"),
          el("div", "sf-flat sf-flat-middle"),
        );
        this.world.prepend(set);
      }
      if (this.hasLamp) {
        this.lamp = el("div", "sf-lamp sf-fixed");
        this.lamp.setAttribute("aria-hidden", "true");
        this.world.append(this.lamp);
      }
      // A counter's back keeps its heading's place: the words it brings sit
      // under the act label, which stays through the turn.
      for (const screen of this.screens) {
        if (screen.faces.length < 2) continue;
        const heading = screen.faces[0].layers.find((l) => l.heading);
        if (!heading || !heading.anchor) continue;
        const back = screen.node.querySelector(
          `.sf-face[data-face="back"] > .sf-anchor[data-place="${heading.place}"]`,
        );
        if (!back) continue;
        const spacer = heading.node.cloneNode(true);
        // Sized as the heading, but no layer: it is not read as one.
        spacer.className = "sf-block sf-heading sf-spacer";
        spacer.setAttribute("aria-hidden", "true");
        back.prepend(spacer);
      }
      // Act numbers for the headings: "01 — " before each screen's name.
      let act = 0;
      for (const screen of this.screens) {
        if (!screen.label) continue;
        act += 1;
        const heading =
          screen.faces[0] && screen.faces[0].layers.find((l) => l.heading);
        if (heading)
          heading.node.style.setProperty(
            "--sf-act",
            `"${String(act).padStart(2, "0")} — "`,
          );
      }
      new ResizeObserver(() => {
        this.stackRows();
        this.markWords();
        this.routeThreads();
      }).observe(this.stage);
      this.keptBar = null;
      this.controls = el("nav", "sf-controls");
      this.controls.setAttribute("aria-label", "Storyfold controls");
      this.root.append(this.controls);
      new ResizeObserver(() => {
        this.root.style.setProperty(
          "--sf-controls-height",
          `${this.controls.offsetHeight}px`,
        );
      }).observe(this.controls);
      this.root.dataset.mode = this.mode;
      this.root.classList.add("is-live");
      this.bindInput();
      this.canAsk = false;
      this.probeAsk();
    }

    /** Whether the viewer may ask during this showing: a signed-in presenter. */
    probeAsk() {
      if (!this.root.dataset.storyfoldId || !window.fetch) return;
      fetch(ASK_PATH, { credentials: "same-origin" })
        .then((response) => {
          this.canAsk = response.status === 204;
          if (this.canAsk) this.renderControls();
        })
        .catch(() => {});
    }

    /** Ask a question; the answer becomes a detail screen behind this one, for this showing. */
    ask() {
      if (!this.canAsk || this.asking) return;
      const form = el("form", "sf-ask");
      const input = el("input");
      input.type = "text";
      input.name = "question";
      input.maxLength = 500;
      input.placeholder = "A question from the room…";
      input.setAttribute("aria-label", "Question");
      const submit = el("button", "", "Ask");
      submit.type = "submit";
      const cancel = el("button", "", "Cancel");
      cancel.type = "button";
      const status = el("p", "sf-ask-status");
      form.append(input, submit, cancel, status);
      const close = () => {
        form.remove();
        this.asking = false;
      };
      cancel.addEventListener("click", close);
      form.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (event.key === "Escape") close();
      });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const question = input.value.trim();
        if (question.length < 3) return;
        submit.disabled = true;
        status.textContent = "Looking through the notes…";
        const step = this.step;
        const screen = this.screens[step.s];
        fetch(ASK_PATH, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyfold: this.root.dataset.storyfoldId,
            screen: screen.id,
            question,
          }),
        })
          .then((response) =>
            response.json().then((body) => ({ ok: response.ok, body })),
          )
          .then(({ ok, body }) => {
            if (!ok) {
              status.textContent = body.error || "No answer this time.";
              submit.disabled = false;
              return;
            }
            close();
            this.addAnswer(step.s, question, body);
          })
          .catch(() => {
            status.textContent = "No answer this time.";
            submit.disabled = false;
          });
      });
      this.root.append(form);
      this.asking = true;
      input.focus();
    }

    /** An answer as a detail screen of a screen, in this browser only. */
    addAnswer(s, question, answer) {
      const screen = this.screens[s];
      const section = el("section", "sf-screen sf-detail sf-answer");
      section.id = `${screen.id}--answer-${screen.details.length + 1}`;
      section.dataset.label = answer.heading;
      const flipper = el("div", "sf-flipper");
      const face = el("div", "sf-face");
      face.dataset.face = "front";
      const anchor = el("div", "sf-anchor");
      anchor.dataset.place = "center";
      const heading = el("div", "sf-part sf-block sf-heading");
      const headingBody = el("div", "sf-body");
      const h3 = el("h3", "", answer.heading);
      headingBody.append(h3);
      heading.append(headingBody);
      const block = el("div", "sf-part sf-block");
      const body = el("div", "sf-body");
      const asked = el("p", "sf-asked", `“${question}”`);
      const prose = el("div", "sf-prose");
      // Rendered and sanitized by the brain from the model's plain markdown.
      prose.innerHTML = typeof answer.html === "string" ? answer.html : "";
      body.append(asked, prose);
      if (Array.isArray(answer.sources) && answer.sources.length) {
        const sources = el(
          "p",
          "sf-sources",
          `From: ${answer.sources.map((source) => source.title).join(" · ")}`,
        );
        body.append(sources);
      }
      block.append(body);
      anchor.append(heading, block);
      face.append(anchor);
      flipper.append(face);
      section.append(flipper);
      this.world.append(section);
      const layers = [readLayer(heading, 0), readLayer(block, 1)];
      layers.forEach((layer) => setLayer(layer, "off", false, 0, false));
      screen.details.push({
        node: section,
        id: section.id,
        label: answer.heading,
        layers,
      });
      this.openDetail(screen.details.length - 1);
    }

    get step() {
      return this.steps[this.position];
    }

    apply({ animate = true } = {}) {
      const k = this.position;
      const step = this.step;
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
          .filter((st) => st.on && st.layer.kind !== "thread" && st.layer.name)
          .map((st) => st.layer.name),
      );
      for (const st of states)
        if (st.layer.kind === "thread")
          st.on = st.on && (st.layer.ends || []).every((n) => standing.has(n));

      // Words arriving where words are leaving wait until the old ones clear.
      const clearing = new Set(
        states
          .filter(
            (st) =>
              !st.on && st.layer.state === "on" && st.layer.kind === "block",
          )
          .map((st) => st.layer.place),
      );

      // Who enters now, in order, so the scene assembles rather than appears.
      let entering = 0;
      const sorted = states
        .slice()
        .sort(
          (a, b) => a.layer.on - b.layer.on || a.layer.order - b.layer.order,
        );
      for (const { layer, on } of sorted) {
        const coming = on && layer.state !== "on";
        // Cut-outs turn with their counter; words slide as any narration
        // does, and a front part that names its exit leaves by it.
        const turn =
          layer.turns &&
          layer.kind === "actor" &&
          !(layer.face === 0 && layer.exit) &&
          step.s === layer.screen &&
          step.recall === undefined;
        const waits =
          coming &&
          animate &&
          layer.kind === "block" &&
          clearing.has(layer.place);
        setLayer(
          layer,
          on ? "on" : "off",
          animate,
          coming
            ? (waits ? SLIDE_OUT_MS * 0.7 : 0) + entering++ * STAGGER_MS
            : 0,
          turn,
        );
      }
      this.stackRows();
      this.markWords();
      this.routeThreads();

      // Stacks: at each anchor the newest group stands in front, the rest
      // behind; a detail or a recall stands in front of everything.
      const height = (state) =>
        (state.front ? 1e6 : 0) +
        (state.layer.on === Infinity ? 0 : state.layer.on);
      // A screen's layers stand together, both sides of a counter included;
      // the heading names its screen and is never pushed back.
      const groupKey = (layer) => `${layer.screen}`;
      const unranked = (layer) =>
        layer.kind === "backdrop" ||
        layer.kind === "thread" ||
        layer.heading ||
        layer.parent;
      const spots = new Map();
      for (const state of states) {
        if (!state.on || unranked(state.layer)) continue;
        const list = spots.get(state.layer.place) || [];
        list.push(state);
        spots.set(state.layer.place, list);
      }
      const overlay = this.detail !== null || step.recall !== undefined;
      const anchorZ = new Map();
      for (const state of states) {
        const { layer } = state;
        if (!state.on) continue;
        let rank = 0;
        if (!unranked(layer)) {
          const list = (spots.get(layer.place) || [])
            .slice()
            .sort((a, b) => height(b) - height(a));
          const groups = [...new Set(list.map((s) => groupKey(s.layer)))];
          rank = groups.indexOf(groupKey(layer));
        }
        if (overlay && !state.front) rank += 1;
        setRank(layer, rank, animate, this.dark);
        // A thread stands at the back of its plane: a line never covers words.
        const z =
          layer.kind === "thread"
            ? 5 + (DEPTH_Z[layer.depth] ?? DEPTH_Z.middle)
            : 10 +
              (DEPTH_Z[layer.depth] ?? DEPTH_Z.middle) +
              Math.round(height(state)) * 10 +
              layer.order;
        layer.node.style.zIndex = String(z);
        if (layer.anchor)
          anchorZ.set(
            layer.anchor,
            Math.max(anchorZ.get(layer.anchor) || 0, z),
          );
      }
      for (const anchor of this.stage.querySelectorAll(".sf-anchor"))
        anchor.style.zIndex = anchorZ.has(anchor)
          ? String(anchorZ.get(anchor))
          : "";

      // The frame of scenery comes on with the first screen, not before.
      this.root.classList.toggle(
        "is-opening",
        !this.screens[step.s].label && step.s === 0,
      );
      this.applyDetails(animate);
      this.setView(this.screens[step.s].viewIs, animate);
      this.aimLamp(states, k);
      this.renderControls();
      const screen = this.screens[step.s];
      const id =
        this.detail !== null
          ? screen.details[this.detail].id
          : screen.id === "curtain"
            ? ""
            : screen.id;
      history.replaceState(
        null,
        "",
        id ? `#${id}` : location.pathname + location.search,
      );
    }

    /** The layer a name points at now: the standing one, else the last. */
    named(name) {
      const all = this.layers.filter(
        (l) => l.name === name && l.kind !== "thread",
      );
      return all.filter((l) => l.state === "on").pop() || all[all.length - 1];
    }

    /** Lay every thread's strands between the layers it joins, in the world. */
    routeThreads() {
      if (!this.world) return;
      const box = this.world.getBoundingClientRect();
      for (const layer of this.layers) {
        if (layer.kind !== "thread" || !layer.body) continue;
        const ends = (layer.ends || []).map((name) => this.named(name));
        if (ends.length !== 2 || ends.some((end) => !end)) continue;
        const [a, b] = ends.map((end) => {
          const r = end.node.getBoundingClientRect();
          return {
            x: r.left - box.left + r.width / 2,
            y: r.top - box.top + r.height / 2,
            w: r.width / 2,
            h: r.height / 2,
          };
        });
        const strands = threadStrands(
          a,
          b,
          layer.straight,
          layer.name || layer.ends.join(">"),
        );
        layer.body
          .querySelectorAll("path")
          .forEach((path, i) => path.setAttribute("d", strands[i] || ""));
      }
    }

    /**
     * The places of a row (left, centre, right) stand side by side while
     * there is room. When their standing words would overlap, on a phone or
     * with long lines, the row stacks top to bottom instead: the top row
     * from the top edge down, the bottom row from the bottom edge up, the
     * middle row centred and below the top row. Anchors at one place still
     * overlap, as a stack does. Each anchor moves by --sf-shift.
     */
    stackRows() {
      const anchors = [...this.stage.querySelectorAll(".sf-anchor")];
      const standing = anchors.filter((a) => a.querySelector(".is-on"));
      for (const anchor of anchors)
        if (!standing.includes(anchor))
          anchor.style.removeProperty("--sf-shift");
      // How far an anchor stands moved now, mid-transition or not.
      const shiftOf = (a) => parseFloat(getComputedStyle(a).marginTop) || 0;
      const top = this.stage.getBoundingClientRect().top;
      const height = this.stage.clientHeight;
      const gap = 12;
      // Each place: its anchors, its extent, and where it stands unmoved.
      const place = (name) => {
        const at = standing.filter((a) => a.dataset.place === name);
        if (!at.length) return null;
        const rects = at.map((a) => a.getBoundingClientRect());
        return {
          at,
          h: Math.max(...rects.map((r) => r.height)),
          left: Math.min(...rects.map((r) => r.left)),
          right: Math.max(...rects.map((r) => r.right)),
          natural: Math.min(
            ...rects.map((r, i) => r.top - top - shiftOf(at[i])),
          ),
        };
      };
      const row = (names) => names.map(place).filter(Boolean);
      const collide = (places) =>
        places.some((p, i) =>
          places
            .slice(i + 1)
            .some((q) => p.left < q.right - 1 && q.left < p.right - 1),
        );
      const move = (p, y) =>
        p.at.forEach((a) =>
          a.style.setProperty("--sf-shift", `${y - p.natural}px`),
        );
      const still = (places) => places.forEach((p) => move(p, p.natural));

      const upper = row(["top-left", "top", "top-right"]);
      let below = Math.max(0, ...upper.map((p) => p.natural + p.h + gap));
      if (collide(upper)) {
        let y = upper[0].natural;
        for (const p of upper) {
          move(p, y);
          y += p.h + gap;
        }
        below = y;
      } else still(upper);

      const middle = row(["left", "center", "right"]);
      if (collide(middle)) {
        const total =
          middle.reduce((n, p) => n + p.h, 0) + gap * (middle.length - 1);
        let y = Math.max(below, (height - total) / 2);
        for (const p of middle) {
          move(p, y);
          y += p.h + gap;
        }
      } else still(middle);

      const lower = row(["bottom-left", "bottom", "bottom-right"]);
      if (collide(lower)) {
        const last = lower[lower.length - 1];
        let y = last.natural + last.h;
        for (const p of [...lower].reverse()) {
          y -= p.h;
          move(p, y);
          y -= gap;
        }
      } else still(lower);
    }

    /**
     * Where the words at the top end, as --sf-words-bottom on the stage: a
     * portrait stage stands its players hung from the top below them, so a
     * light never sits in the narration and no thread crosses it. A top
     * anchor counts with all its words, those of later beats included, so
     * the players stay put while a screen builds.
     */
    markWords() {
      const top = this.stage.getBoundingClientRect().top;
      const bottoms = [
        ...this.stage.querySelectorAll('.sf-anchor[data-place^="top"]'),
      ]
        .filter((anchor) => anchor.querySelector(".is-on"))
        .map((anchor) => anchor.getBoundingClientRect().bottom - top);
      this.stage.style.setProperty(
        "--sf-words-bottom",
        `${Math.max(0, ...bottoms)}px`,
      );
    }

    /** Move the world to a view: the scenery travels, the words stay put. */
    setView(view, animate) {
      const height = this.stage.clientHeight;
      // Players are sized by the stage's width, so the room a view travels
      // is too: on a portrait stage a height's share would be deeper than
      // the ground standing in it, and hide everything that stands on it.
      const reach = Math.min(height, this.stage.clientWidth * 0.625);
      this.viewTarget = (VIEW_SHIFT[view] || 0) * reach;
      const world = this.world;
      world.style.setProperty("--sf-below", `${-VIEW_SHIFT.down * reach}px`);
      world.style.setProperty("--sf-above", `${VIEW_SHIFT.up * reach}px`);
      world.style.setProperty("--sf-stage-h", `${height}px`);
      world.classList.toggle("is-still", !animate || reducedMotion.matches);
      world.style.setProperty("--sf-view", `${this.viewTarget}px`);
    }

    /** Where the world stands now, mid-move or not. */
    viewNow() {
      const transform = getComputedStyle(this.world).transform;
      return transform && transform !== "none"
        ? new DOMMatrix(transform).m42
        : 0;
    }

    /** The lamp follows what just came on; on a detail or the title it lights the middle. */
    aimLamp(states, k) {
      if (!this.lamp) return;
      const step = this.steps[k];
      const screen = this.screens[step.s];
      let x = 50;
      let y = 50;
      const lit = states.filter(
        ({ layer, on, front }) =>
          on && (front || layer.on === k) && layer.kind === "actor",
      );
      if (this.detail === null && screen.label && lit.length) {
        const box = this.stage.getBoundingClientRect();
        const moving = this.viewTarget - this.viewNow();
        const rects = lit.map(({ layer }) =>
          layer.node.getBoundingClientRect(),
        );
        const left = Math.min(...rects.map((r) => r.left));
        const right = Math.max(...rects.map((r) => r.right));
        const top = Math.min(...rects.map((r) => r.top)) + moving;
        const bottom = Math.max(...rects.map((r) => r.bottom)) + moving;
        x = (((left + right) / 2 - box.left) / box.width) * 100;
        y = (((top + bottom) / 2 - box.top) / box.height) * 100;
      } else if (this.detail === null && screen.label && this.lampAt) {
        ({ x, y } = this.lampAt);
      }
      this.lampAt = { x, y };
      this.stage.style.setProperty("--sf-lamp-x", `${x.toFixed(1)}%`);
      this.stage.style.setProperty("--sf-lamp-y", `${y.toFixed(1)}%`);
    }

    applyDetails(animate) {
      let entering = 0;
      this.screens.forEach((screen, j) => {
        screen.details.forEach((detail, d) => {
          const open = j === this.step.s && this.detail === d;
          detail.node.classList.toggle("is-open", open);
          for (const layer of detail.layers) {
            setLayer(
              layer,
              open ? "on" : "off",
              animate,
              open && layer.state !== "on" ? entering++ * STAGGER_MS : 0,
              false,
            );
            if (open) layer.node.style.zIndex = String(2e7 + layer.order);
          }
        });
      });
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
      return this.go(this.position + 1);
    }

    prev() {
      if (this.detail !== null) {
        if (this.detail > 0) return this.openDetail(this.detail - 1);
        return this.closeOverlays();
      }
      return this.go(this.position - 1);
    }

    jump(index) {
      const screen = this.screens[index];
      if (screen && screen.arrival !== undefined) this.go(screen.arrival);
    }

    openDetail(index) {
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
      this.root.dataset.mode = mode;
      const url = new URL(location.href);
      if (mode === "present") url.searchParams.set("mode", "present");
      else url.searchParams.delete("mode");
      history.replaceState(null, "", url);
      this.renderControls();
      // On a touch screen presenting takes the whole screen, browser bars
      // and all, where the browser allows it; reading gives it back.
      if (!matchMedia("(pointer: coarse)").matches) return;
      const root = document.documentElement;
      if (mode === "present" && !document.fullscreenElement) {
        root.requestFullscreen?.().catch(() => {});
      } else if (mode === "reading" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }

    labelOf(index) {
      const screen = this.screens[index];
      return (screen && screen.label) || this.title;
    }

    nextLabel() {
      const step = this.steps[this.position + 1];
      if (this.detail !== null) return "Next detail";
      if (!step) return "End";
      if (step.recall !== undefined)
        return `Recall: ${this.labelOf(step.recall)}`;
      if (step.s === this.step.s && this.step.recall === undefined) {
        return step.face !== this.step.face ? "Turn over ↻" : "Continue";
      }
      const label = this.screens[step.s].label;
      return label ? `Next: ${label}` : "Next";
    }

    renderControls() {
      const controls = this.controls;
      controls.replaceChildren();
      const button = (label, onClick, className) => {
        const b = el("button", className, label);
        b.type = "button";
        b.addEventListener("click", (event) => {
          event.stopPropagation();
          onClick();
        });
        return b;
      };
      const { s } = this.step;
      const screen = this.screens[s];

      const nav = el("div", "sf-nav");
      const prev = button("←", () => this.prev(), "sf-prev");
      prev.setAttribute("aria-label", "Back");
      const nextLabel = this.nextLabel();
      const next = button(`${nextLabel} →`, () => this.next(), "sf-next");
      // Where it leads is its own part, which a narrow bar leaves out.
      const where = nextLabel.match(/^(Next|Recall)(: .+)$/);
      if (where) {
        next.replaceChildren(
          where[1],
          el("span", "sf-next-where", where[2]),
          " →",
        );
      }
      next.disabled =
        this.position === this.steps.length - 1 && this.detail === null;
      nav.append(prev, next);

      const extra = el("div", "sf-extra");
      if (this.detail !== null) {
        extra.append(
          button(
            `↑ Back to ${screen.label || "the storyfold"}`,
            () => this.closeOverlays(),
            "sf-back",
          ),
        );
      } else {
        screen.details.forEach((detail, d) =>
          extra.append(
            button(
              `↓ ${detail.label}`,
              () => this.openDetail(d),
              "sf-open-detail",
            ),
          ),
        );
      }

      const meta = el("div", "sf-meta");
      const dots = el("div", "sf-dots");
      this.screens.forEach((_, j) => {
        const dot = button(
          "",
          () => this.jump(j),
          j === s ? "sf-dot is-on" : "sf-dot",
        );
        dot.title = this.labelOf(j);
        dot.setAttribute("aria-label", dot.title);
        dots.append(dot);
      });
      meta.append(dots);
      if (this.canAsk)
        meta.append(button("Ask ✦", () => this.ask(), "sf-ask-open"));
      meta.append(
        button(this.mode === "present" ? "Reading mode" : "Present ▶", () =>
          this.setMode(this.mode === "present" ? "reading" : "present"),
        ),
      );
      controls.append(nav, extra, meta);
    }

    bindInput() {
      document.addEventListener("keydown", (event) => {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          /INPUT|TEXTAREA|SELECT/.test(target.tagName)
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
        else if (key === "a" && this.canAsk) this.ask();
        else if (key === "f") {
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen().catch(() => {});
        } else return;
        event.preventDefault();
      });

      let start = null;
      this.stage.addEventListener("pointerdown", (event) => {
        start = { x: event.clientX, y: event.clientY };
      });
      this.stage.addEventListener("pointerup", (event) => {
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        start = null;
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        // A tap on a touch screen turns the page as a reader expects: the
        // left third goes back, the rest goes on. What can be tapped keeps it.
        if (
          distance < 10 &&
          event.pointerType === "touch" &&
          !event.target.closest("a, button, input, textarea, select, label")
        ) {
          const { left, width } = this.stage.getBoundingClientRect();
          if (event.clientX - left < width / 3) this.prev();
          else this.next();
          return;
        }
        if (distance < 50) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) this.next();
          else this.prev();
        } else if (dy < 0)
          this.openDetail(this.detail === null ? 0 : this.detail + 1);
        else this.closeOverlays();
      });
    }

    start() {
      const hash = decodeURIComponent(location.hash.slice(1));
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
      this.apply({ animate: false });
    }
  }

  function init() {
    for (const root of document.querySelectorAll("[data-storyfold]")) {
      if (root.classList.contains("is-live")) continue;
      if (!root.querySelector(".sf-stage > .sf-screen")) continue;
      const storyfold = new Storyfold(root);
      if (!storyfold.steps.length) continue;
      storyfold.start();
      window.storyfold = storyfold;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
