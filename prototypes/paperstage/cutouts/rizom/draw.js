// Draws the Rizom theatre's silhouette set: `bun prototypes/paperstage/cutouts/rizom/draw.js`.
// One style: flat cut paper in brand purples, a thin amber rim on the edge
// the lamp catches (the same shape a hair towards the lamp, behind), no
// outlines; only lit things (notes, lanterns, far brains, nodes) glow.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = import.meta.dir;
// The live rizom.ai dark theme: brass on night, cream for what is lit.
const AMBER = "#D4AF37";
const GLOW = "#E8CC6A";
const PALE = "#FAF8F3";
const NIGHT = "#14132B";
const NEAR = "#4A2378";
const MIDDLE = "#2E1757";
const FAR = "#160D2C";

/** A deterministic random, so the set draws the same every time. */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const pts = (list) => list.map(([x, y]) => `${x},${y}`).join(" ");
const poly = (list) => `<polygon points="${pts(list)}"/>`;

/** A silhouette: the shapes in a fill, with a rim towards the lamp behind. */
function silhouette(
  id,
  shapes,
  fill,
  { rim = AMBER, dx = -1.6, dy = -2 } = {},
) {
  return {
    defs: `<g id="${id}">${shapes}</g>`,
    use: `<use href="#${id}" fill="${rim}" transform="translate(${dx} ${dy})"/><use href="#${id}" fill="${fill}"/>`,
  };
}

const GLOW_FILTER = `<filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="9"/></filter>`;

