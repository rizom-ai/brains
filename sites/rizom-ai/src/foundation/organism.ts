/**
 * The Foundation's drawing: the same fourteen Brains,
 * each holding its own memory, rearranged chapter by chapter. The Foundation
 * is never a node among them and never in the middle; it is the ground they
 * stand on.
 *
 * 0. The opening: the Brains apart, each on its own.
 * 1. The case: Brains joined to their neighbors, with no center.
 * 2. What a Brain is: one of them up close, with the notes it answers from.
 * 3. Members' writing: four authors keep an article beside them; the
 *    Foundation's selection is a thread through the articles, not a hub.
 * 4. The mission: the Brains move out of the middle and connect around it.
 * 5. Events: the same Brains meet in three smaller groups.
 * 6. Why a foundation: the ring stands on a common line.
 * 7. Supporters contribute to that line, not to a central owner. The drawing
 *    leaves with this chapter.
 */
import { illustratedOrganism, nodeIcon } from "../story/glyph";
import commonsStyles from "./commons.css" with { type: "text" };
import {
  gathered,
  placed,
  ring,
  type Label,
  type NodePlace,
  type Organism,
  type Thread,
} from "../story/organism";

type Point = [number, number];

const C = 300;
const at = (p: Point, r: number, o = 1): NodePlace => [p[0], p[1], r, o];
const ids = (n: number, prefix: string): string[] =>
  Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const names = (threads: Thread[]): string[] => threads.map((t) => t[0]);
const pointAt = (points: Point[], i: number): Point => points[i] ?? [C, C];
const threads = (
  prefix: string,
  pairs: readonly (readonly [string, string, number?])[],
): Thread[] =>
  pairs.map(([from, to, bend], i) => [`${prefix}${i}`, from, to, bend ?? 0]);

/* ---- the lights, as the case opens: scattered, joined to neighbors ---- */

const scattered: Point[] = [
  [105, 150],
  [235, 100],
  [370, 135],
  [495, 95],
  [520, 230],
  [400, 255],
  [270, 225],
  [150, 290],
  [90, 420],
  [225, 405],
  [350, 370],
  [480, 385],
  [400, 500],
  [215, 520],
];
const L = ids(scattered.length, "L");

/* ---- the opening: the same lights, apart, before any thread ---- */

// Each stands farther out and a little off its place in the network.
const apart: Point[] = scattered.map(([x, y]) => [
  C + (x - C) * 1.18 + 14 * Math.sin(x * 0.07 + y * 0.13),
  C + (y - C) * 1.18 + 14 * Math.cos(x * 0.11 - y * 0.05),
]);

const neighbors = threads("nb", [
  ["L0", "L1", -12],
  ["L1", "L6", 10],
  ["L6", "L2", -10],
  ["L2", "L3", 12],
  ["L3", "L4", -10],
  ["L4", "L5", 10],
  ["L5", "L10", -12],
  ["L6", "L7", 10],
  ["L7", "L0", -12],
  ["L7", "L9", 12],
  ["L9", "L8", -10],
  ["L9", "L10", 10],
  ["L10", "L11", -10],
  ["L11", "L4", 12],
  ["L11", "L12", 10],
  ["L12", "L13", -12],
  ["L13", "L9", 10],
]);

/* ---- one Brain up close, and the notes it answers from ---- */

const CLOSE = "L10";
const notesAt: Point[] = [
  [180, 190],
  [420, 190],
  [180, 386],
  [420, 386],
];

/* ---- members' writing: articles beside their authors ---- */

const authors = [0, 3, 8, 11];
const articleAt: Point[] = [
  [187, 181],
  [421, 164],
  [160, 357],
  [402, 423],
];
const D = ids(articleAt.length, "D");
const authorship = threads(
  "au",
  authors.map((a, i) => [`L${a}`, `D${i}`] as const),
);
// The selection threads through the articles, in order around the page.
const selection = threads("se", [
  ["D0", "D1", -40],
  ["D1", "D3", -40],
  ["D3", "D2", -40],
  ["D2", "D0", -40],
]);

const notes = threads(
  "no",
  D.map((id, i) => [CLOSE, id, i % 2 ? 14 : -14] as const),
);

/* ---- the mission: out of the middle, joined around it ---- */

const angleOrder = scattered
  .map(([x, y], i) => ({ i, a: Math.atan2(y - C, x - C) }))
  .sort((p, q) => p.a - q.a)
  .map(({ i }) => i);
// Preserve angular order, so no two participants swap seats on the way out.
const seats = ring(L.length, 229, -Math.PI + Math.PI / L.length);
const decentered = scattered.map((_, i) =>
  pointAt(seats, angleOrder.indexOf(i)),
);
// Up close, the other Brains step back to a wider ring in the same order.
const others = angleOrder.filter((i) => `L${i}` !== CLOSE);
const behind = ring(others.length, 238, -Math.PI / 2, C, 288);
const back = Object.fromEntries(
  others.map((i, k) => [`L${i}`, at(pointAt(behind, k), 5, 0.2)] as const),
);
// Each participant connects to the next, never to a hub.
const byAngle = angleOrder.map((i) => `L${i}`);
const around = threads(
  "ar",
  byAngle.map((id, k) => [id, byAngle[(k + 1) % byAngle.length] ?? id, -8]),
);

/* ---- events: the same lights meet ---- */

