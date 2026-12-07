/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import {
  MAP_LABEL_TIERS,
  mapLabelStyles,
  mapLabelUnits,
} from "@rizom/brain-ui/internal";
import { KNOWLEDGE_MAP_CATEGORIES } from "@brains/contracts";
import { KnowledgeMap, KnowledgeMapKey } from "../src/knowledge-map";
import {
  KnowledgeMapTemplate,
  type KnowledgeMapTemplateData,
} from "../src/knowledge-map-template";
import type { KnowledgeMapData } from "../src/knowledge-map-data";

/* On a site the knowledge map's SVG scales with its column. Its territory
   names render at the site's small text at every width: CSS sizes them from
   the drawn scale, and the map lays them out once per width tier, for that
   size. A name sits on its own territory, never beside a neighbor, and one
   that does not fit is left out of the tier rather than shrunk. The key
   sits under the map as text that wraps. */

const VIEW_WIDTH = 1100;
const VIEW_HEIGHT = 560;

const zoneNames = [
  "Human–AI collaboration",
  "Institutional memory",
  "Ecosystem architecture",
  "Trust networks",
  "Decentralization",
  "Data politics",
  "Reputation systems",
];
const spots = [
  [0.18, 0.22],
  [0.42, 0.18],
  [0.62, 0.36],
  [0.78, 0.2],
  [0.28, 0.62],
  [0.55, 0.76],
  [0.84, 0.66],
] as const;

const data: KnowledgeMapData = {
  zones: zoneNames.map((name, index) => ({
    id: `zone-${index}`,
    name,
    x: spots[index]?.[0] ?? 0,
    y: spots[index]?.[1] ?? 0,
    memberIds: [`point-${index}-a`, `point-${index}-b`],
  })),
  points: zoneNames.flatMap((_, index) =>
    ["a", "b"].map((suffix, offset) => ({
      id: `point-${index}-${suffix}`,
      entityType: "post",
      title: `Point ${index}${suffix}`,
      kind: offset === 0 ? ("published" as const) : ("skill" as const),
      x: (spots[index]?.[0] ?? 0) + offset * 0.03,
      y: (spots[index]?.[1] ?? 0) + offset * 0.04,
      zoneId: `zone-${index}`,
    })),
  ),
  counts: { entities: 14, topics: 7 },
};

interface TierLabel {
  tier: number;
  text: string;
  x: number;
  y: number;
  anchor: string;
}

function tierLabels(html: string): TierLabel[] {
  return [
    ...html.matchAll(
      /<g data-map-label-tier="(\d+)">(?:<path[^>]*><\/path>)?<text ([^>]*)>([^<]*)<\/text><\/g>/g,
    ),
  ].map((match) => {
    const attributes = new Map(
      [...(match[2] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)].map((pair) => [
        pair[1] ?? "",
        pair[2] ?? "",
      ]),
    );
    return {
      tier: Number(match[1]),
      text: match[3] ?? "",
      x: Number(attributes.get("x")),
      y: Number(attributes.get("y")),
      anchor: attributes.get("text-anchor") ?? "start",
    };
  });
}

describe("site knowledge map labels", () => {
  const html = render(<KnowledgeMap data={data} surface="site" />);
  const labels = tierLabels(html);

  test("the drawing declares its width so names can undo its scale", () => {
    expect(html).toContain('style="--map-view-width:1100px"');
  });

  test("names are laid out for every tier, and sized in CSS", () => {
    for (const tier of MAP_LABEL_TIERS)
      expect(labels.some((label) => label.tier === tier.index)).toBe(true);
    for (const tag of html.match(/<text [^>]*kmap-label--zone[^>]*>/g) ?? [])
      expect(tag).toContain('data-map-label="true"');
  });

  for (const tier of MAP_LABEL_TIERS) {
    const units = mapLabelUnits(VIEW_WIDTH, tier);
    test(`tier ${tier.index}: names stay in the frame and clear of each other`, () => {
      const boxes = labels
        .filter((label) => label.tier === tier.index)
        .map((label) => {
          // the layout's own conservative advance for a tracked capital
          const width = (label.text.length * units * 7.5) / 9;
          const left =
            label.anchor === "middle" ? label.x - width / 2 : label.x;
          return {
            text: label.text,
            left,
            right: left + width,
            top: label.y - units,
            bottom: label.y + units,
          };
        });
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(VIEW_WIDTH);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.bottom).toBeLessThanOrEqual(VIEW_HEIGHT);
      }
      boxes.forEach((box, index) => {
        for (const other of boxes.slice(index + 1)) {
          const apart =
            box.right <= other.left ||
            other.right <= box.left ||
            box.bottom <= other.top ||
            other.bottom <= box.top;
          expect(apart, `${box.text} covers ${other.text}`).toBe(true);
        }
      });
    });
  }

  test("a name is centered on its own territory", () => {
    for (const label of labels) expect(label.anchor).toBe("middle");
  });

  test("wider columns name more territories, the widest all of them", () => {
    const counts = MAP_LABEL_TIERS.map(
      (tier) => labels.filter((label) => label.tier === tier.index).length,
    );
    counts.slice(1).forEach((count, index) => {
      expect(count).toBeGreaterThanOrEqual(counts[index] ?? 0);
    });
    expect(counts[counts.length - 1]).toBe(zoneNames.length);
  });

  test("the key leaves the drawing for text beside it", () => {
    expect(html).not.toContain('class="kmap-legend"');
    const key = render(<KnowledgeMapKey />);
    for (const category of KNOWLEDGE_MAP_CATEGORIES) {
      expect(key).toContain(`data-kmap-legend="${category.id}"`);
      expect(key).toContain(`</svg>${category.label}</li>`);
    }
  });

  test("the dashboard keeps one layout and its key in the drawing", () => {
    const dashboard = render(<KnowledgeMap data={data} />);
    expect(dashboard).not.toContain("data-map-label");
    expect(dashboard).toContain('class="kmap-legend"');
  });
});

describe("KnowledgeMapTemplate label size", () => {
  const template: KnowledgeMapTemplateData = {
    ...data,
    cap: null,
    headingLead: null,
    headingAccent: null,
    intro: null,
    primaryCta: null,
    secondaryCta: null,
    proofLinks: null,
  };
  const html = render(<KnowledgeMapTemplate {...template} />);

  test("sizes the map's names at the drawn scale, and its key at the same size", () => {
    expect(html).toContain(mapLabelStyles(".knowledge-map-site__map"));
    expect(html).toContain('<div class="knowledge-map-site__map"><svg');
    expect(html).toContain('<ul class="kmap-key"');
    expect(html).toContain("font-size: var(--map-label-size)");
  });
});
