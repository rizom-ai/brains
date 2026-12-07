/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  MAP_LABEL_FLOOR_PX,
  MAP_LABEL_TIERS,
  mapLabelStyles,
  mapLabelUnits,
  mapLabelWidth,
} from "@rizom/brain-ui/internal";
import { ProximityMap } from "../src/widgets/proximity-map";
import {
  LABEL_TRACKING,
  layoutProximityLabels,
  type ProximityLabelInput,
} from "../src/widgets/proximity-map-labels";
import { proximityMapSiteStyles } from "../src/proximity-map";
import type { ProximityMapData } from "../src/lib/proximity-map-schema";

/* On a site the agent map's SVG scales with its column. Its labels render at
   the site's small text at every width: CSS sizes them from the drawn scale,
   and the map lays them out once per width tier, for that size, leaving out
   a label that does not fit rather than shrinking it. */

const SITE_VIEW_WIDTH = 680;
const NARROWEST = MAP_LABEL_TIERS[0];
const WIDEST = MAP_LABEL_TIERS[MAP_LABEL_TIERS.length - 1];
if (!NARROWEST || !WIDEST) throw new Error("Missing map label tiers");
const BOUNDS = { left: 180, right: 860, top: 0, bottom: 520 };

const names = [
  "Atlas Collective",
  "Moss",
  "Open Ledger Foundation",
  "Commons Lab",
  "Ada Okafor",
  "Mycelium Works",
  "Field Notes Co-op",
  "Juniper",
  "Northwind Studio",
  "Tessellate",
  "Harbor",
  "Quill Lab",
];

const crowded: ProximityLabelInput = {
  center: {
    key: "center",
    text: "Brain identity",
    point: { x: 520, y: 260 },
  },
  clusters: [
    {
      key: "cluster:0",
      text: "governance · 3",
      center: { x: 600, y: 120 },
      radius: 40,
      above: true,
    },
    {
      key: "cluster:1",
      text: "publishing · 2",
      center: { x: 470, y: 420 },
      radius: 50,
      above: false,
    },
  ],
  nodes: names.map((text, index) => {
    const angle = (index * 47 * Math.PI) / 180;
    const radius = 40 + ((index * 61) % 180);
    return {
      key: `node:${index}`,
      text: text.toLowerCase(),
      point: {
        x: 520 + Math.cos(angle) * radius,
        y: 260 + Math.sin(angle) * radius,
      },
    };
  }),
  sightings: [
    { key: "sighting:0", text: "vale", point: { x: 380, y: 90 } },
    { key: "sighting:1", text: "kestrel works", point: { x: 760, y: 440 } },
  ],
  strata: [0.2, 0.4, 0.6].map((distance, index) => ({
    key: `strata:${distance}`,
    text: distance.toFixed(1),
    point: { x: 524, y: 260 - 60 * (index + 1) - 5 },
  })),
  bounds: BOUNDS,
  dense: false,
};

const tracking = (key: string): number =>
  key === "center"
    ? LABEL_TRACKING.center
    : key.startsWith("cluster:")
      ? LABEL_TRACKING.cluster
      : key.startsWith("strata:")
        ? LABEL_TRACKING.strata
        : LABEL_TRACKING.node;

const textOf = (key: string): string =>
  [
    crowded.center,
    ...crowded.clusters,
    ...crowded.nodes,
    ...crowded.sightings,
    ...crowded.strata,
  ].find((label) => label.key === key)?.text ?? "";

