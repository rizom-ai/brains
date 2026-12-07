import { describe, expect, test } from "bun:test";
import {
  MAP_LABEL_FLOOR_PX,
  MAP_LABEL_LAYOUT_PX,
  MAP_LABEL_TIERS,
  mapLabelStyles,
  mapLabelUnits,
  mapLabelView,
  mapLabelWidth,
} from "../src/map-labels";

/* A site map's SVG scales with its column, and its text with it. The shared
   map-label contract keeps a label at the site's small-text size whatever
   the column's width: the size is set in CSS from the drawn scale, and each
   map lays its labels out once per width tier so they fit at that size. */

describe("map labels", () => {
  test("tiers cover every width, narrowest first", () => {
    expect(MAP_LABEL_TIERS[0]?.minWidth).toBe(0);
    MAP_LABEL_TIERS.forEach((tier, index) => {
      expect(tier.index).toBe(index);
      expect(tier.designWidth).toBeGreaterThanOrEqual(tier.minWidth);
      const next = MAP_LABEL_TIERS[index + 1];
      if (next) expect(next.minWidth).toBeGreaterThan(tier.minWidth);
    });
  });

  test("a tier's label size is the layout size at its narrowest width", () => {
    for (const tier of MAP_LABEL_TIERS) {
      const units = mapLabelUnits(680, tier);
      // Drawn at the tier's narrowest width, the label is the layout size.
      expect(units * (tier.designWidth / 680)).toBeCloseTo(
        MAP_LABEL_LAYOUT_PX,
        6,
      );
    }
    expect(MAP_LABEL_LAYOUT_PX).toBeGreaterThanOrEqual(MAP_LABEL_FLOOR_PX);
  });

  test("label width counts monospace advances and tracking", () => {
    expect(mapLabelWidth("abcd", 10)).toBeCloseTo(24, 6);
    expect(mapLabelWidth("abcd", 10, 0.2)).toBeCloseTo(32, 6);
  });

  test("a map declares its drawing width for the label size", () => {
    expect(mapLabelView(1100)).toEqual({ "--map-view-width": "1100px" });
  });

  test("labels take the site's small text, floored at 11px, at the drawn scale", () => {
    const css = mapLabelStyles(".site-map");
    expect(css).toContain("container: map-labels / inline-size");
    expect(css).toContain(
      "--map-label-size: clamp(11px, var(--text-label-xs, 11px), 12px)",
    );
    // view width over the drawn width, as a number: the inverse of the scale
    expect(css).toContain(
      "font-size: calc(var(--map-label-size) * 1.001 * tan(atan2(var(--map-view-width), 100cqi)))",
    );
  });

  test("each width shows its own tier, and the widest without container queries", () => {
    const css = mapLabelStyles(".site-map");
    expect(css).toContain(
      '.site-map [data-map-label-tier] { display: none; }\n.site-map [data-map-label-tier="4"] { display: inline; }',
    );
    expect(css).toContain("@container map-labels (width < 350px)");
    expect(css).toContain("@container map-labels (350px <= width < 480px)");
    expect(css).toContain("@container map-labels (640px <= width < 800px)");
    expect(css).toContain(
      '.site-map [data-map-label-tier="0"] { display: inline; }',
    );
  });
});