function svg(name, viewBox, parts, comment) {
  const defs = parts
    .filter((p) => p.defs)
    .map((p) => p.defs)
    .join("");
  const body = parts
    .map((p) => (typeof p === "string" ? p : p.use))
    .join("\n  ");
  const file = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
  <!-- ${comment} -->
  <defs>${GLOW_FILTER}${defs}</defs>
  ${body}
</svg>
`;
  writeFileSync(join(dir, `${name}.svg`), file);
}

/** A hand lantern, hexagonal, lit from inside, hanging at (x, y) from its string. */
function lantern(x, y, scale = 1, strength = 1) {
  const s = (v) => v * scale;
  const cap = [
    [x - s(8), y + s(6)],
    [x + s(8), y + s(6)],
    [x + s(6), y + s(11)],
    [x - s(6), y + s(11)],
  ];
  const body = [
    [x - s(10), y + s(11)],
    [x + s(10), y + s(11)],
    [x + s(15), y + s(26)],
    [x + s(10), y + s(41)],
    [x - s(10), y + s(41)],
    [x - s(15), y + s(26)],
  ];
  const foot = [
    [x - s(6), y + s(41)],
    [x + s(6), y + s(41)],
    [x + s(4), y + s(46)],
    [x - s(4), y + s(46)],
  ];
  const core = [
    [x - s(5), y + s(16)],
    [x + s(5), y + s(16)],
    [x + s(8), y + s(26)],
    [x + s(5), y + s(36)],
    [x - s(5), y + s(36)],
    [x - s(8), y + s(26)],
  ];
  return `<circle cx="${x}" cy="${y + s(26)}" r="${s(30)}" fill="${AMBER}" opacity="${0.6 * strength}" filter="url(#glow)"/>
  <rect x="${x - 0.8}" y="${y}" width="1.6" height="${s(7)}" fill="${FAR}"/>
  <polygon points="${pts(cap)}" fill="${FAR}"/>
  <polygon points="${pts(body)}" fill="${GLOW}"/>
  <polygon points="${pts(core)}" fill="${PALE}"/>
  <rect x="${x - 0.8}" y="${y + s(11)}" width="1.6" height="${s(30)}" fill="${AMBER}" opacity=".7"/>
  <polygon points="${pts(foot)}" fill="${FAR}"/>`;
}

/** A standing figure in a cloak, facing right (1) or left (-1), feet at y. */
function figure(cx, feet, height, facing = 1) {
  const k = height / 270;
  const X = (x) => cx + x * k * facing;
  const Y = (y) => feet - (270 - y) * k;
  const map = (list) =>
    list.map(([x, y]) => [Number(X(x).toFixed(1)), Number(Y(y).toFixed(1))]);
  const head = map([
    [-12, 4],
    [10, 0],
    [22, 14],
    [27, 26],
    [21, 28],
    [19, 40],
    [5, 48],
    [-10, 42],
    [-18, 24],
  ]);
  const neck = map([
    [-4, 46],
    [8, 46],
    [8, 60],
    [-4, 60],
  ]);
  const cloak = map([
    [-18, 60],
    [18, 58],
    [30, 74],
    [34, 126],
    [40, 196],
    [50, 270],
    [-50, 270],
    [-40, 196],
    [-34, 126],
    [-28, 76],
  ]);
  return poly(head) + poly(neck) + poly(cloak);
}

// --- The owner, a puppet in pieces, all on one 200×400 canvas so the pieces
// line up placed on="owner" place="top" size="full". The shoulder joint is
// the canvas centre (100, 200), the pivot the arms turn around.
const owner = silhouette("o", figure(80, 400, 270, 1), NEAR);
svg(
  "owner",
  "0 0 200 400",
  [owner],
  "The owner, standing, facing right; arms are separate pieces.",
);

const armLow = silhouette(
  "a",
  poly([
    [94, 192],
    [108, 190],
    [124, 244],
    [112, 250],
  ]) +
    poly([
      [110, 242],
      [124, 246],
      [152, 262],
      [146, 272],
    ]) +
    `<circle cx="150" cy="267" r="6"/>`,
  NEAR,
);
svg(
  "arm-low",
  "0 0 200 400",
  [armLow, lantern(151, 268, 1)],
  "The owner's arm, lantern at the hip; shoulder at the canvas centre.",
);

const armHigh = silhouette(
  "a",
  poly([
    [94, 196],
    [106, 190],
    [134, 158],
    [124, 150],
  ]) +
    poly([
      [124, 152],
      [136, 160],
      [146, 112],
      [134, 108],
    ]) +
    `<circle cx="141" cy="108" r="6"/>`,
  NEAR,
);
svg(
  "arm-high",
  "0 0 200 400",
  [armHigh, lantern(141, 108, 1.15, 1.2)],
  "The owner's arm, lantern raised; enter it with raise.",
);

// --- Notes: small lit sheets, floating.
function sheet(x, y, angle, scale = 1) {
  const lines = [22, 32, 42, 52, 62]
    .map(
      (ly, i) =>
        `<rect x="8" y="${ly}" width="${[40, 44, 34, 42, 28][i]}" height="3" fill="${AMBER}" opacity=".55"/>`,
    )
    .join("");
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    <rect x="-6" y="-6" width="72" height="88" fill="${AMBER}" opacity=".5" filter="url(#glow)"/>
    <polygon points="0,0 46,0 60,14 60,76 0,76" fill="${PALE}"/>
    <polygon points="46,0 46,14 60,14" fill="${GLOW}"/>${lines}
  </g>`;
}
svg(
  "notes",
  "0 0 300 220",
  [
    sheet(22, 92, -12),
    sheet(104, 34, 6, 0.95),
    sheet(170, 112, -5, 0.9),
    sheet(226, 40, 13, 0.85),
  ],
  "Notes: four small lit sheets, the owner's files.",
);

