/**
 * The homepage's drawing: the network at rest (you, a team, the network),
 * then your brain, growing from one lantern to a seat in it. The files draw
 * a home with your lantern lit inside, then gather into it, the places you
 * talk to it reach out, it is yours,
 * then your team's, then the network's, the peers light around it, it is one
 * brain among many in an economy, and the files are still yours, in a ring,
 * at the end.
 */
import {
  gathered,
  organism,
  placed,
  ring,
  scatter,
  type NodePlace,
  type Organism,
  type Thread,
} from "./organism";

const C = 300;
/** Capture: a column of files on the left. */
const docsIn = Array.from({ length: 8 }, (_, i): [number, number] => [
  88 + (i % 2) * 64,
  118 + i * 50,
]);
/** Why a brain: the files as a home, from the roof's peak around its walls. */
const house: [number, number][] = [
  [C, 168],
  [404, 268],
  [404, 352],
  [404, 436],
  [C, 436],
  [196, 436],
  [196, 352],
  [196, 268],
];
/** Your data: the files around you. */
const docsRound = ring(8, 172, -Math.PI / 2);
/** Ask: the places you talk to it. */
const chans: [number, number][] = [
  [C, 96],
  [514, C],
  [C, 504],
  [86, C],
];
/** You, team, network: the team close around you. */
const team = ring(3, 78, -Math.PI / 2);
/** Connect: the peers, and where they drift once the files ring you. */
const peers = ring(7, 200, -Math.PI / 3).map(([x, y], i): [number, number] => [
  x + (scatter(i) - 0.5) * 44,
  y + (scatter(i + 9) - 0.5) * 44,
]);
const beyond = peers.map(([x, y]): [number, number] => [
  x * 1.12 - C * 0.12,
  y * 1.12 - C * 0.12,
]);
/** The opening: a small team and a network, at rest beside you. */
const triangle = (cx: number, cy: number, size: number): [number, number][] => [
  [cx, cy - size],
  [cx - size * 0.87, cy + size * 0.5],
  [cx + size * 0.87, cy + size * 0.5],
];
const smallTeam = triangle(300, 285, 58);
const network: [number, number][] = [
  [478, 248],
  [532, 292],
  [508, 356],
  [446, 344],
  [448, 284],
];
/** Where this goes: one brain among many, spread as a sunflower's seeds. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const economy = Array.from({ length: 26 }, (_, i): [number, number] => {
  const radius = 128 + 160 * Math.sqrt((i + 0.5) / 26);
  const angle = i * GOLDEN + 0.6;
  const wobble = 1 + 0.08 * Math.sin(i * 2.3);
  return [
    C + Math.cos(angle) * radius * wobble,
    C + Math.sin(angle) * radius * 0.92 * wobble,
  ];
});
/** Every third of them a lantern of its own. */
const isLantern = (i: number): boolean => i % 3 === 0;

const lantern = (x: number, y: number, r: number): NodePlace => [x, y, r, 1];
const ids = (points: readonly unknown[], prefix: string): string[] =>
  points.map((_, i) => `${prefix}${i}`);
const D = ids(docsIn, "D");
const K = ids(chans, "K");
const T = ids(team, "T");
const P = ids(peers, "P");
const E = ids(economy, "E");
/** Threads from the lantern to each node. */
const spokes = (nodes: readonly string[], prefix: string): Thread[] =>
  nodes.map((id, i) => [`${prefix}${i}`, "L", id, 0]);
/** Threads around a ring of nodes. */
const cycle = (nodes: readonly string[], prefix: string): Thread[] =>
  nodes.map((id, i) => [
    `${prefix}${i}`,
    id,
    nodes[(i + 1) % nodes.length] ?? id,
    0,
  ]);
const names = (threads: readonly Thread[]): string[] =>
  threads.map((thread) => thread[0]);

