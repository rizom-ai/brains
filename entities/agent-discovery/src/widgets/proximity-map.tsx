/** @jsxImportSource react */
import type { CSSProperties, JSX } from "react";
import {
  MAP_LABEL_TIERS,
  mapLabelUnits,
  mapLabelView,
  OperatorMapList,
  type OperatorMapListEntry,
  WidgetEmptyState,
} from "@rizom/brain-ui/internal";
import proximityMapWidgetStyles from "./proximity-map-widget.css" with { type: "text" };
import { AskNetwork } from "./ask-network";
import askNetworkStyles from "./ask-network.css" with { type: "text" };
export { askNetworkStyles };
export { askNetworkScript } from "./ask-network-script";
import {
  proximityCenterLabel,
  proximityMapDataSchema,
  type ProximityMapCluster,
  type ProximityMapData,
  type ProximityMapNode,
} from "../lib/proximity-map-schema";
import {
  proximityMaxDistance,
  proximityPoint,
  proximityReach,
} from "../lib/proximity-map";
import { seededRandom } from "@brains/utils/seeded-random";
import {
  layoutProximityLabels,
  spreadLabels,
  type LabelPlacement,
} from "./proximity-map-labels";
import {
  AgentMark,
  ConstellationMist,
  ConstellationThread,
  ProximityLegend,
  SightingMark,
} from "./proximity-map-marks";
export { proximityMapScript } from "./proximity-map-script";
export { proximityMapWidgetStyles };

const WIDTH = 1000;
const HEIGHT = 520;
// The map owns the full card width; the brain sits just right of center so
// the count HUD (top-left) and the organism balance asymmetrically.
const CENTER_X = 520;
const CENTER_Y = 260;
const MAX_RADIUS = 220;
// The site surface crops to the disc, following the center.
const SITE_VIEW_WIDTH = 680;
const SITE_BOUNDS = {
  left: CENTER_X - SITE_VIEW_WIDTH / 2,
  right: CENTER_X + SITE_VIEW_WIDTH / 2,
  top: 0,
  bottom: HEIGHT,
};
const SITE_VIEWBOX = `${SITE_BOUNDS.left} 0 ${SITE_VIEW_WIDTH} ${HEIGHT}`;

interface Point {
  x: number;
  y: number;
}

interface NodeLayout {
  node: ProximityMapNode;
  point: Point;
  path: string;
  rootlet: string;
  labelX: number;
  labelY: number;
  labelAnchor: "start" | "end";
}

function radiusForDistance(distance: number, maxDistance: number): number {
  return proximityReach(distance, maxDistance) * MAX_RADIUS;
}

function strataForDistanceRange(maxDistance: number): number[] {
  const interval = maxDistance <= 0.4 ? 0.1 : maxDistance <= 1 ? 0.2 : 0.5;
  const strata: number[] = [];
  for (let distance = interval; distance < maxDistance; distance += interval) {
    strata.push(Number(distance.toFixed(2)));
  }
  return strata;
}

const DISC = { x: CENTER_X, y: CENTER_Y, radius: MAX_RADIUS };

function polar(distance: number, bearing: number, maxDistance: number): Point {
  return proximityPoint(distance, bearing, maxDistance, DISC);
}

function curveForNode(
  point: Point,
  random: () => number,
): {
  path: string;
  rootlet: string;
} {
  const dx = point.x - CENTER_X;
  const dy = point.y - CENTER_Y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const perpendicularX = -dy / length;
  const perpendicularY = dx / length;
  const firstBow = (random() - 0.5) * length * 0.42;
  const secondBow = (random() - 0.5) * length * 0.3;
  const first = {
    x: CENTER_X + dx * 0.34 + perpendicularX * firstBow,
    y: CENTER_Y + dy * 0.34 + perpendicularY * firstBow,
  };
  const second = {
    x: CENTER_X + dx * 0.7 + perpendicularX * secondBow,
    y: CENTER_Y + dy * 0.7 + perpendicularY * secondBow,
  };

  const forkAt = 0.46 + random() * 0.22;
  const forkStart = {
    x: CENTER_X + dx * forkAt,
    y: CENTER_Y + dy * forkAt,
  };
  const forkAngle = Math.atan2(dy, dx) + (random() - 0.5) * 2.1;
  const forkLength = 14 + random() * 22;
  const forkEnd = {
    x: forkStart.x + Math.cos(forkAngle) * forkLength,
    y: forkStart.y + Math.sin(forkAngle) * forkLength,
  };

  return {
    path: `M ${CENTER_X} ${CENTER_Y} C ${first.x} ${first.y}, ${second.x} ${second.y}, ${point.x} ${point.y}`,
    rootlet: `M ${forkStart.x} ${forkStart.y} Q ${(forkStart.x + forkEnd.x) / 2 + (random() - 0.5) * 8} ${(forkStart.y + forkEnd.y) / 2 + (random() - 0.5) * 8}, ${forkEnd.x} ${forkEnd.y}`,
  };
}