// --- Mycelium: under the floor, spreading sideways; a few hyphae break the
// surface; a few nodes are lit.
{
  const r = random(11);
  const TOP = 44;
  const BOTTOM = 106;
  const strands = [];
  const nodes = [];
  const grow = (x, y, angle, length, width, depth) => {
    if (depth > 4 || length < 14) return;
    const ex = x + Math.cos(angle) * length;
    let ey = y + Math.sin(angle) * length;
    // Turn back at the floor and the bottom instead of piling up there.
    if (ey < TOP) ey = TOP + (TOP - ey) * 0.5;
    if (ey > BOTTOM) ey = BOTTOM - (ey - BOTTOM) * 0.5;
    const mx = (x + ex) / 2 + (r() - 0.5) * length * 0.4;
    const my = (y + ey) / 2 + (r() - 0.5) * length * 0.3;
    strands.push(
      `<path d="M${x.toFixed(1)} ${y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke-width="${width.toFixed(1)}"/>`,
    );
    if (depth >= 3 && r() < 0.22) nodes.push([ex, ey, 1.4 + r() * 1.8]);
    const branches = 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < branches; i++)
      grow(
        ex,
        ey,
        angle + (r() - 0.5) * 1.6,
        length * (0.62 + r() * 0.2),
        Math.max(0.8, width * 0.65),
        depth + 1,
      );
  };
  for (let i = 0; i < 8; i++) {
    const x = 60 + i * 125 + (r() - 0.5) * 40;
    const y = 84 + (r() - 0.5) * 30;
    grow(x, y, (r() - 0.5) * 0.7, 70 + r() * 30, 2.6, 0);
    grow(x, y, Math.PI + (r() - 0.5) * 0.7, 60 + r() * 30, 2.2, 1);
  }
  // Hyphae breaking the surface.
  for (let i = 0; i < 7; i++)
    grow(
      90 + i * 140 + r() * 40,
      74,
      -Math.PI / 2 + (r() - 0.5) * 0.8,
      26,
      1.4,
      3,
    );
  const ground = `<polygon points="0,110 0,70 60,66 150,74 260,64 380,72 500,62 620,70 740,64 860,74 960,66 1000,68 1000,110"/>`;
  const mass = silhouette("m", ground, "#1A1033", {
    dy: -1.5,
    dx: 0,
    rim: "rgb(232 119 34 / .6)",
  });
  const lit = nodes
    .map(
      ([x, y, n]) =>
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(n * 3).toFixed(1)}" fill="${AMBER}" opacity=".35" filter="url(#glow)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n.toFixed(1)}" fill="${PALE}"/>`,
    )
    .join("");
  svg(
    "roots",
    "0 0 1000 110",
    [
      mass,
      `<g fill="none" stroke="#5B2E8F" stroke-linecap="round" opacity=".85">${strands.join("")}</g>`,
      lit,
    ],
    "Mycelium: under the floor, spreading sideways, a few nodes lit.",
  );
}

// --- The team: three silhouettes, facing left towards the owner.
const team = silhouette(
  "t",
  figure(70, 360, 230, -1) +
    figure(160, 360, 270, -1) +
    figure(245, 360, 210, -1),
  MIDDLE,
);
svg("team", "0 0 300 360", [team], "Teammates: three figures, facing left.");

// --- Other brains, far off: a deep flat with small lit figures on it.
{
  // A ridge cut from paper, both edges jagged, hung far upstage.
  const ridge = [
    [0, 112],
    [48, 92],
    [96, 108],
    [150, 70],
    [204, 96],
    [250, 62],
    [306, 90],
    [352, 74],
    [400, 96],
  ];
  const under = ridge.map(([x, y], i) => [x, y + 22 + (i % 2) * 8]).reverse();
  const hills = poly([...ridge, ...under]);
  const flat = silhouette("h", hills, FAR, {
    rim: "rgb(140 130 200 / .35)",
    dx: 0,
    dy: -1.5,
  });
  const people = [
    [48, 92],
    [150, 70],
    [250, 62],
    [352, 74],
    [204, 96],
  ]
    .map(([x, y], i) => {
      const h = 30 - (i % 2) * 6;
      const body = figure(x, y + 1, h, i % 2 ? -1 : 1);
      return `<g fill="${FAR}">${body}</g><circle cx="${x}" cy="${y - h * 0.83}" r="${h * 0.6}" fill="${AMBER}" opacity=".55" filter="url(#glow)"/><circle cx="${x}" cy="${y - h * 0.83}" r="${h * 0.12}" fill="${PALE}"/>`;
    })
    .join("");
  svg(
    "far",
    "0 0 400 140",
    [flat, people],
    "Other brains: a far flat, small figures with lit heads.",
  );
}

