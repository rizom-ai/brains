import { mapLabelWidth } from "@rizom/brain-ui/internal";

/**
 * Where the agent map's labels go on a site, for one width tier. Each label
 * is set at `units`, its size in the drawing's units at the tier's narrowest
 * width. Labels are placed in order of importance: the brain, the
 * constellations, the agents, the sightings, then the ring distances. A
 * label that runs off the drawing moves back inside it; one that would then
 * cover a label placed before it is left out of the tier, not shrunk. The
 * names stay on the map's tooltips and the agents page.
 */

export interface LabelPoint {
  x: number;
  y: number;
}

export type LabelAnchor = "start" | "middle" | "end";

export interface LabelBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface LabelPlacement {
  x: number;
  y: number;
  anchor: LabelAnchor;
  /** A line from the mark to a label moved away from it. */
  leader: { from: LabelPoint; to: LabelPoint } | null;
}

/** Tracking, in ems, of each kind of label, as the site styles set it. */
export const LABEL_TRACKING = {
  center: 0.26,
  cluster: 0.18,
  node: 0.07,
  strata: 0.08,
} as const;

export interface ProximityLabelInput {
  center: { key: string; text: string; point: LabelPoint };
  clusters: Array<{
    key: string;
    text: string;
    center: LabelPoint;
    radius: number;
    above: boolean;
  }>;
  nodes: Array<{ key: string; text: string; point: LabelPoint }>;
  sightings: Array<{ key: string; text: string; point: LabelPoint }>;
  strata: Array<{ key: string; text: string; point: LabelPoint }>;
  bounds: LabelBounds;
  /** Agent labels a dense map shows only on hover claim no space. */
  dense: boolean;
}

