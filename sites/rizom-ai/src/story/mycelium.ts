import type { AskSourcesDetail } from "@brains/contracts/chat";
import type {
  NetworkLights,
  NetworkTurn,
  networkLightsMachine,
  networkTurnMachine,
} from "./network-lights-machine";

/** Inline in story.js. Keep the SVG's real route as the centreline for both
 * directions of travel. Batch the tiny branches by weight, not one DOM node
 * per twig. No per-frame scripting or re-etching on resize. */
export function etchNetwork(): void {
  let seed = 20;
  const random = (): number => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const point = (x: number, y: number): string =>
    `${x.toFixed(2)} ${y.toFixed(2)}`;
  document
    .querySelectorAll<SVGPathElement>("path.net-thread")
    .forEach((route, index) => {
      const length = route.getTotalLength();
      if (!length) return;
      const steps = Math.ceil(length * 1.35);
      const line = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const { x, y } = route.getPointAtLength(length * t);
        const a = route.getPointAtLength(length * t - 0.15);
        const b = route.getPointAtLength(length * t + 0.15);
        return { x, y, t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
      });
      // Neighbours share a trunk. Send the tide down both sides of its fork
      // a beat apart, then across the drawing rather than round it like a dial.
      const phase = (Math.floor(index / 2) * 0.618 + (index % 2) * 0.055) % 1;
      route.parentElement?.style.setProperty("--phase", phase.toFixed(3));
      // Four matching outlines let the browser interpolate a travelling bend.
      // Only the fine threads move; both ends stay on the actual signal path.
      const fibres = Array.from({ length: 7 }, () => ({
        offset: random() * 6,
        wave: 8 + random() * 10,
      }));
      function weave(turn: number): string {
        return fibres
          .map(
            ({ offset, wave }, n) =>
              "M" +
              line
                .map(({ x, y, t, angle }) => {
                  const a = offset - (turn * Math.PI) / 2;
                  const delta =
                    Math.sin(t * Math.PI) *
                    ((n - 3) * (0.76 + 0.28 * Math.sin(t * wave + a)) +
                      2.35 * Math.sin(t * 7 + a) +
                      0.5 * Math.sin(t * 18 + a) +
                      0.22 * Math.sin(t * 38 + offset));
                  return point(
                    x - Math.sin(angle) * delta,
                    y + Math.cos(angle) * delta,
                  );
                })
                .join("L"),
          )
          .join("");
      }
      const strands = weave(0);
      let roots = "",
        spores = "";
      function sprout(
        x: number,
        y: number,
        angle: number,
        size: number,
        depth: number,
      ): void {
        const dx = x + size * Math.cos(angle),
          dy = y + size * Math.sin(angle);
        const bend = angle + random() * 1.3 - 0.65;
        roots += `M${point(x, y)}Q${point(x + Math.cos(bend) * size * 0.65, y + Math.sin(bend) * size * 0.65)} ${point(dx, dy)}`;
        if (depth) {
          sprout(dx, dy, angle + random() - 0.5, size * 0.72, depth - 1);
          sprout(
            dx,
            dy,
            angle + (random() < 0.5 ? -1 : 1) * (0.48 + random() * 0.64),
            size * 0.52,
            depth - 1,
          );
        } else if (random() < 0.25) spores += `M${point(dx, dy)}h0.01`;
      }
      for (const { x, y, angle, t } of line) {
        if (random() < (t < 0.4 ? 0.19 : 0.58))
          sprout(
            x,
            y,
            angle + (random() < 0.5 ? -1 : 1) * (0.28 + random()),
            1.4 + random() * 3.8,
            2,
          );
        spores += `M${point(x + random() * 5 - 2.5, y + random() * 5 - 2.5)}h0.01`;
      }
      for (const [name, d] of Object.entries({ strands, roots, spores })) {
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("class", `net-${name}`);
        path.setAttribute("d", d);
        if (name === "strands") {
          // A dash restarts at each M. Give each filament a nominal length
          // of one, like the route, so it can draw itself from the centre.
          path.setAttribute("pathLength", String(fibres.length));
          for (const turn of [1, 2, 3])
            path.style.setProperty(`--weave-${turn}`, `path("${weave(turn)}")`);
        }
        route.before(path);
      }
    });
  const habitat = document.querySelector(".net-habitat");
  if (!habitat) return;
  const dust = document.createElementNS("http://www.w3.org/2000/svg", "path");
  dust.setAttribute("class", "net-dust");
  dust.setAttribute(
    "d",
    Array.from({ length: 560 }, () => {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * 49;
      return `M${point(50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius)}h0.01`;
    }).join(""),
  );
  habitat.append(dust);

  const art = habitat.closest<HTMLElement>(".net-art");
  if (!art) return;
  // The opening growth is a single entrance. Never replay it after
  // inspecting a Brain or moving the map into the conversation.
  art.classList.add("net-seeding");
  function grown(event: AnimationEvent): void {
    if (event.animationName === "net-emerge")
      art?.classList.remove("net-seeding");
  }
  art.addEventListener("animationend", grown);
  art.addEventListener("animationcancel", grown);
  const motion = document.createElement("button");
  motion.type = "button";
  motion.className = "net-motion";
  motion.setAttribute("aria-label", "Pause network animation");
  motion.addEventListener("click", () => {
    // Pausing during the entrance must leave the whole network readable.
    art.classList.remove("net-seeding");
    const paused = art.classList.toggle("net-still");
    motion.setAttribute(
      "aria-label",
      paused ? "Resume network animation" : "Pause network animation",
    );
  });
  art.before(motion);
}