// --- The cage that drops from the flies over the notes.
{
  const bars = [];
  for (let x = 22; x <= 278; x += 23) {
    const top = 86 - Math.sqrt(Math.max(0, 128 ** 2 - (x - 150) ** 2)) * 0.36;
    bars.push(
      poly([
        [x - 2.2, top],
        [x + 2.2, top],
        [x + 2.2, 286],
        [x - 2.2, 286],
      ]),
    );
  }
  const dome = [];
  for (let a = 0; a <= 20; a++) {
    const t = Math.PI * (a / 20);
    dome.push([150 - Math.cos(t) * 132, 86 - Math.sin(t) * 46]);
  }
  for (let a = 20; a >= 0; a--) {
    const t = Math.PI * (a / 20);
    dome.push([150 - Math.cos(t) * 124, 86 - Math.sin(t) * 40]);
  }
  const shapes =
    poly([
      [148, 0],
      [152, 0],
      [152, 34],
      [148, 34],
    ]) +
    `<circle cx="150" cy="36" r="7"/>` +
    poly(dome.map(([x, y]) => [Number(x.toFixed(1)), Number(y.toFixed(1))])) +
    poly([
      [16, 84],
      [284, 84],
      [284, 92],
      [16, 92],
    ]) +
    bars.join("") +
    poly([
      [10, 284],
      [290, 284],
      [294, 300],
      [6, 300],
    ]);
  svg(
    "cage",
    "0 0 300 300",
    [silhouette("c", shapes, "#2A1446")],
    "A cage, dropped from the flies over the notes.",
  );
}

// --- Lanterns, many: the invitation.
{
  const r = random(5);
  const spots = [
    [70, 120, 0.7],
    [170, 40, 1],
    [280, 150, 0.8],
    [380, 60, 1.2],
    [470, 170, 0.7],
    [560, 30, 0.9],
    [650, 130, 1.1],
    [740, 70, 0.75],
    [120, 260, 0.55],
    [330, 280, 0.6],
    [520, 290, 0.5],
    [700, 250, 0.6],
  ];
  const parts = spots
    .map(([x, y, s]) => {
      const string = `<rect x="${x - 0.6}" y="0" width="1.2" height="${y}" fill="${MIDDLE}" opacity=".8"/>`;
      return string + lantern(x + (r() - 0.5) * 10, y, s * 1.6, 0.5 + s * 0.5);
    })
    .join("\n  ");
  svg(
    "lanterns",
    "0 0 800 400",
    [parts],
    "Lanterns, many, hanging from the flies: everyone with a brain of their own.",
  );
}

// ===== The grove: roots, trunks, branches, lights, constellations. =====

const f1 = (v) => Number(v.toFixed(1));
/** A limb: tapered from width w at its base to a point at its tip. */
function limb(x1, y1, x2, y2, w) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  return poly([
    [f1(x1 + nx), f1(y1 + ny)],
    [f1(x2 + nx * 0.15), f1(y2 + ny * 0.15)],
    [f1(x2 - nx * 0.15), f1(y2 - ny * 0.15)],
    [f1(x1 - nx), f1(y1 - ny)],
  ]);
}

/** A trunk standing on the ground at y=437, roots reaching down into the soil. */
function trunk(cx, top, w, { limbs = false } = {}) {
  const ground = 437;
  const h = ground - top;
  const body = poly([
    [f1(cx - w / 2), ground],
    [f1(cx - w * 0.42), f1(ground - h * 0.3)],
    [f1(cx - w * 0.3), f1(ground - h * 0.65)],
    [f1(cx - w * 0.16), top],
    [f1(cx + w * 0.16), top],
    [f1(cx + w * 0.32), f1(ground - h * 0.6)],
    [f1(cx + w * 0.44), f1(ground - h * 0.28)],
    [f1(cx + w / 2), ground],
  ]);
  // Roots as deep as the trunk is tall above them: a taproot and laterals.
  const roots =
    limb(cx + w * 0.3, ground - 4, cx + w * 1.8, ground + 70, w * 0.42) +
    limb(cx - w * 0.3, ground - 4, cx - w * 1.7, ground + 64, w * 0.42) +
    limb(cx, ground - 2, cx + w * 0.4, ground + 300, w * 0.5) +
    limb(cx + w * 1.6, ground + 62, cx + w * 2.8, ground + 190, w * 0.22) +
    limb(cx - w * 1.5, ground + 58, cx - w * 2.6, ground + 230, w * 0.22) +
    limb(cx + w * 0.25, ground + 150, cx + w * 1.6, ground + 262, w * 0.18) +
    limb(cx + w * 0.1, ground + 110, cx - w * 1.2, ground + 290, w * 0.18);
  const arms = limbs
    ? limb(
        cx - w * 0.2,
        top + h * 0.45,
        cx - w * 1.7,
        top + h * 0.12,
        w * 0.3,
      ) +
      limb(
        cx + w * 0.2,
        top + h * 0.3,
        cx + w * 1.5,
        top + h * 0.02,
        w * 0.28,
      ) +
      limb(cx - w * 0.1, top + h * 0.2, cx - w * 0.9, top - h * 0.08, w * 0.2) +
      limb(cx, top + 6, cx + w * 0.2, top - h * 0.14, w * 0.2)
    : "";
  return body + roots + arms;
}

