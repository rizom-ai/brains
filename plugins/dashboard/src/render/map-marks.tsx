/** @jsxImportSource react */
import type { JSX } from "react";
import {
  OperatorMapCircle,
  OperatorMapGroup,
  OperatorMapLegendItem,
  OperatorMapPath,
} from "@brains/operator-view-react";

/**
 * How each map category is drawn. The map draws its marks from these specs
 * and the legend draws its markers from the very same specs, through
 * {@link MapMark}, so a legend entry cannot show anything but the map's mark.
 */
export type MapMarkSpec =
  | {
      shape: "point";
      tone: "neutral" | "good" | "warn";
      hollow: boolean;
      radius: number;
    }
  | {
      shape: "node";
      tone: "neutral" | "warn" | "secondary";
      radius: number;
      dimmed: boolean;
      /**
       * A lit bulb: on the map the node also hangs a blurred glow and a stem
       * past the legend's box, so the legend shows the node itself.
       */
      bulb: boolean;
    }
  | {
      shape: "diamond";
      tone: "neutral" | "warn" | "secondary";
      size: number;
      dimmed: boolean;
    }
  | {
      shape: "territory";
      layers: readonly {
        scale: number;
        emphasis: "middle" | "inner" | undefined;
      }[];
      anchorRadius: number;
      /** The legend's ring and anchor; a territory's real size comes from its members. */
      legendRadius: number;
      legendAnchorRadius: number;
    }
  | { shape: "constellation"; legendRadius: number };

export interface MapCategory<Id extends string = string> {
  id: Id;
  label: string;
  mark: MapMarkSpec;
  /** A fallback category is listed only once the map draws something in it. */
  legend: "always" | "when-drawn";
}

export type KnowledgeCategoryId =
  "published" | "skill" | "high-signal" | "background" | "zone";
export type KnowledgeCategory = MapCategory<KnowledgeCategoryId>;

export const KNOWLEDGE_CATEGORIES: readonly KnowledgeCategory[] = [
  {
    id: "published",
    label: "Published",
    mark: { shape: "point", tone: "warn", hollow: false, radius: 3.1 },
    legend: "always",
  },
  {
    id: "skill",
    label: "Skill",
    mark: { shape: "point", tone: "good", hollow: false, radius: 2.7 },
    legend: "always",
  },
  {
    id: "high-signal",
    label: "High signal",
    mark: { shape: "point", tone: "neutral", hollow: true, radius: 2.2 },
    legend: "always",
  },
  {
    id: "background",
    label: "Background",
    mark: { shape: "point", tone: "neutral", hollow: false, radius: 1.7 },
    legend: "always",
  },
  {
    id: "zone",
    label: "Topic zone",
    mark: {
      shape: "territory",
      layers: [
        { scale: 1, emphasis: undefined },
        { scale: 0.74, emphasis: "middle" },
        { scale: 0.46, emphasis: "inner" },
      ],
      anchorRadius: 3,
      legendRadius: 6,
      legendAnchorRadius: 1.2,
    },
    legend: "always",
  },
];

function knowledgeCategory(id: KnowledgeCategoryId): KnowledgeCategory {
  const category = KNOWLEDGE_CATEGORIES.find((entry) => entry.id === id);
  if (!category) throw new Error(`Unknown knowledge category ${id}`);
  return category;
}

/** The category a knowledge point is drawn as; anything unnamed is background. */
export function knowledgePointCategory(category: string): KnowledgeCategory {
  if (category === "published" || category === "skill")
    return knowledgeCategory(category);
  if (category === "high-signal") return knowledgeCategory("high-signal");
  return knowledgeCategory("background");
}

export const KNOWLEDGE_ZONE: KnowledgeCategory = knowledgeCategory("zone");

export type ProximityCategoryId =
  | "approved"
  | "discovered"
  | "sighting"
  | "archived"
  | "other"
  | "constellation";
export type ProximityCategory = MapCategory<ProximityCategoryId>;

export const PROXIMITY_CATEGORIES: readonly ProximityCategory[] = [
  {
    id: "approved",
    label: "Approved",
    mark: {
      shape: "node",
      tone: "warn",
      radius: 5.5,
      dimmed: false,
      bulb: true,
    },
    legend: "always",
  },
  {
    id: "discovered",
    label: "Pending review",
    mark: {
      shape: "node",
      tone: "secondary",
      radius: 4.5,
      dimmed: false,
      bulb: false,
    },
    legend: "always",
  },
  {
    id: "sighting",
    label: "Second-order sighting",
    mark: { shape: "diamond", tone: "secondary", size: 5, dimmed: false },
    legend: "always",
  },
  {
    id: "archived",
    label: "Archived",
    mark: {
      shape: "node",
      tone: "neutral",
      radius: 4.5,
      dimmed: true,
      bulb: false,
    },
    legend: "always",
  },
  {
    id: "other",
    label: "Other agents",
    mark: {
      shape: "node",
      tone: "neutral",
      radius: 4.5,
      dimmed: false,
      bulb: false,
    },
    legend: "when-drawn",
  },
  {
    id: "constellation",
    label: "Constellation",
    mark: { shape: "constellation", legendRadius: 6 },
    legend: "always",
  },
];

