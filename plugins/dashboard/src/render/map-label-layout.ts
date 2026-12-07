interface LabelSource {
  id: string;
  label: string;
  count: number;
  x: number;
  y: number;
}
/** An area labels keep clear of, such as a corner coordinate. */
export interface MapLabelObstacle {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface MapLabelPlacement {
  x: number;
  y: number;
  text: string;
  fullText: string;
  width: number;
  height: number;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const ADVANCE = 6.8; // Conservative 10px mono glyph plus tracking, including phone labels.
const HEIGHT = 16;
const GAP = 12;
const EDGE = 12;
// A label stays within this many steps of its topic, or is left to the index.
const NEAR_STEPS = 6;

function units(text: string): number {
  return Array.from(segmenter.segment(text.toUpperCase())).reduce(
    (total, part) =>
      total + ((part.segment.codePointAt(0) ?? 0) > 0xff ? 2 : 1),
    0,
  );
}

function compactLabel(label: string, budget: number): string {
  const parts = Array.from(segmenter.segment(label), (part) => part.segment);
  const total = parts.reduce((sum, part) => sum + units(part), 0);
  if (total <= budget) return label;
  let text = "",
    used = 0;
  for (const part of parts) {
    if (used + units(part) > Math.max(0, budget - 2)) break;
    text += part;
    used += units(part);
  }
  return text.trimEnd() + "…";
}

/**
 * Only label placement changes: map nodes, contours, counts, and identifiers
 * remain host-owned. A label stays near its topic and clear of `reserved`
 * areas; one that cannot, or that would read the same as another once
 * shortened, is left out: the index beside the map names every topic.
 */
export function layoutMapLabels(
  items: readonly LabelSource[],
  width: number,
  height: number,
  reserved: readonly MapLabelObstacle[] = [],
): ReadonlyMap<string, MapLabelPlacement> {
  const placed = new Map<string, MapLabelPlacement>();
  for (const item of items) {
    const reserve = (String(item.count).length + 1) * ADVANCE + 6;
    const maximum = Math.min(180, width - EDGE * 2);
    const text = compactLabel(
      item.label,
      Math.floor((maximum - reserve) / ADVANCE),
    );
    const textUnits = Array.from(segmenter.segment(text)).reduce(
      (sum, part) => sum + units(part.segment),
      0,
    );
    const boxWidth = Math.min(maximum, textUnits * ADVANCE + reserve);
    const x = Math.max(
      EDGE + boxWidth / 2,
      Math.min(width - EDGE - boxWidth / 2, item.x),
    );
    if (
      text !== item.label &&
      [...placed.values()].some((other) => other.text === text)
    )
      continue;
    const candidates = [
      item.y,
      ...Array.from(
        { length: NEAR_STEPS * 2 },
        (_, index) =>
          item.y + (index % 2 === 0 ? -1 : 1) * Math.ceil((index + 1) / 2) * 18,
      ),
    ];
    for (const candidate of candidates) {
      const y = Math.max(16, Math.min(height - EDGE, candidate));
      if (
        [...placed.values()].some(
          (other) =>
            Math.abs(x - other.x) < (boxWidth + other.width) / 2 + GAP &&
            Math.abs(y - other.y) < HEIGHT + 2,
        ) ||
        reserved.some(
          (area) =>
            x + boxWidth / 2 > area.x &&
            x - boxWidth / 2 < area.x + area.width &&
            y + HEIGHT / 2 > area.y &&
            y - HEIGHT / 2 < area.y + area.height,
        )
      )
        continue;
      placed.set(item.id, {
        x,
        y,
        text,
        fullText: item.label,
        width: boxWidth,
        height: HEIGHT,
      });
      break;
    }
  }
  return placed;
}
