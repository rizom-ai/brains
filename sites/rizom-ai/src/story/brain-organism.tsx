/** @jsxImportSource react */
import type { JSX } from "react";
import { nodeIcon } from "./glyph";
import brainStyles from "./brain.css" with { type: "text" };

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
  [84, 532],
  [228, 532],
  [372, 532],
  [516, 532],
];
/** The team draws on the same reviewed note. */
const team: [number, number][] = [
  [122, 124],
  [C, 80],
  [478, 124],
];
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
  const radius = 270 * Math.sqrt((i + 2) / 27);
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
const D = ids(house, "D");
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

// Two pages come out of the house; the rest fold into the Brain.
const gather: Thread[] = [
  ["d2", "D2", "L", -32],
  ["d5", "D5", "L", 32],
];
const channels: Thread[] = K.map((id, i) => [
  `k${i}`,
  "L",
  id,
  (1.5 - i) * 100,
]);
const teamSpokes = spokes(T, "t");
// The exchange follows one route. Its reply retraces the same connection.
const exchange: Thread = ["p0", "L", "P0", -100];
const separation = 164;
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
/** The reader's Brain follows the same nearest-neighbor rule as its peers. */
const members = [
  { id: "L", x: C, y: C },
  ...economy.map(([x, y], i) => ({ id: `E${i}`, x, y })),
];
const pairs = new Map<string, Thread>();
for (const from of members) {
  const neighbors = members
    .filter((to) => to !== from)
    .map((to) => ({ to, distance: Math.hypot(from.x - to.x, from.y - to.y) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2);
  for (const { to } of neighbors) {
    const name = [from.id, to.id].sort().join("-");
    pairs.set(name, [name, from.id, to.id, 8]);
  }
}
const economyLinks = [...pairs.values()];

// The open ends mark the boundary of the same Brain through every stage.
// Only the central light gets this frame, even among many other Brains.
const joint = (
  <g className="brain-joint" fill="none" strokeWidth={7}>
    <path
      stroke="currentColor"
      d="M-3-32h-20a10 10 0 0 0-10 10V10a10 10 0 0 0 10 10h20"
    />
    <path
      className="glyph-signal"
      d="M3-20h20a10 10 0 0 1 10 10v32a10 10 0 0 1-10 10H3"
    />
  </g>
);
// The house is a cutaway: a folded roof over a lit doorway, with the
// documents themselves forming its joints. The walls leave with the files.
const binding = (
  <g
    className="archive-house"
    fill="none"
    stroke="currentColor"
    strokeWidth={5}
  >
    <path className="archive-light" d="M-104-32 0-132H78L182-32H104Z" />
    <path d="M-146 10 0-132 146 10M-104-32v168H157q25 0 25-25V-32M104-32v168" />
    <path d="M-48 136V41q0-34 34-34h28q34 0 34 34v95M-140 156H35" />
    <path className="archive-light" d="M-48 97h96v39h-96Z" />
    <path
      className="glyph-signal"
      d="M133 0h20v18h-20zM133 46h20v18h-20zM48 156h64"
    />
    <path className="roof-lines" d="M-26-58h53M-43-42h86M-61-26h85" />
  </g>
);
// The same spread sits between the Brain and its tools on narrow screens.
// Beside the text the actual Studio capture takes the place of the drawing.
const manuscript = (
  <g className="manuscript" fill="none" stroke="currentColor" strokeWidth={7}>
    <path className="archive-light" d="M-125-94h258v247h-258z" />
    <path className="source-paper" d="M-144-135H70l44 44v225h-258Z" />
    <path className="source-fold" d="M70-135v44h44Z" />
    <path d="M-110-79H19M-110-32H60M-110 3H12M-110 73h130" />
    <g transform="translate(54 58) rotate(38)">
      <path className="archive-light" d="M-17-163h34V0L0 35-17 0Z" />
      <path d="M-17-134h34M-17 0h34" />
      <path className="glyph-signal" d="M0-130V-5" />
    </g>
  </g>
);
// The marked passage returns as a team answer. Its open upper edge fits
// around the moving joint; the tail points towards the next conversation.
const sharedAnswer = (
  <g
    className="shared-answer"
    stroke="currentColor"
    strokeWidth={7}
    fill="none"
  >
    <path
      className="archive-light"
      d="M64 17h62q54 0 54 54v91q0 46-45 46v52l-67-52H-95q-47 0-47-46v-20"
    />
    <path
      className="source-paper"
      d="M-64 0h-46q-54 0-54 54v80q0 52 52 52H55l55 42v-42q54 0 54-52V54q0-54-54-54H64"
    />
    <path className="source-mark" d="M-116 99H103" />
    <path className="source-ink" d="M-106 99H92" />
    <path d="M-106 62H15M-106 136H61" />
    <path className="glyph-signal" d="M-116 116Q-17 106 108 115" />
  </g>
);
const pocket = (
  <g fill="none" stroke="currentColor" strokeWidth={5}>
    <path
      className="archive-light"
      d="M-96 51V-67q0-16 16-16h45l20 22h93q18 0 18 18v94Z"
    />
    <g transform="rotate(10)">
      <path className="source-paper" d="M-48 8V-92q0-14 14-14h64l27 27V8Z" />
      <path className="source-fold" d="M30-106v27h27Z" />
      <path d="M-28-78H7M-28-61H36" />
    </g>
    <path
      className="source-paper"
      d="M-96 56-110-41H110L96 56q-2 18-21 18H-75q-19 0-21-18Z"
    />
    <path className="glyph-signal" d="M-72 92H29M41 92H68" />
  </g>
);
// The highlighted line is the passage supplied to the Brain. Keep the
// small file and its enlarged page on the same moving node.
const page = (index: number): JSX.Element => (
  <g>
    {nodeIcon("file", 36)}
    <g className="source-page">
      <path
        className="source-paper"
        transform={`rotate(${index === 0 ? -9 : 9})`}
        d="M-66-72H62V85H-66Z"
      />
      <path
        className="source-paper"
        d="M24-78H-47Q-66-78-66-59V59Q-66 78-47 78H47Q66 78 66 59V-36Z"
      />
      <path className="source-fold" d="M24-78v26q0 16 16 16h26Z" />
      <path
        className="source-mark"
        d={index === 0 ? "M-49-4H48" : "M-49 20H28"}
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        d={
          index === 0
            ? "M-43-28H4M-43 20H23M-43 44H38"
            : "M-43-28H4M-43-4H43M-43 44H38"
        }
      />
      <path
        className="source-ink"
        strokeWidth={6}
        d={index === 0 ? "M-43-4H43" : "M-43 20H23"}
      />
      <path
        className="glyph-signal"
        fill="none"
        strokeWidth={4}
        d={index === 0 ? "M-55 10Q-10 4 51 9" : "M-55 34Q-8 28 34 33"}
      />
      <text y="135" textAnchor="middle" data-excerpt-label={index} />
    </g>
  </g>
);

// The same request lands in a queue or reaches a person. Keep the
// supplier's archive and its papers in place in both cases.
const supplier = (
  <g className="supplier">
    {nodeIcon("brain", 38)}
    <g className="inbox" fill="none" stroke="currentColor" strokeWidth={3}>
      <path d="M-20 4h12l3 5H5l3-5h12v13h-40Z" />
      <path className="glyph-signal" d="M-13-17h26v15h-26zM-13-17 0-8l13-9" />
    </g>
    <g className="staff">
      <g transform="translate(-6 2)">{nodeIcon("person", 32)}</g>
      <g transform="translate(12 -10)">{nodeIcon("answer", 20)}</g>
    </g>
  </g>
);

// Face the two openings inwards. The arrow at the midpoint of the curve
// conveys direction even without the pulse (reduced motion).
const boundary = (
  <g className="sharing-boundary">
    {[-separation, separation].map((x) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <circle
          className="archive-ring"
          r={108}
          transform={`rotate(${x < 0 ? 10 : 230})`}
          pathLength={360}
        />
        <g transform={`scale(${x < 0 ? 1 : -1} 1)`}>
          <g transform="translate(-63 -44) rotate(-28)">
            {nodeIcon("file", 36)}
          </g>
          <g transform="translate(-41 63) rotate(18)">{nodeIcon("file", 36)}</g>
          <g transform="translate(26 70) rotate(-14)">{nodeIcon("file", 31)}</g>
        </g>
        <g className="kept-file" transform="translate(0 -72)">
          {nodeIcon("file", 41)}
        </g>
      </g>
    ))}
    <g transform="translate(0 -50)">
      <g className="shared-link">
        <circle r={34} />
        <path d="M-17 0H16M2-14 16 0 2 14" fill="none" strokeWidth={6} />
      </g>
    </g>
  </g>
);
const you = "you";
const yourTeam = "your team";
const theNetwork = "the network";

const drawing = organism({
  id: "brain-org",
  artwork: {
    L: (
      <>
        <g className="file-pocket">
          {pocket}
          <circle
            r={12}
            className="archive-light"
            stroke="currentColor"
            strokeWidth={3}
          />
        </g>
        {joint}
      </>
    ),
    binding,
    manuscript,
    sharedAnswer,
    ...Object.fromEntries(D.map((id) => [id, nodeIcon("file", 36)])),
    D2: page(0),
    D5: page(1),
    D6: nodeIcon("calendar", 36),
    boundary,
    ...Object.fromEntries(T.map((id) => [id, nodeIcon("person", 36)])),
    ...Object.fromEntries(P.map((id) => [id, nodeIcon("brain", 38)])),
    P0: supplier,
    ...Object.fromEntries(
      E.filter((_, i) => isLantern(i)).map((id) => [id, nodeIcon("brain", 42)]),
    ),
    Y0: nodeIcon("person", 44),
    Y1: nodeIcon("person", 44),
    Y2: nodeIcon("person", 44),
    N0: nodeIcon("brain", 36),
    N2: nodeIcon("brain", 36),
    N4: nodeIcon("brain", 36),
    K0: nodeIcon("site", 52),
    K1: nodeIcon("answer", 52),
    K2: nodeIcon("link", 52),
    K3: nodeIcon("terminal", 52),
  },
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
    { L: lantern(C, 352, 13), binding: [C, C, 0, 1], ...placed(house, "D") },
    {
      L: lantern(462, C, 14),
      ...gathered(D, "D", [462, C]),
      D2: [150, 138, 5, 1],
      D5: [150, 410, 5, 1],
    },
    // The two source pages become one note, reachable in four places.
    {
      L: lantern(C, 50, 13),
      manuscript: [C, 283, 0, 1],
      ...placed(chans, "K", 7),
      ...gathered(D, "D", [C, C]),
    },
    // A sheet in Studio becomes an answer in the team's Brain.
    {
      L: lantern(C, 230, 12),
      sharedAnswer: [C, 278, 0, 1],
      ...placed(team, "T"),
      ...gathered(chans, "K", [C, 230]),
    },
    // One peer comes forward. Both keep their own memory.
    {
      L: lantern(C - separation, C, 12),
      ...gathered(peers, "P", [C + separation, C]),
      P0: [C + separation, C, 5, 1],
      boundary: [C, C, 0, 1],
      ...gathered(team, "T", [C - separation, C]),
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
    exchange,
    ...economyLinks,
    ...keep,
    ...home,
  ],
  visible: [
    names(opening),
    names(home),
    names(gather),
    names(channels),
    names(teamSpokes),
    [exchange[0]],
    names(economyLinks),
    names(keep),
  ],
  flowing: [
    [],
    [],
    names(gather),
    names(channels),
    names(teamSpokes),
    [exchange[0]],
    names(economyLinks).filter((_, i) => i % 5 === 0),
    [],
  ],
  labels: [
    [
      [110, 426, you],
      [300, 426, yourTeam],
      [482, 426, theNetwork],
    ],
    [[C, 504, "a home you own"]],
    [[462, C + 104, "one answer"]],
    [
      [84, 582, "Studio"],
      [228, 582, "Chat"],
      [372, 582, "MCP"],
      [516, 582, "CLI"],
    ],
    [[C, 554, yourTeam]],
    [
      [C - separation, 450, "your team"],
      [C + separation, 450, "another team"],
    ],
    [[C, 572, "one brain among many"]],
    [[C, 580, "your files, on your server"]],
  ],
});

export const brainOrganism: Organism = {
  ...drawing,
  css: () => brainStyles + drawing.css(),
};