/** A small lit sheet hanging from a branch: an essay, an answer, a page. */
function leaf(x, y, angle, scale = 1) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    <rect x="-1" y="0" width="2" height="8" fill="${MIDDLE}"/>
    <rect x="-10" y="4" width="22" height="28" fill="${AMBER}" opacity=".3" filter="url(#glow)"/>
    <rect x="-8" y="8" width="17" height="20" rx="1.5" fill="${NIGHT}" stroke="${AMBER}" stroke-width="1"/>
    <rect x="-5" y="14" width="10" height="1.6" fill="${AMBER}" opacity=".6"/>
    <rect x="-5" y="18" width="12" height="1.6" fill="${AMBER}" opacity=".6"/>
    <rect x="-5" y="22" width="8" height="1.6" fill="${AMBER}" opacity=".6"/>
  </g>`;
}

/** A light: a soft glow with a four-pointed core. */
function light(x, y, r, strength = 1) {
  // Small lights far off are dots; near ones have the site's brass ring.
  if (r < 10)
    return `<circle cx="${x}" cy="${y}" r="${f1(r * 1.4)}" fill="${GLOW}" opacity="${f1(0.3 * strength)}" filter="url(#glow)"/>
  <circle cx="${x}" cy="${y}" r="${f1(r * 0.32)}" fill="${PALE}" opacity="${f1(0.55 + 0.45 * strength)}"/>`;
  return `<circle cx="${x}" cy="${y}" r="${f1(r * 1.5)}" fill="${GLOW}" opacity="${f1(0.4 * strength)}" filter="url(#glow)"/>
  <circle cx="${x}" cy="${y}" r="${f1(r * 0.5)}" fill="${PALE}" stroke="${AMBER}" stroke-width="${f1(r * 0.16)}"/>`;
}

// Notes in the soil, on the roots' canvas, so they line up placed on="roots".
{
  const r = random(23);
  const sheets = [70, 170, 300, 420, 560, 660, 800, 930, 240, 720]
    .map((x, i) => {
      const y = i < 8 ? 100 + r() * 170 : 220 + r() * 50;
      const a = (r() - 0.5) * 50;
      return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)}) scale(${f1(1.6 + r() * 0.8)})">
    <rect x="-12" y="-14" width="24" height="28" fill="${AMBER}" opacity=".28" filter="url(#glow)"/>
    <rect x="-7" y="-9" width="14" height="18" rx="1.5" fill="${NIGHT}" stroke="${AMBER}" stroke-width="1"/>
    <rect x="-5" y="-4" width="9" height="1.2" fill="${AMBER}" opacity=".7"/>
    <rect x="-5" y="-1" width="10" height="1.2" fill="${AMBER}" opacity=".7"/>
    <rect x="-5" y="2" width="7" height="1.2" fill="${AMBER}" opacity=".7"/>
    <rect x="-5" y="5" width="9" height="1.2" fill="${AMBER}" opacity=".7"/>
  </g>`;
    })
    .join("\n  ");
  svg(
    "soil-notes",
    "0 0 1000 300",
    [sheets],
    "Notes in the soil: the files the roots find. Drawn on the rhizome's canvas.",
  );
}

