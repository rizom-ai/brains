/** @jsxImportSource react */
import type { JSX } from "react";
import {
  OperatorSection,
  OperatorSectionHeading,
  OperatorPanel,
  OperatorMapFrame,
  OperatorMapGraphic,
  OperatorMapEmpty,
  OperatorMapLegend,
  OperatorMapLegendNote,
  OperatorMapList,
  type OperatorMapListEntry,
  OperatorMapGroup,
  OperatorMapPath,
  OperatorMapCircle,
  OperatorMapText,
} from "@brains/operator-view-react";
import { type RadialMapBlock, widgetSourceData } from "./public-card-data";
import type { RenderableWidgetData } from "./types";
import {
  MapLegendItems,
  MapMark,
  PROXIMITY_CATEGORIES,
  PROXIMITY_CONSTELLATION,
  markBulb,
  markDimmed,
  proximityPointCategory,
} from "./map-marks";

const WIDTH = 980;
const HEIGHT = 560;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;
const MAX_RADIUS = 220;

interface PointPosition {
  x: number;
  y: number;
}

function stratumRadius(maxDistance: number): number {
  return 56 + Math.max(0, Math.min(1, maxDistance)) * (MAX_RADIUS - 56);
}

function radialPosition(distance: number, bearing: number): PointPosition {
  const angle = bearing * (Math.PI / 180);
  const radius = 56 + Math.max(0, Math.min(1, distance)) * (MAX_RADIUS - 56);
  return {
    x: CENTER_X + Math.cos(angle) * radius,
    y: CENTER_Y - Math.sin(angle) * radius,
  };
}

function drawnProximityCategories(
  block: RadialMapBlock | undefined,
): Set<string> {
  const drawn = new Set(
    (block?.points ?? []).map(
      (point) => proximityPointCategory(point.status, point.kind).id,
    ),
  );
  if ((block?.clusters ?? []).length > 0) drawn.add(PROXIMITY_CONSTELLATION.id);
  return drawn;
}

/** The map in words: each agent, nearest first, with its status and ring. */
function proximityListEntries(block: RadialMapBlock): OperatorMapListEntry[] {
  const strata = [...block.strata].sort(
    (left, right) => left.maxDistance - right.maxDistance,
  );
  const clusterLabels = new Map<string, string>();
  for (const cluster of block.clusters ?? [])
    for (const id of cluster.memberIds) clusterLabels.set(id, cluster.label);
  const names = new Map(block.points.map((point) => [point.id, point.label]));
  return [...block.points]
    .sort((left, right) => left.distance - right.distance)
    .map((point) => {
      const sighting = point.kind === "sighting";
      const ring = strata.find(
        (stratum) => point.distance <= stratum.maxDistance,
      );
      const via = (point.relatedIds ?? []).flatMap((id) => {
        const name = names.get(id);
        return name ? [name] : [];
      });
      const cluster = clusterLabels.get(point.id);
      return {
        id: point.id,
        name: point.label,
        facts: [
          sighting ? "sighting" : proximityStatusLabel(point.status),
          ...(sighting ? [] : [point.kind]),
          ...(ring ? [ring.label.toLowerCase()] : []),
          `distance ${point.distance.toFixed(2)}`,
          ...(sighting && via.length > 0 ? [`via ${via.join(", ")}`] : []),
          ...(cluster ? [cluster] : []),
        ],
      };
    });
}

function proximityStatusLabel(status: string): string {
  return status === "discovered" ? "pending review" : status;
}

export function ProximityMapPanel({
  block,
  widget,
}: {
  block: RadialMapBlock | undefined;
  widget?: RenderableWidgetData | undefined;
}): JSX.Element {
  if (!widget?.component) {
    return <DeclarativeProximityMapPanel block={block} />;
  }
  const RegisteredVisualization = widget.component;

  return (
    <OperatorSection
      id="network"
      className="dashboard-tab-panel card-map-panel"
      data-dashboard-tab-panel
      data-card-map="network"
      data-ui-panel="network"
      role="tabpanel"
      aria-labelledby="dashboard-tab-network"
    >
      <OperatorSectionHeading>Network</OperatorSectionHeading>
      <OperatorPanel
        className="card map-card"
        heading="Agent proximity"
        source="public directory · semantic distance"
        inset="tight"
      >
        <RegisteredVisualization data={widgetSourceData(widget.data)} />
      </OperatorPanel>
    </OperatorSection>
  );
}

