import {
  proximityMaxDistance,
  proximityReach,
  type ProximityMapData,
} from "@brains/agent-discovery/proximity-map";

/**
 * The Ask room's mycelium. Each visible Brain keeps its bearing order and
 * relative distance; neighbouring routes share a root. All coordinates are
 * percentages of the drawing, including on a phone.
 */

/** The sky the brains sit on, in percent of the drawing. */
const DISC = { x: 50, y: 50, radius: 44 };
/** A near brain still clears Rizom's corona. */
const INNER = 11;
/** Within this much of the drawing's edge a name aligns inward, so it stays in the frame. */
const EDGE = 22;
/** Where a tendril forks, as a share of the nearer brain's radius. */
const FORK = 0.45;
const DUST_CAP = 40;

export type BrainKind = ProximityMapData["nodes"][number]["kind"];

export interface PlacedBrain {
  id: string;
  /** Its page under `/agents/`. */
  slug: string;
  name: string;
  topics: string;
  kind: BrainKind;
  /** Percent of the drawing. */
  x: number;
  y: number;
  /** How far out it sits, from the centre (0) to the outer ring (1). */
  reach: number;
  /** Edge labels grow inwards to stay in the drawing. */
  align: "center" | "start" | "end";
}

/** A trunk from Rizom to a fork, and a branch from the fork to each of its brains. */
export interface Tendril {
  trunk: string;
  branches: {
    id: string;
    /** From the fork to the brain. */
    path: string;
    /** From Rizom to the brain, the trunk and the branch as one path. */
    route: string;
  }[];
}

export interface Mote {
  x: number;
  y: number;
  r: number;
}

export interface PlacedNetwork {
  brains: PlacedBrain[];
  kin: { from: string; to: string }[];
  tendrils: Tendril[];
  dust: Mote[];
}

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** A small deterministic generator in [-0.5, 0.5), seeded from the network's ids: the same network draws the same sky. */
function wobble(seedText: string): () => number {
  let seed = Array.from(seedText).reduce(
    (h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0,
    7,
  );
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  };
}

/** A point on the sky at a bearing (counterclockwise from east, north up, as proximityPoint reads it) and a radius. */
const at = (bearing: number, radius: number): { x: number; y: number } => {
  const radians = (bearing * Math.PI) / 180;
  return {
    x: DISC.x + radius * Math.cos(radians),
    y: DISC.y - radius * Math.sin(radians),
  };
};

const point = (p: { x: number; y: number }): string => `${r2(p.x)} ${r2(p.y)}`;

export function placeNetwork(map: ProximityMapData): PlacedNetwork {
  const shown = map.nodes.filter((node) => node.status !== "archived");
  if (shown.length === 0)
    return { brains: [], kin: [], tendrils: [], dust: [] };
  const max = proximityMaxDistance({ ...map, nodes: shown });
  // Bearings relax halfway toward an even spread in bearing order, so the sky
  // is used and no sector piles its lights; order and reach stay the map's.
  const ordered = [...shown].sort((a, b) => a.bearing - b.bearing);
  const step = 360 / ordered.length;
  const first = ordered[0]?.bearing ?? 0;
  const placed = ordered.map((node, i) => {
    const reach = proximityReach(node.distance, max);
    const bearing = (node.bearing + (first + i * step)) / 2;
    const radius = INNER + reach * (DISC.radius - INNER);
    const p = at(bearing, radius);
    return {
      id: node.id,
      slug: node.slug,
      name: node.name,
      topics: node.tags.slice(0, 3).join(" · "),
      kind: node.kind,
      x: r1(p.x),
      y: r1(p.y),
      reach,
      bearing,
      radius,
    };
  });
  const brains = placed.map(
    ({ bearing: _b, radius: _r, ...brain }): PlacedBrain => ({
      ...brain,
      align: brain.x < EDGE ? "start" : brain.x > 100 - EDGE ? "end" : "center",
    }),
  );
  const ids = new Set(brains.map((brain) => brain.id));
  const kin = map.clusters.flatMap((cluster) =>
    cluster.links
      .filter((link) => ids.has(link.sourceId) && ids.has(link.targetId))
      .map((link) => ({ from: link.sourceId, to: link.targetId })),
  );
  // Tendrils: neighbours in bearing order share a trunk that forks where the
  // nearer one's radius is about half spent; a seeded wobble bends the curves
  // like roots, not like compass lines.
  const next = wobble(placed.map((b) => b.id).join("|"));
  const pairs = Array.from({ length: Math.ceil(placed.length / 2) }, (_, i) =>
    placed.slice(i * 2, i * 2 + 2),
  );
  const tendrils = pairs.map((pair): Tendril => {
    const mean = pair.reduce((s, b) => s + b.bearing, 0) / pair.length;
    const forkRadius =
      Math.min(...pair.map((b) => b.radius)) * (FORK + next() * 0.12);
    const fork = at(mean + next() * 14, forkRadius);
    const bend = at(mean + next() * 54, forkRadius * 0.52);
    const trunk = `M50 50 Q${point(bend)} ${point(fork)}`;
    // Leave the fork along the incoming tangent. The two branches peel
    // apart gradually instead of forming a hard elbow at the junction.
    const exit = {
      x: fork.x + (fork.x - bend.x) * 0.65,
      y: fork.y + (fork.y - bend.y) * 0.65,
    };
    return {
      trunk,
      branches: pair.map((b) => {
        const approach = at(b.bearing + next() * 30, b.radius * 0.78);
        const tail = `C${point(exit)} ${point(approach)} ${b.x} ${b.y}`;
        return {
          id: b.id,
          path: `M${point(fork)} ${tail}`,
          route: `${trunk} ${tail}`,
        };
      }),
    };
  });
  // Dust: the directory's brains not yet in reach, beyond the far lights.
  const motes = wobble(`dust|${map.pendingCount}`);
  const dust = Array.from(
    { length: Math.min(map.pendingCount, DUST_CAP) },
    (): Mote => {
      const p = at(motes() * 360, 45 + Math.abs(motes()) * 20);
      return { x: r1(p.x), y: r1(p.y), r: r2(0.2 + Math.abs(motes()) * 0.7) };
    },
  );
  return { brains, kin, tendrils, dust };
}