/** Spread labels down one side so each keeps `gap` from the next. */
export function spreadLabels(
  entries: Array<{ id: string; preferredY: number }>,
  {
    gap,
    minimumY,
    maximumY,
  }: { gap: number; minimumY: number; maximumY: number },
): Map<string, number> {
  const sorted = entries.slice().sort((left, right) => {
    const difference = left.preferredY - right.preferredY;
    return difference !== 0 ? difference : left.id.localeCompare(right.id);
  });
  const positions: number[] = [];

  for (const entry of sorted) {
    positions.push(
      Math.max(
        entry.preferredY,
        (positions[positions.length - 1] ?? -Infinity) + gap,
      ),
    );
  }
  const overflow = Math.max(
    0,
    (positions[positions.length - 1] ?? 0) - maximumY,
  );
  for (let index = 0; index < positions.length; index += 1) {
    positions[index] = (positions[index] ?? 0) - overflow;
  }
  for (let index = positions.length - 2; index >= 0; index -= 1) {
    positions[index] = Math.min(
      positions[index] ?? 0,
      (positions[index + 1] ?? maximumY) - gap,
    );
  }
  const underflow = Math.max(0, minimumY - (positions[0] ?? minimumY));

  return new Map(
    sorted.map((entry, index) => [
      entry.id,
      (positions[index] ?? 0) + underflow,
    ]),
  );
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Candidate {
  key: string;
  text: string;
  x: number;
  y: number;
  anchor: LabelAnchor;
  tracking: number;
  claims: boolean;
  mark: LabelPoint | null;
}

/** A label set at one height: its box, and where it starts and ends. */
interface Spot {
  y: number;
  box: Box;
  fits: boolean;
  shift: number;
  start: number;
  end: number;
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/** The labels' placements for one tier, by key; a missing key is left out. */
export function layoutProximityLabels(
  input: ProximityLabelInput,
  units: number,
): Map<string, LabelPlacement> {
  const { bounds } = input;
  // A label's middle sits this far above its baseline.
  const middle = units * 0.35;
  const pad = units * 0.15;
  const inset = 4;

  const centerLabel: Candidate = {
    key: input.center.key,
    text: input.center.text,
    x: input.center.point.x,
    y: input.center.point.y + 21 + units,
    anchor: "middle",
    tracking: LABEL_TRACKING.center,
    claims: true,
    mark: null,
  };
  const clusterLabels: Candidate[] = input.clusters.map((cluster) => ({
    key: cluster.key,
    text: cluster.text,
    x: cluster.center.x,
    y: Math.max(
      bounds.top + units + inset,
      Math.min(
        bounds.bottom - units * 0.25 - inset,
        cluster.above
          ? cluster.center.y - cluster.radius - 10
          : cluster.center.y + cluster.radius + 11 + units,
      ),
    ),
    anchor: "middle",
    tracking: LABEL_TRACKING.cluster,
    claims: true,
    mark: null,
  }));
  const spread = {
    gap: units * 1.4,
    minimumY: bounds.top + units + inset,
    maximumY: bounds.bottom - units * 0.25 - inset,
  };
  const sides = (["start", "end"] as const).map((anchor) => {
    const side = input.nodes.filter(({ point }) =>
      anchor === "start"
        ? point.x >= input.center.point.x
        : point.x < input.center.point.x,
    );
    return spreadLabels(
      side.map(({ key, point }) => ({ id: key, preferredY: point.y + middle })),
      spread,
    );
  });
  const nodeLabels: Candidate[] = input.nodes.map(({ key, text, point }) => {
    const onRight = point.x >= input.center.point.x;
    return {
      key,
      text,
      x: point.x + (onRight ? 12 : -12),
      y: sides[onRight ? 0 : 1]?.get(key) ?? point.y + middle,
      anchor: onRight ? "start" : "end",
      tracking: LABEL_TRACKING.node,
      claims: !input.dense,
      mark: point,
    };
  });
  const sightingLabels: Candidate[] = input.sightings.map(
    ({ key, text, point }) => {
      const onRight = point.x >= input.center.point.x;
      return {
        key,
        text,
        x: point.x + (onRight ? 11 : -11),
        y: point.y + middle,
        anchor: onRight ? "start" : "end",
        tracking: LABEL_TRACKING.node,
        claims: true,
        mark: point,
      };
    },
  );
  const strataLabels: Candidate[] = input.strata.map(
    ({ key, text, point }) => ({
      key,
      text,
      x: point.x,
      y: point.y,
      anchor: "start",
      tracking: LABEL_TRACKING.strata,
      claims: true,
      mark: null,
    }),
  );

  // Where a label would go at height `y`, moved back inside the drawing.
  function measure(candidate: Candidate, y: number): Spot {
    const width = mapLabelWidth(candidate.text, units, candidate.tracking);
    const left =
      candidate.anchor === "start"
        ? candidate.x
        : candidate.anchor === "end"
          ? candidate.x - width
          : candidate.x - width / 2;
    const shift =
      left < bounds.left + inset
        ? bounds.left + inset - left
        : left + width > bounds.right - inset
          ? bounds.right - inset - (left + width)
          : 0;
    const box: Box = {
      left: left + shift - pad,
      right: left + shift + width + pad,
      top: y - units * 0.8 - pad,
      bottom: y + units * 0.25 + pad,
    };
    const fits =
      box.left + pad >= bounds.left + inset - 0.01 &&
      box.right - pad <= bounds.right - inset + 0.01 &&
      box.top + pad >= bounds.top - 0.01 &&
      box.bottom - pad <= bounds.bottom + 0.01;
    return {
      y,
      box,
      fits,
      shift,
      start: left + shift,
      end: left + shift + width,
    };
  }

  // A name crowded where it wants to sit tries a line above, then below.
  const step = units * 1.4;
  const placed: Box[] = [];
  const placements = new Map<string, LabelPlacement>();
  for (const candidate of [
    centerLabel,
    ...clusterLabels,
    ...nodeLabels,
    ...sightingLabels,
    ...strataLabels,
  ]) {
    const offsets = candidate.mark ? [0, -step, step] : [0];
    const spot = offsets
      .map((offset) => measure(candidate, candidate.y + offset))
      .find(
        ({ box, fits }) =>
          fits &&
          !(candidate.claims && placed.some((other) => overlaps(box, other))),
      );
    if (!spot) continue;
    if (candidate.claims) placed.push(spot.box);
    const { mark } = candidate;
    const x = candidate.x + spot.shift;
    const moved =
      mark !== null &&
      (Math.abs(spot.y - middle - mark.y) > 7 || spot.shift !== 0);
    placements.set(candidate.key, {
      x,
      y: spot.y,
      anchor: candidate.anchor,
      leader:
        mark && moved
          ? {
              from: {
                x: mark.x + (candidate.anchor === "start" ? 6 : -6),
                y: mark.y,
              },
              to: {
                x: candidate.anchor === "start" ? spot.start - 3 : spot.end + 3,
                y: spot.y - middle,
              },
            }
          : null,
    });
  }
  return placements;
}