describe("site agent map labels", () => {
  for (const tier of MAP_LABEL_TIERS) {
    const units = mapLabelUnits(SITE_VIEW_WIDTH, tier);

    test(`tier ${tier.index}: labels stay inside the drawing and clear of each other`, () => {
      const placements = layoutProximityLabels(crowded, units);
      expect(placements.size).toBeGreaterThan(0);
      const boxes = [...placements].map(([key, placement]) => {
        const width = mapLabelWidth(textOf(key), units, tracking(key));
        const left =
          placement.anchor === "start"
            ? placement.x
            : placement.anchor === "end"
              ? placement.x - width
              : placement.x - width / 2;
        return {
          key,
          left,
          right: left + width,
          top: placement.y - units * 0.8,
          bottom: placement.y + units * 0.25,
        };
      });
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(BOUNDS.left);
        expect(box.right).toBeLessThanOrEqual(BOUNDS.right);
        expect(box.top).toBeGreaterThanOrEqual(BOUNDS.top);
        expect(box.bottom).toBeLessThanOrEqual(BOUNDS.bottom);
      }
      boxes.forEach((box, index) => {
        for (const other of boxes.slice(index + 1)) {
          const apart =
            box.right <= other.left ||
            other.right <= box.left ||
            box.bottom <= other.top ||
            other.bottom <= box.top;
          expect(apart, `${box.key} covers ${other.key}`).toBe(true);
        }
      });
    });
  }

  test("the brain and its constellations are named at every width", () => {
    for (const tier of MAP_LABEL_TIERS) {
      const placements = layoutProximityLabels(
        crowded,
        mapLabelUnits(SITE_VIEW_WIDTH, tier),
      );
      expect(placements.has("center")).toBe(true);
      expect(placements.has("cluster:0")).toBe(true);
    }
  });

  test("wider columns name more agents, the widest all of them", () => {
    const counts = MAP_LABEL_TIERS.map(
      (tier) =>
        layoutProximityLabels(crowded, mapLabelUnits(SITE_VIEW_WIDTH, tier))
          .size,
    );
    counts.slice(1).forEach((count, index) => {
      expect(count).toBeGreaterThanOrEqual(counts[index] ?? 0);
    });
    const widest = layoutProximityLabels(
      crowded,
      mapLabelUnits(SITE_VIEW_WIDTH, WIDEST),
    );
    for (const node of crowded.nodes) expect(widest.has(node.key)).toBe(true);
  });

  test("a dense map's agent names, shown on hover, claim no space", () => {
    const units = mapLabelUnits(SITE_VIEW_WIDTH, NARROWEST);
    const placements = layoutProximityLabels(
      { ...crowded, dense: true },
      units,
    );
    for (const node of crowded.nodes)
      expect(placements.has(node.key)).toBe(true);
  });
});

const data: ProximityMapData = {
  headingLevel: null,
  kicker: null,
  headingLead: null,
  headingAccent: null,
  lede: null,
  ctaLabel: null,
  ctaHref: null,
  center: { kind: "identity" },
  nodes: [
    {
      id: "alpha",
      slug: "alpha",
      name: "Alpha",
      kind: "person",
      status: "approved",
      tags: [],
      distance: 0.3,
      bearing: 40,
    },
    {
      id: "beta",
      slug: "beta",
      name: "Beta",
      kind: "team",
      status: "approved",
      tags: [],
      distance: 0.6,
      bearing: 200,
    },
  ],
  clusters: [],
  sightings: [],
  distanceRange: { min: 0.3, max: 0.6 },
  pendingCount: 0,
};

describe("site agent map markup", () => {
  const html = render(<ProximityMap data={data} surface="site" />);

  test("the drawing declares its width so labels can undo its scale", () => {
    expect(html).toContain('style="--map-view-width:680px"');
  });

  test("every label is laid out once per width tier, and sized in CSS", () => {
    for (const tier of MAP_LABEL_TIERS)
      expect(html).toContain(`<g data-map-label-tier="${tier.index}">`);
    const labels = [...html.matchAll(/<text\b[^>]*>/g)].map(([tag]) => tag);
    expect(labels.length).toBeGreaterThan(0);
    for (const tag of labels) expect(tag).toContain('data-map-label="true"');
  });

  test("the site section sizes its labels at the drawn scale", () => {
    expect(proximityMapSiteStyles).toContain(
      mapLabelStyles(".agent-proximity-site .proximity-pan"),
    );
    expect(MAP_LABEL_FLOOR_PX).toBe(11);
  });

  test("the dashboard keeps one layout, sized by its own script", () => {
    const dashboard = render(<ProximityMap data={data} />);
    expect(dashboard).not.toContain("data-map-label");
    expect(dashboard).not.toContain("--map-view-width");
  });
});
