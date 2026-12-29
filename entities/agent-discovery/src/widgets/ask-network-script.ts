// The Rizom Ask room's etched routes. One static weave per route, batched
// by line weight. The dashboard has no chat-driven animation or answer state.
function drawNetwork(): void {
  const host = document.querySelector<HTMLElement>("[data-ask-network]");
  const art = host?.querySelector<HTMLElement>(".net-art");
  const habitat = art?.querySelector<SVGGElement>(".net-habitat");
  if (!host || !art || !habitat) return;
  const marks = Array.from(
    art.querySelectorAll<HTMLButtonElement>(".net-mark"),
  );
  const routes = Array.from(art.querySelectorAll<SVGGElement>(".net-reply"));
  const peers = new Map(
    Array.from(
      document.querySelectorAll<HTMLElement>("[data-peer-id]"),
      (node) => [node.dataset["peerId"], node],
    ),
  );
  const title = host.querySelector(".net-reading strong");
  const copy = host.querySelector(".net-reading p");
  const link = host.querySelector<HTMLAnchorElement>(".net-reading a");
  if (!title || !copy || !link) return;
  const initial = [title.textContent, copy.textContent];
  let selected: HTMLButtonElement | undefined;
  function inspect(mark?: HTMLButtonElement): void {
    const id = mark?.dataset["proximityNode"];
    art?.classList.toggle("inspecting", !!mark);
    for (const route of routes)
      route.classList.toggle("is-hot", route.dataset["route"] === id);
    for (const peer of marks) {
      peer.classList.toggle("is-hot", peer === mark);
      peer.setAttribute("aria-pressed", String(peer === selected));
    }
  }
  function select(mark?: HTMLButtonElement): void {
    if (!title || !copy || !link) return;
    selected = mark;
    inspect(mark);
    title.textContent = mark?.textContent ?? initial[0] ?? "";
    const reading =
      mark?.dataset["status"] === "approved"
        ? peers.get(mark.dataset["proximityNode"])
        : undefined;
    copy.textContent =
      reading?.querySelector("[data-peer-skill]")?.textContent ??
      mark?.dataset["description"] ??
      initial[1] ??
      "";
    link.hidden = !reading;
    if (reading) link.href = "#" + reading.id;
    else link.removeAttribute("href");
  }
  for (const mark of marks) {
    mark.onpointerenter = mark.onfocus = (): void => inspect(mark);
    mark.onpointerleave = mark.onblur = (): void => inspect(selected);
    mark.onclick = (): void => select(selected === mark ? undefined : mark);
  }
  const featured = marks.find((mark) => {
    const peer = peers.get(mark.dataset["proximityNode"]);
    return (
      mark.dataset["status"] === "approved" &&
      peer?.hasAttribute("data-featured-peer") &&
      peer.querySelector("[data-peer-skill]")
    );
  });
  if (featured) select(featured);
  host.onkeydown = (event): void => {
    if (event.key === "Escape") select();
  };
  // Place names around actual mark bounds; omit a name rather than cover
  // another location. Its button, accessible name and list remain available.
  function fit(): void {
    if (!art) return;
    const frame = art.getBoundingClientRect();
    const boxes = Array.from(art.querySelectorAll("i,.net-origin"), (el) =>
      el.getBoundingClientRect(),
    );
    const labels = marks.flatMap((mark) => {
      const label = mark.querySelector<HTMLElement>(".net-name");
      if (!label) return [];
      label.hidden = false;
      return [
        {
          label,
          pin: mark.getBoundingClientRect(),
          width: label.offsetWidth,
          height: label.offsetHeight,
        },
      ];
    });
    for (const { label, pin, width, height } of labels.sort(
      (a, b) => b.width - a.width,
    )) {
      const x = pin.x + pin.width / 2,
        y = pin.y + pin.height / 2;
      const left = Math.max(
        frame.left,
        Math.min(frame.right - width, x - width / 2),
      );
      const candidates = [
        [left, y - 13 - height],
        [left, y + 13],
        [x + 15, y - height / 2],
        [x - 15 - width, y - height / 2],
      ] as const;
      const slot = candidates.find(
        ([l, t]) =>
          l >= frame.left &&
          l + width <= frame.right &&
          t >= frame.top &&
          t + height <= frame.bottom &&
          !boxes.some(
            (b) =>
              b.left < l + width + 3 &&
              b.right > l - 3 &&
              b.top < t + height + 2 &&
              b.bottom > t - 2,
          ),
      );
      if (!slot) {
        label.hidden = true;
        continue;
      }
      label.style.left = slot[0] - pin.x + "px";
      label.style.top = slot[1] - pin.y + "px";
      boxes.push(new DOMRect(slot[0], slot[1], width, height));
    }
  }
  new ResizeObserver(fit).observe(art);
  void document.fonts.ready.then(fit);
  let seed = 20;
  const random = (): number => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const point = (x: number, y: number): string =>
    `${x.toFixed(2)} ${y.toFixed(2)}`;
  function path(group: SVGGElement, name: string, d: string): void {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("class", "net-" + name);
    el.setAttribute("d", d);
    group.prepend(el);
  }
  const detail = Math.min(1, 32 / routes.length);
  for (const group of routes) {
    const route = group.querySelector<SVGPathElement>(".net-thread");
    if (!route?.getTotalLength) continue;
    const length = route.getTotalLength(),
      steps = Math.ceil(length * 1.35);
    const line = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps,
        { x, y } = route.getPointAtLength(length * t);
      const a = route.getPointAtLength(length * t - 0.15),
        b = route.getPointAtLength(length * t + 0.15);
      return { x, y, t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    });
    const strands = Array.from({ length: Math.ceil(7 * detail) }, (_, i) => {
      const offset = random() * 6,
        wave = 8 + random() * 10;
      return (
        "M" +
        line
          .map(({ x, y, t, angle }) => {
            const delta =
              Math.sin(t * Math.PI) *
              ((i - 3) * (0.76 + 0.28 * Math.sin(t * wave + offset)) +
                2.35 * Math.sin(t * 7 + offset) +
                0.5 * Math.sin(t * 18 + offset) +
                0.22 * Math.sin(t * 38 + offset));
            return point(
              x - Math.sin(angle) * delta,
              y + Math.cos(angle) * delta,
            );
          })
          .join("L")
      );
    }).join("");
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
        dy = y + size * Math.sin(angle),
        bend = angle + random() * 1.3 - 0.65;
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
      if (random() < (t < 0.4 ? 0.19 : 0.58) * detail)
        sprout(
          x,
          y,
          angle + (random() < 0.5 ? -1 : 1) * (0.28 + random()),
          1.4 + random() * 3.8,
          2,
        );
      spores += `M${point(x + random() * 5 - 2.5, y + random() * 5 - 2.5)}h0.01`;
    }
    for (const [name, d] of Object.entries({ strands, roots, spores }))
      path(group, name, d);
  }
  path(
    habitat,
    "dust",
    Array.from({ length: 560 }, () => {
      const angle = random() * Math.PI * 2,
        radius = Math.sqrt(random()) * 49;
      return `M${point(50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius)}h0.01`;
    }).join(""),
  );
}
export const askNetworkScript: string = `(${drawNetwork.toString()})();`;