const DASHBOARD_LABEL_SPREAD = {
  gap: 15,
  minimumY: 56,
  maximumY: HEIGHT - 58,
};

function buildNodeLayouts(
  nodes: ProximityMapNode[],
  maxDistance: number,
): NodeLayout[] {
  const random = seededRandom(133);
  const positioned = nodes.map((node) => ({
    node,
    point: polar(node.distance, node.bearing, maxDistance),
  }));
  const leftLabels = spreadLabels(
    positioned
      .filter(({ point }) => point.x < CENTER_X)
      .map(({ node, point }) => ({ id: node.id, preferredY: point.y + 3 })),
    DASHBOARD_LABEL_SPREAD,
  );
  const rightLabels = spreadLabels(
    positioned
      .filter(({ point }) => point.x >= CENTER_X)
      .map(({ node, point }) => ({ id: node.id, preferredY: point.y + 3 })),
    DASHBOARD_LABEL_SPREAD,
  );

  return positioned.map(({ node, point }) => {
    const curves = curveForNode(point, random);
    const onRight = point.x >= CENTER_X;
    return {
      node,
      point,
      ...curves,
      labelX: point.x + (onRight ? 12 : -12),
      labelY: (onRight ? rightLabels : leftLabels).get(node.id) ?? point.y + 3,
      labelAnchor: onRight ? "start" : "end",
    };
  });
}