// Your trunk, bare; its branches are a piece of their own on the same canvas.
svg(
  "trunk",
  "0 0 200 780",
  [silhouette("t", trunk(100, 70, 34), NEAR)],
  "A brain: one trunk, its roots in the soil. Ground at y=437.",
);

{
  const arms =
    limb(97, 250, 38, 150, 9) +
    limb(66, 196, 52, 160, 4) +
    limb(103, 205, 166, 118, 8) +
    limb(140, 160, 172, 150, 4) +
    limb(98, 150, 54, 84, 6) +
    limb(102, 112, 142, 52, 5) +
    limb(100, 72, 102, 30, 4);
  svg(
    "branches",
    "0 0 200 780",
    [
      silhouette("b", arms, NEAR),
      leaf(38, 150, 6),
      leaf(172, 150, -4, 0.9),
      leaf(166, 118, -8),
      leaf(54, 84, 10, 0.9),
      leaf(142, 52, -6, 0.85),
    ],
    "Branches: the work it puts out where others reach it, lit sheets hanging from them. Same canvas as trunk.svg.",
  );
}

// The team's trunks, two by two, on their own canvases (ground at y=437).
svg(
  "grove-left",
  "0 0 340 780",
  [
    silhouette(
      "g",
      trunk(150, 150, 28, { limbs: true }) +
        trunk(262, 110, 32, { limbs: true }),
      MIDDLE,
    ),
  ],
  "Two teammates' trunks, from the same roots.",
);
svg(
  "grove-right",
  "0 0 340 780",
  [
    silhouette(
      "g",
      trunk(82, 120, 30, { limbs: true }) +
        trunk(196, 170, 26, { limbs: true }),
      MIDDLE,
    ),
  ],
  "Two more teammates' trunks.",
);

svg(
  "star",
  "0 0 100 100",
  [light(50, 50, 24)],
  "One light: a brain, switched on.",
);

// The living map: many lights, some joined by faint lines still forming.
{
  const r = random(41);
  const lights = [];
  const free = (x, y) =>
    !(x < 380 && y < 90) &&
    !(x > 430 && x < 570 && y < 80) &&
    !(x > 850 && y < 80);
  for (let tries = 0; lights.length < 42 && tries < 4000; tries++) {
    const x = 30 + r() * 940;
    const y = 14 + Math.pow(r(), 1.2) * 400;
    if (!free(x, y)) continue;
    if (lights.some(([lx, ly]) => Math.hypot(lx - x, ly - y) < 46)) continue;
    lights.push([f1(x), f1(y), 3 + r() * 6]);
  }
  const lines = [];
  lights.forEach(([x, y], i) => {
    const near = lights
      .map(([lx, ly], j) => [Math.hypot(lx - x, ly - y), j])
      .filter(([d, j]) => j > i && d < 120)
      .sort((a, b) => a[0] - b[0])
      .slice(0, r() < 0.5 ? 1 : 2);
    for (const [, j] of near)
      lines.push(
        `<line x1="${x}" y1="${y}" x2="${lights[j][0]}" y2="${lights[j][1]}"/>`,
      );
  });
  svg(
    "sky",
    "0 0 1000 700",
    [
      `<g stroke="${AMBER}" stroke-width="1" stroke-dasharray="3 6" opacity=".32">${lines.join("")}</g>`,
      lights.map(([x, y, s]) => light(x, y, s, 0.45 + s / 15)).join("\n  "),
    ],
    "The living map: other brains' lights, joined by meaning; some lines still forming.",
  );
}

