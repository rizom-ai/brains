import type { CSSVariableProperties } from "./css-properties";

/**
 * Labels on a site map. A map's SVG scales with its column, and SVG text with
 * it, so a label sized in the drawing's units falls below a readable size on
 * a narrow column. Here a label is sized in CSS from the scale the map is
 * drawn at, so it renders at the site's small-text size (never below 11px)
 * at every width, with no script. A label at that size takes more of a
 * narrow drawing, so each map lays its labels out once per width tier, for
 * the tier's narrowest width, and CSS shows the tier that matches the
 * column. A label that does not fit a tier is left out of it, not shrunk.
 */

/** The smallest size, in CSS pixels, of text that carries meaning. */
export const MAP_LABEL_FLOOR_PX = 11;
/** The largest a label renders, and so the size each tier is laid out for. */
export const MAP_LABEL_LAYOUT_PX = 12;
/** Monospace glyph advance, in ems, before tracking. */
const MONO_ADVANCE_EM = 0.6;

export interface MapLabelTier {
  readonly index: number;
  /** The narrowest column, in CSS pixels, the tier is shown at. */
  readonly minWidth: number;
  /** The column width the tier's layout is computed for. */
  readonly designWidth: number;
}

export const MAP_LABEL_TIERS: readonly MapLabelTier[] = [
  // A 320px phone, less the section's gutters.
  { index: 0, minWidth: 0, designWidth: 288 },
  // A 390px phone's column is 358px.
  { index: 1, minWidth: 350, designWidth: 350 },
  { index: 2, minWidth: 480, designWidth: 480 },
  // A map column at 1440px is 640-680px wide, a tablet's 688px.
  { index: 3, minWidth: 640, designWidth: 640 },
  { index: 4, minWidth: 800, designWidth: 800 },
];

/** A label's size, in the drawing's units, at the tier's narrowest width. */
export function mapLabelUnits(
  viewBoxWidth: number,
  tier: MapLabelTier,
): number {
  return (MAP_LABEL_LAYOUT_PX * viewBoxWidth) / tier.designWidth;
}

/** A monospace label's advance, in the drawing's units. */
export function mapLabelWidth(
  text: string,
  units: number,
  trackingEm = 0,
): number {
  return text.length * units * (MONO_ADVANCE_EM + trackingEm);
}

/** The style a map's SVG carries so its labels can undo its scale. */
export function mapLabelView(viewBoxWidth: number): CSSVariableProperties {
  return { "--map-view-width": `${viewBoxWidth}px` };
}

function tierQuery(tier: MapLabelTier, next: MapLabelTier | undefined): string {
  if (tier.minWidth === 0) return `(width < ${next?.minWidth ?? 0}px)`;
  return next
    ? `(${tier.minWidth}px <= width < ${next.minWidth}px)`
    : `(width >= ${tier.minWidth}px)`;
}

/**
 * The CSS for the labels of the maps under `scope`, the element that holds a
 * map's SVG at the SVG's own width. A label is any `[data-map-label]` text;
 * a per-tier layout is a `[data-map-label-tier]` element.
 */
export function mapLabelStyles(scope: string): string {
  const widest = MAP_LABEL_TIERS[MAP_LABEL_TIERS.length - 1]?.index ?? 0;
  const tiers = MAP_LABEL_TIERS.slice(0, -1).map((tier) => {
    const query = tierQuery(tier, MAP_LABEL_TIERS[tier.index + 1]);
    return `@container map-labels ${query} {
  ${scope} [data-map-label-tier="${widest}"] { display: none; }
  ${scope} [data-map-label-tier="${tier.index}"] { display: inline; }
}`;
  });
  return `
${scope} {
  container: map-labels / inline-size;
  --map-label-size: clamp(${MAP_LABEL_FLOOR_PX}px, var(--text-label-xs, ${MAP_LABEL_FLOOR_PX}px), ${MAP_LABEL_LAYOUT_PX}px);
}
/* The drawing's width over the width it is drawn at, as a number: the
   inverse of its scale, so the label renders at --map-label-size (a hair
   over, so rounding never draws it at 10.99px). */
${scope} [data-map-label] {
  font-size: calc(var(--map-label-size) * 1.001 * tan(atan2(var(--map-view-width), 100cqi)));
}
${scope} [data-map-label-tier] { display: none; }
${scope} [data-map-label-tier="${widest}"] { display: inline; }
${tiers.join("\n")}
`;
}