const gather: Thread[] = D.map((id, i) => [`d${i}`, id, "L", (i - 3.5) * 6]);
const channels = spokes(K, "k");
const teamSpokes = spokes(T, "t");
const teamRing = cycle(T, "tt");
const peerSpokes = spokes(P, "p");
const peerRing = cycle(P, "q");
const keep = spokes(D, "r");
/** The home's outline, and the eave under its roof. */
const home: Thread[] = [...cycle(D, "h"), ["h-eave", "D1", "D7", 0]];
const opening: Thread[] = [
  ["y12", "Y0", "Y1", 0],
  ["y23", "Y1", "Y2", 0],
  ["y31", "Y2", "Y0", 0],
  ["you-team", "L", "Y1", 60],
  ["team-net", "Y2", "N3", -50],
  ["n12", "N0", "N1", 0],
  ["n23", "N1", "N2", 0],
  ["n34", "N2", "N3", 0],
  ["n45", "N3", "N4", 0],
  ["n51", "N4", "N0", 0],
  ["n13", "N0", "N2", 0],
];
/** Each of the economy's brains to its two nearest, every pair once. */
const nearest = (i: number): number[] =>
  economy
    .map((q, j): [number, number] => [
      j,
      Math.hypot((economy[i]?.[0] ?? 0) - q[0], (economy[i]?.[1] ?? 0) - q[1]),
    ])
    .filter(([j]) => j !== i)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 2)
    .map(([j]) => j);
const economyLinks: Thread[] = [
  ...new Map(
    economy.flatMap((_, i) =>
      nearest(i).map((j): [string, Thread] => {
        const [lo, hi] = i < j ? [i, j] : [j, i];
        return [`e${lo}-${hi}`, [`e${lo}-${hi}`, `E${lo}`, `E${hi}`, 8]];
      }),
    ),
  ).values(),
];

export const brainOrganism: Organism = organism({
  id: "brain-org",
  kinds: {
    L: "lantern",
    ...Object.fromEntries(D.map((id) => [id, "doc"])),
    ...Object.fromEntries(
      E.map((id, i) => [id, isLantern(i) ? "lantern" : ""]),
    ),
  },
  stages: [
    // The opening: you, a small team and the network, at rest.
    {
      L: lantern(110, C, 10),
      ...placed(smallTeam, "Y", 5),
      ...placed(network, "N", 5),
    },
    // Why a brain: the files draw a home, your lantern lit inside.
    { L: lantern(C, 352, 13), ...placed(house, "D") },
    // Answers: the files gather from the left into your brain.
    { L: lantern(C + 110, C, 12), ...placed(docsIn, "D") },
    // Capabilities: your brain at the centre, four channels reaching out.
    {
      L: lantern(C, C, 13),
      ...placed(chans, "K", 7),
      ...gathered(docsIn, "D", [C, C]),
    },
    // You, team, network: your team close around you, the network faint beyond.
    {
      L: lantern(C, C, 12),
      ...placed(team, "T"),
      ...placed(peers, "P", 3.5, 0.3),
      ...gathered(chans, "K", [C, C]),
    },
    // The collective: the peers light around you.
    {
      L: lantern(C, C, 12),
      ...placed(peers, "P"),
      ...gathered(team, "T", [C, C]),
    },
    // Where this goes: one brain among many.
    {
      L: lantern(C, C, 8),
      ...Object.fromEntries(
        economy.map(([x, y], i): [string, NodePlace] => [
          `E${i}`,
          [x, y, isLantern(i) ? 6 : 4, 1],
        ]),
      ),
    },
    // Stays yours: the files ring you; the peers stay, faint, further out.
    {
      L: lantern(C, C, 13),
      ...placed(docsRound, "D"),
      ...placed(beyond, "P", 4, 0.25),
    },
  ],
  links: [
    ...opening,
    ...gather,
    ...channels,
    ...teamSpokes,
    ...teamRing,
    ...peerSpokes,
    ...peerRing,
    ...economyLinks,
    ...keep,
    ...home,
  ],
  visible: [
    names(opening),
    names(home),
    names(gather),
    names(channels),
    [...names(teamSpokes), ...names(teamRing)],
    [...names(peerSpokes), ...names(peerRing)],
    names(economyLinks),
    names(keep),
  ],
  flowing: [
    [],
    [],
    names(gather),
    names(channels),
    names(teamSpokes),
    names(peerSpokes).filter((_, i) => i % 2 === 0),
    names(economyLinks).filter((_, i) => i % 5 === 0),
    [],
  ],
  labels: [
    [],
    [[C, 476, "a home you own"]],
    [
      [C + 110, C + 46, "your brain"],
      [120, 560, "notes, essays, decisions"],
    ],
    [
      [C, 74, "your site"],
      [548, C + 5, "Discord", "start"],
      [C, 536, "Claude, over MCP"],
      [52, C + 5, "the terminal", "end"],
    ],
    [
      [C, C + 34, "you"],
      [C, 380, "your team"],
      [C, 540, "the network"],
    ],
    [[C, 552, "a light on the map"]],
    [[C, 572, "one brain among many"]],
    [[C, 528, "markdown, in git, on your server"]],
  ],
});