const table = byAngle.slice(0, 5);
const watchers = byAngle.slice(5, 9);
const program = byAngle.slice(9);
const screen: Point = [458, 145];
const circle = (
  group: string[],
  x: number,
  y: number,
  start: number,
): (readonly [string, NodePlace])[] => {
  const points = ring(group.length, 82, start, x, y);
  return group.map((id, k) => [id, at(pointAt(points, k), 6)] as const);
};
const met = Object.fromEntries([
  ...circle(table, 146, 145, -Math.PI),
  ...watchers.map((id, k) => [id, at([368 + k * 60, 248], 6)] as const),
  ...circle(program, C, 433, 0),
]);
const gathering = (prefix: string, group: string[]): Thread[] =>
  threads(
    prefix,
    group.map((id, k) => [id, group[(k + 1) % group.length] ?? id, -24]),
  );
const atTable = gathering("tb", table);
const watching = threads(
  "wa",
  watchers.map((id) => [id, "SV"]),
);
const together = gathering("pg", program);

/* ---- the root: the commons under the network ---- */

const rootAt: Point[] = Array.from({ length: 9 }, (_, i) => [60 + i * 60, 508]);
const root = threads("rt", [["R0", "R8"]]);
// The network above it, lifted to leave the root its room.
const lifted: Point[] = scattered.map(([x, y]) => [x, 0.7 * y]);
const giftAt: Point[] = rootAt.map(([x], i) => [x, 453 - (i % 3) * 12]);
const G = ids(giftAt.length, "G");
const giving = threads(
  "gv",
  G.map((id, i) => [id, `R${i}`]),
);

/* ---- why a foundation: held in the root, every Brain standing on it ---- */

const held: Point[] = decentered.map(([x, y]) => [
  C + (x - C) * 0.82,
  229 + (y - C) * 0.82,
]);
const rootPlaced = placed(rootAt, "R", 0);

export const foundationOrganism: Organism = illustratedOrganism({
  id: "commons-org",
  styles: commonsStyles,
  artwork: {
    ...Object.fromEntries(L.map((id) => [id, nodeIcon("brain", 52)])),
    ...Object.fromEntries(D.map((id) => [id, nodeIcon("file", 46)])),
    SV: nodeIcon("site", 64),
    CODE: nodeIcon("terminal", 56),
    METHOD: nodeIcon("file", 56),
    NAME: nodeIcon("brain", 56),
  },
  kinds: {
    ...Object.fromEntries(L.map((l) => [l, "lantern"])),
    ...Object.fromEntries(D.map((d) => [d, "doc"])),
    ...Object.fromEntries(G.map((g) => [g, "lit"])),
    SV: "doc",
  },
  stages: [
    // 0. The opening.
    placed(apart, "L"),
    // 1. The case.
    placed(scattered, "L"),
    // 2. What a Brain is.
    {
      ...back,
      [CLOSE]: at([C, 288], 9),
      ...placed(notesAt, "D"),
    },
    // 3. Members' writing.
    {
      ...placed(scattered, "L", 6, 0.32),
      // Leave the selection thread clear of the other members' marks.
      L2: at([350, 70], 6, 0.32),
      L5: at([356, 257], 6, 0.32),
      L7: at([92, 273], 6, 0.32),
      L9: at([237, 460], 6, 0.32),
      ...Object.fromEntries(
        authors.map((a) => [`L${a}`, at(pointAt(scattered, a), 8)]),
      ),
      ...placed(articleAt, "D"),
    },
    // 4. The mission.
    { ...placed(decentered, "L", 8), ...gathered(articleAt, "D", [C, C]) },
    // 5. Events.
    { ...met, SV: at(screen, 1) },
    // 6. Why a foundation.
    {
      ...placed(held, "L"),
      ...rootPlaced,
      CODE: at(pointAt(rootAt, 2), 1),
      METHOD: at(pointAt(rootAt, 4), 1),
      NAME: at(pointAt(rootAt, 6), 1),
      ...placed(rootAt, "G", 0, 0),
    },
    // 7. Founding supporters.
    {
      ...placed(lifted, "L", 7, 0.8),
      ...rootPlaced,
      ...placed(giftAt, "G", 7),
    },
  ],
  links: [
    ...neighbors,
    ...notes,
    ...authorship,
    ...selection,
    ...around,
    ...atTable,
    ...watching,
    ...together,
    ...root,
    ...giving,
  ],
  visible: [
    [],
    names(neighbors),
    names(notes),
    [...names(authorship), ...names(selection)],
    names(around),
    [...names(atTable), ...names(watching), ...names(together)],
    [...names(around), ...names(root)],
    [...names(neighbors), ...names(root), ...names(giving)],
  ],
  flowing: [
    [],
    ["nb2", "nb9", "nb14"],
    names(notes),
    names(selection),
    names(around).filter((_, i) => i % 3 === 0),
    names(watching),
    [],
    names(giving).filter((_, i) => i % 2 === 0),
  ],
  labels: [
    [],
    [],
    [[C, 584, "one Brain, and the notes it answers from"]],
    [[C, 584, "each article stays beside its author"]],
    [[C, C + 4, "no one in the middle"]],
    [
      [146, 284, "a roundtable"],
      [421, 56, "the work, shown live"],
      [C, 578, "a public program"],
    ],
    [[C, 584, "the code, the method, the name, held in common"]],
    [[C, 584, "the first year, started by founding supporters"]],
  ] satisfies Label[][],
});