function DeclarativeProximityMapPanel({
  block,
}: {
  block: RadialMapBlock | undefined;
}): JSX.Element {
  const positions = new Map<string, PointPosition>();
  for (const point of block?.points ?? []) {
    positions.set(point.id, radialPosition(point.distance, point.bearing));
  }
  const activeCount =
    block?.points.filter((point) => point.status !== "archived").length ?? 0;

  return (
    <OperatorSection
      id="network"
      className="dashboard-tab-panel card-map-panel"
      data-dashboard-tab-panel
      data-card-map="network"
      data-ui-panel="network"
      role="tabpanel"
      aria-labelledby="dashboard-tab-network"
    >
      <OperatorSectionHeading>Network</OperatorSectionHeading>
      <OperatorPanel
        className="card map-card"
        heading="Agent proximity"
        source="public directory · semantic distance"
        inset="tight"
      >
        <OperatorMapFrame className="proximity-map-field map-field" ambient>
          {block ? (
            <OperatorMapGraphic
              panLabel="Agent proximity map"
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-labelledby="proximity-map-title proximity-map-description"
            >
              <title id="proximity-map-title">{block.label}</title>
              <desc id="proximity-map-description">{block.description}</desc>
              <defs>
                <radialGradient id="proximity-center-glow">
                  <stop
                    offset="0%"
                    stopColor="var(--console-accent)"
                    stopOpacity="0.35"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--console-accent)"
                    stopOpacity="0"
                  />
                </radialGradient>
                <filter
                  id="proximity-bulb-glow"
                  x="-100%"
                  y="-100%"
                  width="300%"
                  height="300%"
                >
                  <feGaussianBlur stdDeviation="4" />
                </filter>
              </defs>
              {Array.from({ length: 18 }, (_, index) => {
                const x = 60 + ((index * 137) % 850);
                const y = 44 + ((index * 89) % 470);
                return (
                  <OperatorMapCircle
                    presentation="spore"
                    className="proximity-spore"
                    key={`spore-${index}`}
                    cx={x}
                    cy={y}
                    r={index % 3 === 0 ? 1.2 : 0.8}
                  />
                );
              })}
              {[...block.strata]
                .sort((left, right) => right.maxDistance - left.maxDistance)
                .map((stratum) => {
                  const radius = stratumRadius(stratum.maxDistance);
                  return (
                    <g className="proximity-stratum" key={stratum.id}>
                      <OperatorMapCircle
                        presentation="distance"
                        cx={CENTER_X}
                        cy={CENTER_Y}
                        r={radius}
                      />
                    </g>
                  );
                })}
              {(block.clusters ?? []).map((cluster) => {
                const members = cluster.memberIds
                  .map((id) => positions.get(id))
                  .filter((member) => member !== undefined);
                if (members.length < 2) return null;
                const x =
                  members.reduce((total, member) => total + member.x, 0) /
                  members.length;
                const y =
                  members.reduce((total, member) => total + member.y, 0) /
                  members.length;
                const radius =
                  Math.max(
                    ...members.map((member) =>
                      Math.hypot(member.x - x, member.y - y),
                    ),
                  ) + 27;
                return (
                  <g className="proximity-cluster" key={cluster.id}>
                    <MapMark
                      category={PROXIMITY_CONSTELLATION}
                      x={x}
                      y={y}
                      radius={radius}
                    />
                    <OperatorMapText
                      presentation="group"
                      x={x}
                      y={y - radius - 8}
                      textAnchor="middle"
                    >
                      {cluster.label}
                    </OperatorMapText>
                  </g>
                );
              })}
              {(block.relationships ?? []).map((relationship) => {
                const source = positions.get(relationship.sourceId);
                const target = positions.get(relationship.targetId);
                if (!source || !target) return null;
                return (
                  <OperatorMapPath
                    presentation="connector"
                    className="proximity-thread"
                    key={`${relationship.sourceId}:${relationship.targetId}`}
                    d={`M ${source.x} ${source.y} Q ${CENTER_X} ${CENTER_Y}, ${target.x} ${target.y}`}
                  />
                );
              })}
              <g className="proximity-center">
                <OperatorMapCircle
                  presentation="halo"
                  className="proximity-center-halo"
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r="48"
                  fill="url(#proximity-center-glow)"
                />
                <OperatorMapCircle
                  presentation="identity"
                  className="proximity-center-core"
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r="8"
                />
                <OperatorMapText
                  presentation="identity"
                  x={CENTER_X}
                  y={CENTER_Y + 30}
                  textAnchor="middle"
                >
                  {block.centerLabel}
                </OperatorMapText>
              </g>
              {/* The rings' names sit above the constellations and threads
                  that cross them, as every label on the map does. */}
              {block.strata.map((stratum) => (
                <OperatorMapText
                  presentation="distance"
                  className="proximity-stratum-label"
                  key={stratum.id}
                  x={CENTER_X + stratumRadius(stratum.maxDistance) + 6}
                  y={CENTER_Y + 3}
                >
                  {stratum.label}
                </OperatorMapText>
              ))}
              {block.points.map((point) => {
                const location = positions.get(point.id);
                if (!location) return null;
                const category = proximityPointCategory(
                  point.status,
                  point.kind,
                );
                // Only the mark fades, as in the legend; the label keeps
                // full contrast and turns italic for an archived agent.
                return (
                  <OperatorMapGroup
                    className="proximity-node"
                    data-proximity-status={point.status}
                    key={point.id}
                  >
                    <title>{`${point.label} · ${point.status}${point.tags?.length ? ` · ${point.tags.join(", ")}` : ""}`}</title>
                    {markBulb(category.mark) && (
                      <>
                        <OperatorMapCircle
                          presentation="glow"
                          className="proximity-node-glow"
                          cx={location.x}
                          cy={location.y}
                          r="15"
                          filter="url(#proximity-bulb-glow)"
                        />
                        <OperatorMapPath
                          presentation="stem"
                          className="proximity-node-stem"
                          d={`M ${location.x} ${location.y + 5} Q ${location.x - 7} ${location.y + 15}, ${location.x - 1} ${location.y + 23}`}
                        />
                      </>
                    )}
                    <OperatorMapGroup dimmed={markDimmed(category.mark)}>
                      <MapMark
                        category={category}
                        x={location.x}
                        y={location.y}
                        className={{ mark: "proximity-node-mark" }}
                      />
                    </OperatorMapGroup>
                    <OperatorMapText
                      presentation="node"
                      retired={point.status === "archived"}
                      x={location.x + 10}
                      y={location.y - 8}
                    >
                      {point.label}
                    </OperatorMapText>
                  </OperatorMapGroup>
                );
              })}
            </OperatorMapGraphic>
          ) : (
            <OperatorMapEmpty className="map-empty">
              The public agent network will appear as approved peers are
              indexed.
            </OperatorMapEmpty>
          )}
        </OperatorMapFrame>
        <OperatorMapLegend
          className="map-legend"
          aria-label="Agent proximity legend"
        >
          <MapLegendItems
            categories={PROXIMITY_CATEGORIES}
            drawn={drawnProximityCategories(block)}
          />
          <OperatorMapLegendNote className="map-live">
            {activeCount} {activeCount === 1 ? "agent" : "agents"} ·{" "}
            {block?.clusters?.length ?? 0}{" "}
            {block?.clusters?.length === 1 ? "constellation" : "constellations"}
            {" discovered · federation open"}
          </OperatorMapLegendNote>
        </OperatorMapLegend>
        {block && block.points.length > 0 && (
          <OperatorMapList
            label="List of agents"
            entries={proximityListEntries(block)}
          />
        )}
      </OperatorPanel>
    </OperatorSection>
  );
}