function proximityCategory(id: ProximityCategoryId): ProximityCategory {
  const category = PROXIMITY_CATEGORIES.find((entry) => entry.id === id);
  if (!category) throw new Error(`Unknown proximity category ${id}`);
  return category;
}

/** The category an agent is drawn as: a sighting first, then its status. */
export function proximityPointCategory(
  status: string,
  kind: string,
): ProximityCategory {
  if (kind === "sighting") return proximityCategory("sighting");
  if (status === "approved" || status === "discovered" || status === "archived")
    return proximityCategory(status);
  return proximityCategory("other");
}

export const PROXIMITY_CONSTELLATION: ProximityCategory =
  proximityCategory("constellation");

export function markBulb(mark: MapMarkSpec): boolean {
  return mark.shape === "node" && mark.bulb;
}

export function markDimmed(mark: MapMarkSpec): boolean {
  return (mark.shape === "node" || mark.shape === "diamond") && mark.dimmed;
}

function circlePath(x: number, y: number, radius: number): string {
  return `M ${x - radius} ${y} A ${radius} ${radius} 0 1 0 ${x + radius} ${y} A ${radius} ${radius} 0 1 0 ${x - radius} ${y} Z`;
}

/**
 * One category's mark at a place. The map passes its geometry (a territory's
 * contour, a constellation's reach); the legend leaves it out and gets the
 * spec's legend size. Paint, shape, dash and size class always come from the spec.
 */
export function MapMark({
  category,
  x,
  y,
  className,
  contour,
  radius,
}: {
  category: MapCategory;
  x: number;
  y: number;
  /** Map-only hooks for motion and focus; the legend leaves them off. */
  className?: { mark?: string; anchor?: string } | undefined;
  /** A territory's contour at a scale; a circle when absent. */
  contour?: ((scale: number, layer: number) => string) | undefined;
  /** A constellation's or territory's drawn radius. */
  radius?: number | undefined;
}): JSX.Element {
  const { mark } = category;
  switch (mark.shape) {
    case "point":
      return (
        <OperatorMapCircle
          presentation="point"
          tone={mark.tone}
          hollow={mark.hollow}
          className={className?.mark}
          data-map-mark={category.id}
          cx={x}
          cy={y}
          r={mark.radius}
        />
      );
    case "node":
      return (
        <OperatorMapCircle
          presentation="node"
          tone={mark.tone}
          className={className?.mark}
          data-map-mark={category.id}
          cx={x}
          cy={y}
          r={mark.radius}
        />
      );
    case "diamond":
      return (
        <OperatorMapPath
          presentation="node"
          tone={mark.tone}
          className={className?.mark}
          data-map-mark={category.id}
          d={`M ${x} ${y - mark.size} L ${x + mark.size} ${y} L ${x} ${y + mark.size} L ${x - mark.size} ${y} Z`}
        />
      );
    case "territory": {
      const ring = radius ?? mark.legendRadius;
      return (
        <>
          {mark.layers.map((layer, index) => (
            <OperatorMapPath
              key={layer.scale}
              presentation="contour"
              emphasis={layer.emphasis}
              className={className?.mark}
              data-map-mark={category.id}
              d={
                contour
                  ? contour(layer.scale, index)
                  : circlePath(x, y, ring * layer.scale)
              }
            />
          ))}
          <OperatorMapCircle
            presentation="anchor"
            className={className?.anchor}
            data-map-mark={category.id}
            cx={x}
            cy={y}
            r={
              radius === undefined ? mark.legendAnchorRadius : mark.anchorRadius
            }
          />
        </>
      );
    }
    case "constellation":
      return (
        <OperatorMapCircle
          presentation="region"
          className={className?.mark}
          data-map-mark={category.id}
          cx={x}
          cy={y}
          r={radius ?? mark.legendRadius}
        />
      );
  }
}

/** The legend: each category's own mark, for every category the map can draw. */
export function MapLegendItems({
  categories,
  drawn,
}: {
  categories: readonly MapCategory[];
  drawn: ReadonlySet<string>;
}): JSX.Element {
  return (
    <>
      {categories
        .filter(
          (category) => category.legend === "always" || drawn.has(category.id),
        )
        .map((category) => (
          <OperatorMapLegendItem
            key={category.id}
            label={category.label}
            data-map-category={category.id}
          >
            <OperatorMapGroup dimmed={markDimmed(category.mark)}>
              <MapMark category={category} x={0} y={0} />
            </OperatorMapGroup>
          </OperatorMapLegendItem>
        ))}
    </>
  );
}