// The one tree: a single trunk, everything branching from it, under one
// broad canopy that holds the lights. The platform, and the org chart.
{
  const r = random(9);
  let shapes = poly([
    [166, 560],
    [178, 440],
    [188, 330],
    [212, 330],
    [222, 440],
    [234, 560],
  ]);
  const limbs = [
    [196, 340, 86, 214, 22],
    [200, 336, 200, 150, 20],
    [204, 340, 318, 206, 22],
    [130, 270, 66, 252, 9],
    [262, 262, 336, 246, 9],
  ];
  for (const [x1, y1, x2, y2, w] of limbs) shapes += limb(x1, y1, x2, y2, w);
  const crown = [
    [64, 236, 58],
    [104, 168, 70],
    [200, 118, 88],
    [296, 168, 70],
    [336, 236, 58],
    [150, 222, 64],
    [250, 222, 64],
    [200, 190, 74],
  ];
  shapes += crown
    .map(([x, y, rad]) => `<circle cx="${x}" cy="${y}" r="${rad}"/>`)
    .join("");
  const captive = Array.from({ length: 16 }, () => {
    const [x, y, rad] = crown[Math.floor(r() * crown.length)];
    const a = r() * Math.PI * 2;
    const d = r() * rad * 0.7;
    return `<circle cx="${f1(x + Math.cos(a) * d)}" cy="${f1(y + Math.sin(a) * d)}" r="${f1(2 + r() * 2)}" fill="${AMBER}" opacity=".4"/>`;
  }).join("");
  svg(
    "tree",
    "0 0 400 560",
    [silhouette("p", shapes, "#24113f"), captive],
    "The platform: one tree, one trunk, one canopy holding every light, dimmed.",
  );
}
// The rhizome: a cross-section of the ground, the root system spreading
// through it, a few nodes lit. The surface is at y=60; trunks stand on it.
{
  const r = random(17);
  const TOP = 66;
  const BOTTOM = 292;
  const strands = [];
  const nodes = [];
  const grow = (x, y, angle, length, width, depth) => {
    if (depth > 5 || length < 12) return;
    const ex = x + Math.cos(angle) * length;
    let ey = y + Math.sin(angle) * length;
    if (ey < TOP) ey = TOP + (TOP - ey) * 0.5;
    if (ey > BOTTOM) ey = BOTTOM - (ey - BOTTOM) * 0.5;
    const mx = (x + ex) / 2 + (r() - 0.5) * length * 0.4;
    const my = (y + ey) / 2 + (r() - 0.5) * length * 0.3;
    strands.push(
      `<path d="M${f1(x)} ${f1(y)} Q${f1(mx)} ${f1(my)} ${f1(ex)} ${f1(ey)}" stroke-width="${f1(width)}" stroke="${width > 1.6 ? "rgb(212 175 55 / .3)" : "rgb(250 248 243 / .1)"}"/>`,
    );
    if (depth >= 2 && r() < 0.2) nodes.push([ex, ey, 1.6 + r() * 2.2]);
    const branches = 2 + (r() < 0.35 ? 1 : 0);
    for (let i = 0; i < branches; i++)
      grow(
        ex,
        ey,
        angle + (r() - 0.5) * 1.5,
        length * (0.66 + r() * 0.2),
        Math.max(0.9, width * 0.66),
        depth + 1,
      );
  };
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 115 + (r() - 0.5) * 40;
    const y = 90 + r() * 170;
    grow(x, y, (r() - 0.5) * 0.9, 80 + r() * 40, 3.4, 0);
    grow(x, y, Math.PI + (r() - 0.5) * 0.9, 70 + r() * 40, 3, 0);
  }
  const surface = [
    [0, 64],
    [70, 58],
    [160, 66],
    [270, 56],
    [390, 64],
    [500, 54],
    [620, 62],
    [740, 56],
    [860, 66],
    [960, 58],
    [1000, 60],
  ];
  const ground = silhouette(
    "s",
    poly([...surface, [1000, 300], [0, 300]]),
    "#100a1f",
    { dx: 0, dy: -2, rim: "rgb(212 175 55 / .55)" },
  );
  const lit = nodes
    .map(
      ([x, y, n]) =>
        `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(n * 2.4)}" fill="${AMBER}" opacity=".22" filter="url(#glow)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(n * 0.7)}" fill="${PALE}" opacity=".8"/>`,
    )
    .join("");
  svg(
    "rhizome",
    "0 0 1000 300",
    [
      ground,
      `<g fill="none" stroke-linecap="round">${strands.join("")}</g>`,
      lit,
    ],
    "The rhizome: the ground in cross-section, one root system spreading through it.",
  );
}
console.log("drawn: grove");