/** Open the disc into two fans around the field. Keep neighbours together
 * in bearing order, but give each side roughly the same number of labels.
 * Coordinates are percentages of the art, as in the original SVG. */
export function fanNetwork(
  points: { x: number; y: number }[],
  field: { left: number; right: number; top: number; bottom: number },
  stacked: boolean,
): { x: number; y: number; transform: string }[] {
  const across = stacked ? "y" : "x";
  const along = stacked ? "x" : "y";
  const rays = points.map(({ x, y }) => {
    const radius = Math.hypot(x - 50, y - 50);
    return { x: (x - 50) / radius, y: (y - 50) / radius, radius };
  });
  const sorted = [...rays].sort((a, b) => a[across] - b[across]);
  const split = Math.ceil(sorted.length / 2);
  const fans = [sorted.slice(0, split), sorted.slice(split)] as const;
  for (const fan of fans) fan.sort((a, b) => a[along] - b[along]);
  return rays.map((ray) => {
    const first = fans[0].includes(ray);
    const fan = first ? fans[0] : fans[1];
    const i = fan.indexOf(ray);
    const t = (i + 0.5) / fan.length;
    const { radius } = ray;
    const edge = stacked
      ? first
        ? field.top
        : field.bottom
      : first
        ? field.left
        : field.right;
    const room = first ? -edge : 100 - edge;
    // A stagger leaves space above and below the short phone branches for names.
    const reach =
      (0.68 + radius / 150) *
      (stacked ? (i % 2 ? 0.69 : 0.46) : 0.83 * Math.sin(t * Math.PI));
    const ox = stacked ? 50 : edge;
    const oy = stacked ? edge : (field.top + field.bottom) / 2;
    const x = stacked ? 7 + 86 * t : ox + room * reach;
    const y = stacked
      ? oy + room * reach
      : 48 - (33 + radius / 8) * Math.cos(t * Math.PI);
    // Rotate and scale the *whole* etched group, not just its centreline.
    // The two translations put its old origin on the edge of the composer.
    const from = (Math.atan2(ray.y, ray.x) * 180) / Math.PI;
    const to = (Math.atan2(y - oy, x - ox) * 180) / Math.PI;
    const scale = Math.hypot(x - ox, y - oy) / radius;
    // Stretch along the route, not across it: leave the centre free for text.
    const width = Math.min(0.7, scale * 0.62);
    return {
      x,
      y,
      transform: `translate(${ox} ${oy}) rotate(${to}) scale(${scale} ${width}) rotate(${-from}) translate(-50 -50)`,
    };
  });
}