function clusterGeometry(
  cluster: ProximityMapCluster,
  positions: Map<string, Point>,
): { center: Point; radius: number } | null {
  const points = cluster.memberIds.flatMap((id) => {
    const point = positions.get(id);
    return point ? [point] : [];
  });
  if (points.length < 2) return null;

  const center = {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
  const radius =
    Math.max(
      ...points.map((point) =>
        Math.hypot(point.x - center.x, point.y - center.y),
      ),
    ) + 26;
  return { center, radius };
}

function weavePath(first: Point, second: Point, random: () => number): string {
  const middleX = (first.x + second.x) / 2 + (random() - 0.5) * 34;
  const middleY = (first.y + second.y) / 2 + (random() - 0.5) * 34;
  return `M ${first.x} ${first.y} Q ${middleX} ${middleY}, ${second.x} ${second.y}`;
}

type SiteLabelTiers = ReadonlyArray<ReadonlyMap<string, LabelPlacement>>;

/** The site map's labels laid out for every width tier. */
function siteLabelTiers(
  labels: Omit<
    Parameters<typeof layoutProximityLabels>[0],
    "center" | "bounds"
  > & { center: string },
): SiteLabelTiers {
  const input = {
    ...labels,
    center: {
      key: "center",
      text: labels.center,
      point: { x: CENTER_X, y: CENTER_Y },
    },
    bounds: SITE_BOUNDS,
  };
  return MAP_LABEL_TIERS.map((tier) =>
    layoutProximityLabels(input, mapLabelUnits(SITE_VIEW_WIDTH, tier)),
  );
}

/** One site label, once per width tier it fits; CSS shows the column's tier. */
function SiteLabel({
  tiers,
  labelKey,
  className,
  text,
}: {
  tiers: SiteLabelTiers;
  labelKey: string;
  className: string;
  text: string;
}): JSX.Element {
  return (
    <>
      {tiers.map((placements, tier) => {
        const placement = placements.get(labelKey);
        if (!placement) return null;
        const { leader } = placement;
        return (
          <g key={tier} data-map-label-tier={tier}>
            {leader && (
              <path
                className="proximity-label-leader"
                d={`M ${leader.from.x} ${leader.from.y} L ${leader.to.x} ${leader.to.y}`}
                fill="none"
                stroke="var(--console-rule-strong)"
                strokeWidth="0.7"
              />
            )}
            <text
              data-map-label
              className={className}
              x={placement.x}
              y={placement.y}
              textAnchor={placement.anchor}
            >
              {text}
            </text>
          </g>
        );
      })}
    </>
  );
}

function EmptyProximityMap({ data }: { data: ProximityMapData }): JSX.Element {
  return (
    <div className="proximity-empty" data-proximity-map-empty>
      <WidgetEmptyState>
        No connected agents yet. To connect one, add another brain's address in
        Studio, under Network.
      </WidgetEmptyState>
      {data.center.kind === "centroid" && (
        <WidgetEmptyState>
          This brain's own place on the map is still being worked out.
        </WidgetEmptyState>
      )}
      {data.pendingCount > 0 && (
        <WidgetEmptyState>
          {data.pendingCount} more{" "}
          {data.pendingCount === 1 ? "agent is" : "agents are"} being added.
        </WidgetEmptyState>
      )}
    </div>
  );
}

/** Labels crowd past this many active nodes; dense mode shows them on hover. */
const LABEL_BUDGET = 28;
const MAX_PULSES = 6;
/** The brain breathes light outward; bulbs shimmer as the wavefront crosses
 * their radius, so the arrival order IS the proximity order. */
const RIPPLE_PERIOD_S = 8;
const RIPPLE_R_START = 14;
const RIPPLE_R_END = 232;

function rippleShimmerStyle(radius: number): CSSProperties {
  const arrival =
    (RIPPLE_PERIOD_S * (radius - RIPPLE_R_START)) /
    (RIPPLE_R_END - RIPPLE_R_START);
  return {
    animation: `proximityRippleShimmer ${RIPPLE_PERIOD_S}s linear infinite`,
    animationDelay: `${arrival.toFixed(2)}s`,
  };
}

export function ProximityMap({
  data,
  surface = "dashboard",
}: {
  data: ProximityMapData;
  surface?: "dashboard" | "site";
}): JSX.Element {
  if (data.nodes.length === 0) return <EmptyProximityMap data={data} />;

  // Defs and thread ids are namespaced per surface so two maps on one page
  // never share (or theme-leak through) each other's filters and gradients.
  const blurId = `proximity-blur-${surface}`;
  const mistId = `proximity-mist-${surface}`;
  const blurRef = `url(#${blurId})`;

  const maxDistance = proximityMaxDistance(data);
  const strata = strataForDistanceRange(maxDistance);
  const layouts = buildNodeLayouts(data.nodes, maxDistance);
  const positions = new Map(layouts.map(({ node, point }) => [node.id, point]));
  const nodeNamesById = new Map(data.nodes.map((node) => [node.id, node.name]));
  const clusterIdByNode = new Map<string, string>();
  data.clusters.forEach((cluster, index) => {
    for (const memberId of cluster.memberIds)
      clusterIdByNode.set(memberId, `cluster-${index}`);
  });
  const weaveRandom = seededRandom(7331);
  const sightingRandom = seededRandom(4242);
  const activeNodes = data.nodes.filter((node) => node.status !== "archived");
  // Render only sightings whose introducers are actually on this map —
  // a thread has to grow from somewhere.
  const sightingLayouts = data.sightings.flatMap((sighting) => {
    const viaPoints = sighting.viaIds.flatMap((viaId) => {
      const from = positions.get(viaId);
      return from ? [{ viaId, from }] : [];
    });
    if (viaPoints.length === 0) return [];
    return [
      {
        sighting,
        point: polar(sighting.distance, sighting.bearing, maxDistance),
        viaPoints,
      },
    ];
  });
  // Pending nodes take label space but are not connections.
  const connected = layouts.filter(({ node }) => node.status === "approved");
  const pulseLayouts = connected.slice(0, MAX_PULSES);
  const dense = activeNodes.length > LABEL_BUDGET;
  const siteLabels =
    surface === "site"
      ? siteLabelTiers({
          center: proximityCenterLabel(data.center),
          clusters: data.clusters.flatMap((cluster, index) => {
            const geometry = clusterGeometry(cluster, positions);
            return geometry
              ? [
                  {
                    key: `cluster:${index}`,
                    text: cluster.label,
                    center: geometry.center,
                    radius: geometry.radius,
                    above: geometry.center.y < CENTER_Y,
                  },
                ]
              : [];
          }),
          nodes: layouts.map(({ node, point }) => ({
            key: `node:${node.id}`,
            text: node.name.toLowerCase(),
            point,
          })),
          sightings: sightingLayouts.map(({ sighting, point }) => ({
            key: `sighting:${sighting.id}`,
            text: sighting.name.toLowerCase(),
            point,
          })),
          strata: strata.map((distance) => ({
            key: `strata:${distance}`,
            text: distance.toFixed(1),
            point: {
              x: CENTER_X + 4,
              y: CENTER_Y - radiusForDistance(distance, maxDistance) - 5,
            },
          })),
          dense,
        })
      : null;

  return (
    <div
      className={`proximity-field proximity-field--${surface}${dense ? " proximity-field--dense" : ""}`}
      data-proximity-map
    >
      {/* On a narrow card the drawing pans, at a size its labels can be read;
          the dashboard script makes the pan a named tab stop while it
          scrolls. The drawing is one labeled image: its marks answer the
          pointer, and the list of agents carries the same facts for the
          keyboard and assistive technology. */}
      <div
        className="proximity-pan"
        data-map-pan-label={
          surface === "dashboard" ? "Agent proximity map" : undefined
        }
      >
        <svg
          viewBox={surface === "site" ? SITE_VIEWBOX : `0 0 ${WIDTH} ${HEIGHT}`}
          width="100%"
          style={siteLabels ? mapLabelView(SITE_VIEW_WIDTH) : undefined}
          role="img"
          aria-label="Semantic proximity of saved agents to this brain"
        >
          <defs>
            <filter id={blurId} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.6" />
            </filter>
            <radialGradient id={mistId}>
              <stop
                offset="0%"
                stopColor="var(--console-secondary)"
                stopOpacity="0.3"
              />
              <stop
                offset="70%"
                stopColor="var(--console-secondary)"
                stopOpacity="0.11"
              />
              <stop
                offset="100%"
                stopColor="var(--console-secondary)"
                stopOpacity="0"
              />
            </radialGradient>
          </defs>

          {strata.map((distance) => (
            <g key={distance} data-proximity-ring={String(distance)}>
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r={radiusForDistance(distance, maxDistance)}
                fill="none"
                stroke="var(--console-rule)"
                strokeWidth="1"
              />
            </g>
          ))}

          {data.clusters.map((cluster, clusterIndex) => {
            const geometry = clusterGeometry(cluster, positions);
            if (!geometry) return null;
            const paths = cluster.links.flatMap((link) => {
              const firstPoint = positions.get(link.sourceId);
              const secondPoint = positions.get(link.targetId);
              return firstPoint && secondPoint
                ? [weavePath(firstPoint, secondPoint, weaveRandom)]
                : [];
            });
            const labelAbove = geometry.center.y < CENTER_Y;
            return (
              <g
                key={cluster.label}
                data-proximity-cluster={cluster.label}
                data-proximity-cluster-id={`cluster-${clusterIndex}`}
                data-proximity-cluster-label={cluster.label}
                data-proximity-cluster-members={cluster.memberIds.length}
              >
                <ConstellationMist
                  x={geometry.center.x}
                  y={geometry.center.y}
                  radius={geometry.radius}
                  mistRef={`url(#${mistId})`}
                />
                <g className="proximity-cluster-weave">
                  {paths.map((path, index) => (
                    <ConstellationThread
                      key={index}
                      path={path}
                      blurRef={blurRef}
                    />
                  ))}
                </g>
                {siteLabels ? (
                  <SiteLabel
                    tiers={siteLabels}
                    labelKey={`cluster:${clusterIndex}`}
                    className="proximity-cluster-label"
                    text={cluster.label}
                  />
                ) : (
                  <text
                    className="proximity-cluster-label"
                    x={geometry.center.x}
                    y={Math.max(
                      24,
                      Math.min(
                        HEIGHT - 24,
                        labelAbove
                          ? geometry.center.y - geometry.radius - 10
                          : geometry.center.y + geometry.radius + 20,
                      ),
                    )}
                    textAnchor="middle"
                  >
                    {cluster.label}
                  </text>
                )}
              </g>
            );
          })}

          {layouts.map(({ node, path, rootlet }) => {
            const archived = node.status === "archived";
            const pending = node.status === "discovered";
            const stroke = archived
              ? "var(--console-text-faint)"
              : "var(--console-accent)";
            return (
              <g key={`thread:${node.id}`}>
                <path
                  id={
                    node.status === "approved"
                      ? `proximity-thread-${surface}-${node.id}`
                      : undefined
                  }
                  d={path}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={archived ? 0.012 : pending ? 0.08 : 0.14}
                  strokeWidth="3.4"
                  filter={archived ? undefined : blurRef}
                />
                <path
                  d={path}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={archived ? 0.045 : pending ? 0.16 : 0.3}
                  strokeWidth={archived ? 0.65 : 1}
                  strokeDasharray={
                    archived ? "1 8" : pending ? "3 5" : undefined
                  }
                  strokeLinecap="round"
                />
                <path
                  d={rootlet}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={archived ? 0.012 : pending ? 0.06 : 0.12}
                  strokeWidth="0.6"
                />
              </g>
            );
          })}

          {/* nutrient pulses — energy transfer along established connections */}
          {pulseLayouts.map(({ node }, index) => (
            <g
              key={`pulse:${node.id}`}
              className="proximity-pulse"
              aria-hidden="true"
            >
              <circle r="3.2" fill="var(--console-accent)" opacity="0.3">
                <animateMotion
                  dur={`${5 + (index % 3) * 1.6}s`}
                  begin={`${index * 1.9}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#proximity-thread-${surface}-${node.id}`} />
                </animateMotion>
              </circle>
              <circle r="1.3" fill="var(--console-text)" opacity="0.9">
                <animateMotion
                  dur={`${5 + (index % 3) * 1.6}s`}
                  begin={`${index * 1.9}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#proximity-thread-${surface}-${node.id}`} />
                </animateMotion>
              </circle>
            </g>
          ))}

          {/* outward ripple — a soft blurred pass under a thin bright edge */}
          <g className="proximity-ripple" aria-hidden="true">
            {[
              { width: 5, opacity: "0.1;0.07;0", blurred: true },
              { width: 1.1, opacity: "0.38;0.22;0", blurred: false },
            ].map((pass) => (
              <circle
                key={pass.width}
                cx={CENTER_X}
                cy={CENTER_Y}
                fill="none"
                stroke="var(--console-accent)"
                strokeWidth={pass.width}
                filter={pass.blurred ? blurRef : undefined}
              >
                <animate
                  attributeName="r"
                  values={`${RIPPLE_R_START};${RIPPLE_R_END}`}
                  dur={`${RIPPLE_PERIOD_S}s`}
                  repeatCount="indefinite"
                  calcMode="spline"
                  keyTimes="0;1"
                  keySplines="0.2 0 0.4 1"
                />
                <animate
                  attributeName="stroke-opacity"
                  values={pass.opacity}
                  keyTimes="0;0.6;1"
                  dur={`${RIPPLE_PERIOD_S}s`}
                  repeatCount="indefinite"
                />
              </circle>
            ))}
          </g>

          <g data-proximity-center={data.center.kind}>
            <circle
              className="proximity-center-halo"
              cx={CENTER_X}
              cy={CENTER_Y}
              r="26"
              fill="var(--console-accent)"
              opacity="0.1"
              filter={blurRef}
            />
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r="11"
              fill="var(--console-accent)"
              opacity="0.28"
              filter={blurRef}
            />
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r="4.6"
              fill="var(--console-accent)"
            />
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r="2"
              fill="var(--console-text)"
            />
            {siteLabels ? (
              <SiteLabel
                tiers={siteLabels}
                labelKey="center"
                className="proximity-center-label"
                text={proximityCenterLabel(data.center)}
              />
            ) : (
              <text
                className="proximity-center-label"
                x={CENTER_X}
                y={CENTER_Y + 30}
              >
                {proximityCenterLabel(data.center)}
              </text>
            )}
          </g>

          {/* The rings' distances sit above the threads, ripples and glows
            that cross them, as every label on the map does. */}
          <g className="proximity-strata-labels">
            {strata.map((distance) =>
              siteLabels ? (
                <SiteLabel
                  key={distance}
                  tiers={siteLabels}
                  labelKey={`strata:${distance}`}
                  className="proximity-strata-label"
                  text={distance.toFixed(1)}
                />
              ) : (
                <text
                  key={distance}
                  className="proximity-strata-label"
                  x={CENTER_X + 4}
                  y={CENTER_Y - radiusForDistance(distance, maxDistance) - 5}
                >
                  {distance.toFixed(1)}
                </text>
              ),
            )}
          </g>

          {layouts.map(({ node, point, labelX, labelY, labelAnchor }) => {
            const clusterId = clusterIdByNode.get(node.id);
            const shimmer =
              node.status === "archived"
                ? undefined
                : rippleShimmerStyle(
                    radiusForDistance(node.distance, maxDistance),
                  );
            return (
              <g
                className="proximity-agent"
                key={node.id}
                style={shimmer}
                data-proximity-node={node.id}
                data-proximity-node-cluster={clusterId}
                data-proximity-name={node.name}
                data-proximity-kind={node.kind}
                data-proximity-status={node.status}
                data-proximity-distance={node.distance.toFixed(2)}
                data-proximity-tags={node.tags.join(", ")}
              >
                <title>{`${node.name} · distance ${node.distance.toFixed(2)}${node.status === "discovered" ? " · pending review" : node.status === "archived" ? " · archived" : ""}`}</title>
                {clusterId && (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="15"
                    fill="var(--console-secondary)"
                    opacity="0.2"
                    filter={blurRef}
                  />
                )}
                <AgentMark
                  node={node}
                  x={point.x}
                  y={point.y}
                  blurRef={blurRef}
                />
                {siteLabels ? (
                  <SiteLabel
                    tiers={siteLabels}
                    labelKey={`node:${node.id}`}
                    className="proximity-node-label"
                    text={node.name.toLowerCase()}
                  />
                ) : (
                  <>
                    {Math.abs(labelY - point.y) > 7 && (
                      <path
                        className="proximity-label-leader"
                        d={`M ${point.x + (labelAnchor === "start" ? 6 : -6)} ${point.y} L ${labelX + (labelAnchor === "start" ? -3 : 3)} ${labelY - 3}`}
                        fill="none"
                        stroke="var(--console-rule-strong)"
                        strokeWidth="0.7"
                      />
                    )}
                    <text
                      className="proximity-node-label"
                      x={labelX}
                      y={labelY}
                      textAnchor={labelAnchor}
                    >
                      {node.name.toLowerCase()}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* second-order sightings — hearsay: the mark at half light, the name a
            step quieter (never faded; see the widget styles). Threads grow from
            the introducing peers' roots, never from the center: reachable
            through someone, not directly. */}
          {sightingLayouts.map(({ sighting, point, viaPoints }) => {
            const viaNames = sighting.viaIds
              .map((viaId) => nodeNamesById.get(viaId) ?? viaId)
              .join(" · ");
            const onRight = point.x >= CENTER_X;
            return (
              <g
                className="proximity-sighting"
                key={`sighting:${sighting.id}`}
                data-proximity-sighting={sighting.id}
                data-proximity-name={sighting.name}
                data-proximity-via={viaNames}
                data-proximity-via-ids={sighting.viaIds.join(" ")}
                data-proximity-distance={sighting.distance.toFixed(2)}
                data-proximity-tags={sighting.tags.join(", ")}
              >
                <title>{`${sighting.name} · second order · via ${viaNames} · distance ${sighting.distance.toFixed(2)}`}</title>
                {viaPoints.map(({ viaId, from }) => {
                  const dx = point.x - from.x;
                  const dy = point.y - from.y;
                  const length = Math.max(1, Math.hypot(dx, dy));
                  const bow = (sightingRandom() - 0.5) * length * 0.5;
                  const middle = {
                    x: from.x + dx * 0.5 + (-dy / length) * bow,
                    y: from.y + dy * 0.5 + (dx / length) * bow,
                  };
                  const d = `M ${from.x} ${from.y} Q ${middle.x} ${middle.y}, ${point.x} ${point.y}`;
                  return (
                    <g className="proximity-sighting-thread" key={viaId}>
                      <path
                        d={d}
                        fill="none"
                        stroke="var(--console-accent)"
                        strokeOpacity="0.09"
                        strokeWidth="2.4"
                        filter={blurRef}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke="var(--console-accent)"
                        strokeOpacity="0.2"
                        strokeWidth="0.8"
                      />
                    </g>
                  );
                })}
                <SightingMark x={point.x} y={point.y} blurRef={blurRef} />
                {siteLabels ? (
                  <SiteLabel
                    tiers={siteLabels}
                    labelKey={`sighting:${sighting.id}`}
                    className="proximity-node-label"
                    text={sighting.name.toLowerCase()}
                  />
                ) : (
                  <text
                    className="proximity-node-label"
                    x={point.x + (onRight ? 11 : -11)}
                    y={point.y + 3}
                    textAnchor={onRight ? "start" : "end"}
                  >
                    {sighting.name.toLowerCase()}
                  </text>
                )}
              </g>
            );
          })}

          {Array.from({ length: 9 }, (_, index) => {
            const random = seededRandom(900 + index);
            return (
              <circle
                key={index}
                className="proximity-spore"
                cx={46 + random() * (WIDTH - 92)}
                cy={42 + random() * (HEIGHT - 84)}
                r={0.7 + random() * 0.9}
                fill={
                  random() < 0.6
                    ? "var(--console-secondary)"
                    : "var(--console-accent)"
                }
                opacity="0.26"
                style={{
                  animationDelay: `-${(random() * 11).toFixed(1)}s`,
                }}
              />
            );
          })}
        </svg>
      </div>

      {surface === "dashboard" && (
        <>
          <div className="proximity-hud proximity-hud-count" aria-hidden="true">
            <div className="proximity-count-number">{connected.length}</div>
            <div className="proximity-count-label">
              {connected.length === 1 ? "connected agent" : "connected agents"}
            </div>
          </div>

          <div className="proximity-hud proximity-hud-foot">
            <ProximityLegend blurRef={blurRef} mistRef={`url(#${mistId})`} />
            {data.pendingCount > 0 && (
              <p className="proximity-pending-note">
                <b>{data.pendingCount}</b> pending indexing
              </p>
            )}
            {data.center.kind === "centroid" && (
              <p className="proximity-pending-note">
                <b>Identity not indexed</b> · centroid fallback
              </p>
            )}
          </div>
        </>
      )}

      <div className="proximity-tooltip" data-proximity-tooltip hidden />
    </div>
  );
}

function proximityStatusLabel(status: ProximityMapNode["status"]): string {
  return status === "discovered" ? "pending review" : status;
}

/**
 * The map in words: every agent and sighting it draws, nearest first, with
 * the status, kind, distance and constellation its mark and place encode.
 */
export function ProximityAgentList({
  data,
}: {
  data: ProximityMapData;
}): JSX.Element | null {
  const clusterLabels = new Map<string, string>();
  for (const cluster of data.clusters)
    for (const id of cluster.memberIds) clusterLabels.set(id, cluster.label);
  const names = new Map(data.nodes.map((node) => [node.id, node.name]));
  const entries: Array<OperatorMapListEntry & { distance: number }> = [
    ...data.nodes.map((node) => {
      const cluster = clusterLabels.get(node.id);
      return {
        id: node.id,
        name: node.name,
        distance: node.distance,
        facts: [
          proximityStatusLabel(node.status),
          node.kind,
          `distance ${node.distance.toFixed(2)}`,
          ...(cluster ? [cluster] : []),
        ],
      };
    }),
    // A sighting is listed only where the map draws it: through an
    // introducer that is on the map.
    ...data.sightings.flatMap((sighting) => {
      const via = sighting.viaIds.flatMap((id) => {
        const name = names.get(id);
        return name ? [name] : [];
      });
      if (via.length === 0) return [];
      return [
        {
          id: `sighting:${sighting.id}`,
          name: sighting.name,
          distance: sighting.distance,
          facts: [
            "sighting",
            `via ${via.join(", ")}`,
            `distance ${sighting.distance.toFixed(2)}`,
          ],
        },
      ];
    }),
  ];
  if (entries.length === 0) return null;
  return (
    <OperatorMapList
      className="proximity-list"
      label="List of agents"
      entries={entries.sort((left, right) => left.distance - right.distance)}
    />
  );
}

/** The dashboard face of the map — parses widget data, falls back quietly. */
export function AgentProximityWidget({ data }: { data: unknown }): JSX.Element {
  const parsed = proximityMapDataSchema.safeParse(data);
  if (!parsed.success)
    return <WidgetEmptyState>Nothing to show yet.</WidgetEmptyState>;
  return (
    <>
      <AskNetwork data={parsed.data} />
      <ProximityAgentList data={parsed.data} />
    </>
  );
}