/** Ease crowded neighbours apart in screen pixels. Always start at the real
 * bearings so resizing or repeatedly opening the sheet never moves the map. */
export function spaceNetwork(
  points: { x: number; y: number }[],
  width: number,
  height: number,
  gap: number,
): { x: number; y: number }[] {
  const pins = points.map(({ x, y }) => ({
    x: (x * width) / 100,
    y: (y * height) / 100,
  }));
  for (let pass = 0; pass < 12; pass++) {
    let crowded = false;
    for (const [i, a] of pins.entries()) {
      for (let j = i + 1; j < pins.length; j++) {
        const b = pins[j];
        if (!b) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= gap - 0.01) continue;
        crowded = true;
        const step = (gap - distance) / 2;
        const x = distance ? (step * dx) / distance : step;
        const y = distance ? (step * dy) / distance : 0;
        a.x -= x;
        a.y -= y;
        b.x += x;
        b.y += y;
      }
    }
    if (!crowded) break;
    for (const pin of pins) {
      pin.x = Math.max(gap / 2, Math.min(width - gap / 2, pin.x));
      pin.y = Math.max(gap / 2, Math.min(height - gap / 2, pin.y));
    }
  }
  return pins.map(({ x, y }) => ({
    x: (x * 100) / width,
    y: (y * 100) / height,
  }));
}

/** The room kit owns source matching and lending the drawing to a phone.
 * This page adds the question stem and temporary inspection over its matches.
 * Sent as text, it borrows nothing: what it uses is handed to it. */
export function listenToNetwork(
  fan: typeof fanNetwork,
  space: typeof spaceNetwork,
  turns: Pick<typeof networkTurnMachine, "can" | "next">,
  lights: Pick<typeof networkLightsMachine, "can" | "next">,
): void {
  const starters = document.querySelector("[data-kept-questions]");
  if (starters) {
    // No drafted topics: offer the owner's published questions, not demo copy.
    const questions = document.querySelectorAll("[data-ask-answer] > summary");
    for (const summary of Array.from(questions).slice(0, 3)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = summary.textContent;
      button.dataset["askFill"] = summary.textContent;
      const item = document.createElement("li");
      item.append(button);
      starters.append(item);
    }
  }
  const layers = document.querySelectorAll<HTMLElement>(".net-layer");
  const layer = layers[0];
  if (!layer) return;
  const parts = document.querySelectorAll<HTMLElement>(
    ".net-layer [data-brain]",
  );
  const marks = Array.from(document.querySelectorAll<HTMLElement>(".net-mark"));
  // Save the original points once. A resize changes the fan, never the
  // underlying disc that the answer and the phone sheet use for attribution.
  const art = layer.querySelector(".net-art");
  const host = document.querySelector<HTMLElement>("[data-ask-box]");
  const routes = new Map(
    Array.from(layer.querySelectorAll<SVGGElement>(".net-reply"), (g) => [
      g.dataset["brain"],
      g,
    ]),
  );
  const index = new Map(marks.map((mark, i) => [mark.dataset["brain"], i]));
  const points = marks.map((mark) => ({
    x: parseFloat(mark.style.left),
    y: parseFloat(mark.style.top),
  }));
  function fitNames(): void {
    if (!art) return;
    const frame = art.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    const layout = window
      .getComputedStyle(art)
      .getPropertyValue("--fan")
      .trim();
    const field = layout
      ? host
          ?.querySelector(".opening__composer, .prompt-row")
          ?.getBoundingClientRect()
      : undefined;
    const spread =
      field &&
      fan(
        points,
        {
          left: (100 * (field.left - frame.left)) / frame.width,
          right: (100 * (field.right - frame.left)) / frame.width,
          top: (100 * (field.top - frame.top)) / frame.height,
          bottom: (100 * (field.bottom - frame.top)) / frame.height,
        },
        layout === "stacked",
      );
    const button = marks[0]?.querySelector("a")?.offsetWidth ?? 0;
    const disc =
      !spread && button && frame.width < 480
        ? space(points, frame.width, frame.height, button + 3)
        : points;
    marks.forEach((mark, i) => {
      const group = routes.get(mark.dataset["brain"]);
      const tip = spread?.[i];
      const start = points[i];
      const point = tip ?? disc[i];
      if (!point || !start) return;
      mark.style.left = `${point.x}%`;
      mark.style.top = `${point.y}%`;
      if (tip) group?.setAttribute("transform", tip.transform);
      else if (Math.hypot(point.x - start.x, point.y - start.y) > 0.001) {
        // Keep each etched route rooted at Rizom and end it at its moved pin.
        const angle =
          Math.atan2(point.y - 50, point.x - 50) -
          Math.atan2(start.y - 50, start.x - 50);
        const scale =
          Math.hypot(point.x - 50, point.y - 50) /
          Math.hypot(start.x - 50, start.y - 50);
        group?.setAttribute(
          "transform",
          `translate(50 50) rotate(${(angle * 180) / Math.PI}) scale(${scale}) translate(-50 -50)`,
        );
      } else group?.removeAttribute("transform");
    });
    for (const link of art.querySelectorAll<SVGPathElement>(
      "[data-from][data-to]",
    )) {
      const a = disc[index.get(link.dataset["from"]) ?? -1];
      const b = disc[index.get(link.dataset["to"]) ?? -1];
      if (a && b)
        link.setAttribute(
          "d",
          `M${a.x} ${a.y} Q${(a.x + b.x) / 2} 50 ${b.x} ${b.y}`,
        );
    }
    const occupied = Array.from(art.querySelectorAll("i, .net-origin"), (el) =>
      el.getBoundingClientRect(),
    );
    if (field) occupied.push(field);
    // A long name must also clear the caption directly below the fan.
    const bottom = frame.bottom + (field ? 0 : 10);
    const labels = marks.flatMap((mark) => {
      const name = mark.querySelector<HTMLElement>(".net-name");
      if (!name?.offsetWidth) return [];
      const pin = mark.getBoundingClientRect();
      const { width, height } = name.getBoundingClientRect();
      return [{ name, pin, width, height }];
    });
    // Give the least flexible (widest) labels first choice.
    labels.sort((a, b) => b.width - a.width);
    for (const { name, pin, width, height } of labels) {
      const x = pin.left + pin.width / 2,
        y = pin.top + pin.height / 2;
      // Leave room for the corners of the rotated organization marks.
      const gap = frame.width < 400 ? 11 : 13;
      const left = Math.max(
        frame.left,
        Math.min(frame.right - width, x - width / 2),
      );
      const above = new DOMRect(left, y - height - gap, width, height);
      const below = new DOMRect(left, y + gap, width, height);
      const sides =
        y < frame.top + frame.height / 2 ? [above, below] : [below, above];
      const fits = (r: DOMRect): boolean =>
        r.top >= frame.top - 10 &&
        r.bottom <= bottom &&
        r.left >= frame.left &&
        r.right <= frame.right &&
        !labels.some(
          ({ pin: other }) =>
            other !== pin &&
            r.left + width / 2 > other.left &&
            r.left + width / 2 < other.right &&
            r.top + height / 2 > other.top &&
            r.top + height / 2 < other.bottom,
        ) &&
        !occupied.some(
          (o) =>
            r.left < o.right + 1 &&
            r.right > o.left - 1 &&
            r.top < o.bottom + 1 &&
            r.bottom > o.top - 1,
        );
      let spot = sides.find(fits);
      // When the usual positions fail, search a few pixels farther out on
      // each side, keeping the name close to the pin it describes.
      const cx = x - width / 2,
        cy = y - height / 2;
      for (let extra = 0; !spot && extra <= 28; extra += 3) {
        const dx = width / 2 + gap + extra;
        const dy = height / 2 + gap + extra;
        for (let shift = 0; !spot && shift <= Math.max(dx, dy); shift += 3) {
          for (const sign of [-1, 1]) {
            if (shift <= dx)
              spot = [
                new DOMRect(cx + sign * shift, cy - dy, width, height),
                new DOMRect(cx + sign * shift, cy + dy, width, height),
              ].find(fits);
            if (!spot && shift <= dy)
              spot = [
                new DOMRect(cx - dx, cy + sign * shift, width, height),
                new DOMRect(cx + dx, cy + sign * shift, width, height),
              ].find(fits);
            if (spot) break;
          }
        }
      }
      // The control retains its accessible name and the inspection caption.
      name.style.visibility = spot ? "" : "hidden";
      if (!spot) continue;
      name.style.inset = `${spot.top - pin.top}px auto auto ${spot.left - pin.left}px`;
      occupied.push(spot);
    }
  }
  const sizes = art && new window.ResizeObserver(fitNames);
  // On tablets the box uses display:contents. Follow the actual control
  // through the lazy mount and when a multi-line draft changes its height.
  let composer: Element | null = null;
  function watchComposer(): void {
    if (!host || !sizes || composer?.isConnected) return;
    if (composer) sizes.unobserve(composer);
    composer = host.querySelector(".opening__composer, .brain-box-bottom");
    if (composer) sizes.observe(composer);
  }
  if (art && sizes) {
    sizes.observe(art);
    if (host) sizes.observe(host);
    watchComposer();
    void document.fonts.ready.then(fitNames);
  }
  const caption = layer.querySelector("figcaption");
  const hint = caption?.textContent ?? "";
  const profile = document.createElement("a");
  profile.textContent = "Profile ↗";
  const stem = layer.querySelector<SVGSVGElement>(".net-stem");
  const column = document.querySelector("[data-ask-column]");
  // The same drawing is lent to the phone sheet. Only a completed live
  // answer folds it; saved answers and desktop keep the full drawing.
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "net-toggle";
  const action = document.createElement("span");
  const contributors = document.createElement("span");
  toggle.append(action, contributors);
  layer.prepend(toggle);
  function fold(compact: boolean): void {
    toggle.setAttribute("aria-expanded", String(!compact));
    action.textContent = compact ? "Show network" : "Collapse network";
    if (
      compact &&
      layer?.contains(document.activeElement) &&
      host?.hasAttribute("data-ask-sheet")
    )
      toggle.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", () => {
    pin(null);
    fold(toggle.getAttribute("aria-expanded") === "true");
  });
  document.addEventListener("ask:aimed", () => {
    pin(null);
    fold(true);
  });
  const sources = new Map<string, string>();
  let conversation: AskSourcesDetail["sources"] = [];
  let lighting: NetworkLights = "conversation";
  function light(step: Parameters<typeof lights.next>[1]): void {
    lighting = lights.next(lighting, step) ?? lighting;
  }
  function openedAnswer(): Element | null {
    return document.querySelector("details[data-ask-answer][open]");
  }
  // Web Chat can announce the sources before React commits the rows. Resolve
  // the owning reply at interaction time, not when the event arrives.
  function activeAnswer(): Element | null {
    const saved = lighting === "saved" ? openedAnswer() : null;
    if (saved) return saved;
    const replies = host?.querySelectorAll(".guest-assistant");
    return replies?.[replies.length - 1] ?? host;
  }
  let pinned: HTMLElement | null = null;
  let anchor: Element | null = null;
  let turn: NetworkTurn = "resting";
  let captionKey = "";
  // Without script the marks are ordinary profile links. With the drawing
  // active they toggle inspection; the caption carries the profile link.
  for (const mark of marks) {
    const link = mark.querySelector("a");
    if (!link) continue;
    link.setAttribute("role", "button");
    link.setAttribute("aria-pressed", "false");
    link.addEventListener("keydown", (event) => {
      if (event.key === " ") {
        event.preventDefault();
        if (!event.repeat) link.click();
      }
    });
  }
  // The caption follows the entire list in the DOM. Put its one link in
  // the tab sequence immediately after the Brain that opened it.
  layer.addEventListener("keydown", (event) => {
    if (
      event.key !== "Tab" ||
      !pinned ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    const button = pinned.querySelector("a");
    if (event.target === button && !event.shiftKey) {
      inspect(pinned);
      if (!profile.isConnected) return;
      event.preventDefault();
      profile.focus();
    } else if (event.target === profile) {
      const next = event.shiftKey
        ? button
        : pinned.nextElementSibling?.querySelector("a");
      if (!next) return;
      event.preventDefault();
      next.focus();
    }
  });
  function pin(mark: HTMLElement | null): void {
    pinned?.querySelector("a")?.setAttribute("aria-pressed", "false");
    pinned = mark;
    pinned?.querySelector("a")?.setAttribute("aria-pressed", "true");
    inspect(pinned);
  }

  // Draw from the edge of the active row, never across the words. On the
  // phone sheet the composer is below the scrolling answer: stop at the dock.
  function connect(): void {
    if (!stem) return;
    const from =
      turn === "asking" ? host?.querySelector(".prompt-row") : anchor;
    const box = stem.getBoundingClientRect();
    const start = from?.getBoundingClientRect();
    const narrow = window.matchMedia("(max-width: 60rem)").matches;
    const y = start ? start.top + start.height / 2 : 0;
    const clip = from?.closest("[data-ask-column]")?.getBoundingClientRect();
    if (
      !start?.height ||
      !box.width ||
      (turn !== "asking" && narrow) ||
      (!narrow &&
        (y < 0 ||
          y > window.innerHeight ||
          (clip && (y < clip.top || y > clip.bottom))))
    ) {
      stem.replaceChildren();
      return;
    }
    const u = box.width / 2,
      v = box.height / 2;
    const x = start.right - box.left,
      top = y - box.top;
    const edge = host?.hasAttribute("data-ask-sheet")
      ? box.height
      : start.bottom - box.top;
    const curve = (bend: number): string =>
      narrow
        ? `M${u} ${edge} C${u + bend} ${edge} ${u - bend} ${v} ${u} ${v}`
        : `M${x} ${top} C${x + (u - x) * 0.45} ${top} ${u * 0.4} ${v + bend} ${u} ${v}`;
    // Move existing paths as the conversation scrolls without restarting
    // the one-shot pulse. The final stroke carries it back to the row.
    if (stem.lastElementChild?.getAttribute("d") === curve(0)) return;
    [-24, -10, 16, 0].forEach((bend, index) => {
      let path = stem.children[index];
      if (!path) {
        path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("pathLength", "1");
        stem.append(path);
      }
      path.setAttribute("d", curve(bend));
    });
  }
  function inspect(mark: HTMLElement | null, row: Element | null = null): void {
    const id = mark?.dataset["brain"];
    const local = !!row && !mark;
    for (const part of parts)
      part.classList.toggle("is-hot", !!id && part.dataset["brain"] === id);
    layer?.classList.toggle("inspecting", !!id || local);
    layer?.classList.toggle("at-origin", local);
    for (const item of document.querySelectorAll("[data-ask-hot]"))
      item.removeAttribute("data-ask-hot");
    anchor = row;
    if (row) row.setAttribute("data-ask-hot", "");
    else if (id) {
      for (const item of activeAnswer()?.querySelectorAll(
        "[data-ask-source]",
      ) ?? []) {
        if (sources.get(item.getAttribute("data-ask-source") ?? "") !== id)
          continue;
        item.setAttribute("data-ask-hot", "");
        anchor ??= item;
      }
    }
    layer?.classList.toggle("tracing", !!anchor && turn !== "asking");
    connect();
    // Do not replace a profile link between pointer-down and click.
    const key = `${id ?? ""}:${local}:${mark === pinned}`;
    if (!caption || captionKey === key) return;
    captionKey = key;
    const link = mark?.querySelector("a");
    if (link && mark) {
      caption.textContent = [
        link.getAttribute("aria-label"),
        mark.dataset["topics"],
      ]
        .filter(Boolean)
        .join(" · ");
      if (mark === pinned) {
        profile.href = link.href;
        profile.setAttribute(
          "aria-label",
          `${link.getAttribute("aria-label")} profile`,
        );
        caption.append(" ", profile);
      }
    } else caption.textContent = local ? "Rizom" : hint;
  }
  type Source = AskSourcesDetail["sources"][number];
  interface Citations {
    cited: { key: string; source: Source }[];
    unmatched: Source[];
  }
  // Reviewed recipients are not citations. Only the subsequent answer
  // event can give a mark contributor status or link it to a source row.
  function reviewing(domains: string[], sending: boolean): void {
    for (const part of parts) {
      const chosen = domains.includes(part.dataset["brain"] ?? "");
      part.classList.toggle("is-reviewed", chosen);
      part.classList.toggle("is-outgoing", chosen && sending);
    }
  }
  host?.addEventListener("ask:consultation", (event) => {
    if (!(event instanceof window.CustomEvent)) return;
    const { domains, sending }: { domains: string[]; sending: boolean } =
      event.detail;
    reviewing(domains, sending);
  });
  // Only the box emits a live answer. Showing a saved one uses the same
  // matcher via the document without overwriting that conversation.
  host?.addEventListener("ask:sources", (event) => {
    if (!(event instanceof window.CustomEvent)) return;
    const detail: AskSourcesDetail = event.detail;
    conversation = detail.sources;
    light("converse");
    fold(true);
  });
  document.addEventListener("ask:cited", (event) => {
    if (!(event instanceof window.CustomEvent)) return;
    reviewing([], false);
    const { cited, unmatched }: Citations = event.detail;
    sources.clear();
    const lit = new Set(cited.map(({ key }) => key));
    for (const { key, source } of cited) sources.set(source.id, key);
    for (const source of unmatched) {
      if (
        (!source.brain && !source.id.startsWith("agent:")) ||
        source.brain?.name.toLowerCase() === "rizom"
      )
        sources.set(source.id, "");
    }
    const local = [...sources.values()].includes("");
    if (lighting === "conversation") {
      const names = marks
        .filter((mark) => lit.has(mark.dataset["brain"] ?? ""))
        .map((mark) => mark.querySelector("a")?.getAttribute("aria-label"));
      if (local) names.unshift("Rizom");
      contributors.textContent = names.join(" · ");
    }
    for (const part of parts)
      part.classList.toggle("is-lit", lit.has(part.dataset["brain"] ?? ""));
    for (const drawing of layers) {
      drawing.classList.toggle("has-replies", lit.size > 0);
      drawing.classList.toggle("is-rizom", local);
    }
    pin(null);
  });
  function cite(list: unknown): void {
    document.dispatchEvent(
      new CustomEvent("ask:sources", { detail: { sources: list } }),
    );
  }
  document.addEventListener("ask:lent", () => {
    if (!lights.can(lighting, "close")) return;
    light("close");
    cite(conversation);
  });
  document.addEventListener(
    "toggle",
    (event) => {
      if (
        !(event.target instanceof window.Element) ||
        !event.target.hasAttribute("data-ask-answer")
      )
        return;
      const saved = openedAnswer();
      light(saved ? "open" : "close");
      if (!saved) return cite(conversation);
      try {
        cite(JSON.parse(saved.getAttribute("data-ask-answer") ?? "[]"));
      } catch {
        cite([]);
      }
    },
    true,
  );
  // An inline citation is traceable only if it is an actual link to a
  // listed source in this same answer. Never assign sentences by order.
  function listing(target: Element): Element | null {
    const row = target.closest("[data-ask-source]");
    if (row) return row;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const answer = link?.closest(".guest-assistant, .asked__answer");
    if (!link || !answer) return null;
    const matches = Array.from(
      answer.querySelectorAll<HTMLAnchorElement>("[data-ask-source] a[href]"),
    ).filter((a) => a.href === link.href);
    return matches.length === 1
      ? (matches[0]?.closest("[data-ask-source]") ?? null)
      : null;
  }
  function sourceBrain(row: Element): string | undefined {
    if (activeAnswer()?.contains(row))
      return sources.get(row.getAttribute("data-ask-source") ?? "");
    // A source key is not unique across answers. For a previous reply,
    // use its own directory id or an unambiguous byline on that row.
    const name = row.getAttribute("data-ask-brain")?.toLowerCase();
    const key = row.getAttribute("data-ask-source");
    if (!name && key?.startsWith("agent:")) return key.slice(6) || undefined;
    if (!name || name === "rizom") return "";
    const matches = marks.filter(
      (mark) =>
        mark.querySelector("a")?.getAttribute("aria-label")?.toLowerCase() ===
        name,
    );
    return matches.length === 1 ? matches[0]?.dataset["brain"] : undefined;
  }
  function point(event: Event, on: boolean): void {
    const target = event.target;
    if (!(target instanceof window.Element)) return;
    const row = listing(target);
    // Crossing from a source title to its byline is still the same trace.
    if (
      !on &&
      row &&
      event instanceof window.MouseEvent &&
      event.relatedTarget instanceof window.Element &&
      row.contains(event.relatedTarget)
    )
      return;
    const id = row && sourceBrain(row);
    const mark = row
      ? marks.find((m) => m.dataset["brain"] === id)
      : target.closest<HTMLElement>(".net-mark");
    if (!mark && (!row || id !== "")) return;
    if (!on) inspect(pinned);
    else inspect(mark ?? null, row);
  }
  // An incoming answer can put a row under a stationary pointer. Wait for
  // intentional movement before narrowing the contributors to that row.
  let hovered: EventTarget | null = null;
  document.addEventListener("mousemove", (event) => {
    if (document.activeElement === profile || hovered === event.target) return;
    hovered = event.target;
    point(event, true);
  });
  document.addEventListener("mouseout", (event) => {
    if (hovered !== event.target) return;
    hovered = null;
    point(event, false);
  });
  document.addEventListener("focusin", (e) => point(e, true));
  document.addEventListener("focusout", (e) => point(e, false));
  layer.addEventListener("click", (event) => {
    if (!(event.target instanceof window.Element)) return;
    const mark = event.target.closest<HTMLElement>(".net-mark");
    if (
      !mark ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    // On a phone let the room's tap-to-source behaviour take precedence.
    if (
      host?.hasAttribute("data-ask-sheet") &&
      mark.hasAttribute("data-ask-cited")
    )
      return;
    event.preventDefault();
    pin(pinned === mark ? null : mark);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !pinned) return;
    if (document.activeElement === profile) pinned.querySelector("a")?.focus();
    pin(null);
  });
  if (!host || !stem) return;
  // The actual pending message covers keyboard, button, retry and the first
  // lazy-loaded submission. It goes away on streaming, failure or stop.
  new window.MutationObserver(() => {
    watchComposer();
    const waiting = host.querySelector(".brain-box-waiting");
    const next = turns.next(turn, waiting ? "ask" : "settle");
    // The completion event can precede React removing the waiting row.
    // Only the start of a new turn should unfold the map again.
    if (next === "asking" || !host.querySelector(".guest-message"))
      toggle.removeAttribute("aria-expanded");
    if (!next) return;
    turn = next;
    layer.classList.toggle("asking", turn === "asking");
    if (turn === "asking") {
      light("converse");
      conversation = [];
      cite(conversation);
    }
    connect();
  }).observe(host, { childList: true, subtree: true });
  const follow = (): void => {
    if (turn === "asking" || anchor) connect();
  };
  document.addEventListener("scroll", follow, true);
  window.addEventListener("resize", follow);
  const observer = new window.ResizeObserver(follow);
  observer.observe(host);
  observer.observe(stem);
  if (column) observer.observe(column);
}
