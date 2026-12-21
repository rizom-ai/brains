/** @jsxImportSource react */
import type { JSX } from "react";
import {
  atlasLeft,
  atlasTop,
  buildAtlasTerrain,
} from "@brains/site-atlas/terrain";
import { OperatorSection, OperatorMapEmpty } from "@brains/operator-view-react";
import type { CartesianMapBlock } from "./public-card-data";
import {
  KNOWLEDGE_CATEGORIES,
  KNOWLEDGE_ZONE,
  knowledgePointCategory,
  MapLegendItems,
  MapMark,
} from "./map-marks";
import { layoutMapLabels } from "./map-label-layout";

const WIDTH = 820;
const HEIGHT = 480;
const INDEX_TERRITORIES = 8;
const LABELED_TERRITORIES = 7;
type CartesianZone = CartesianMapBlock["zones"][number];

export function sortTerritories(
  zones: readonly CartesianZone[],
): CartesianZone[] {
  return [...zones].sort(
    (a, b) =>
      b.memberIds.length - a.memberIds.length || a.label.localeCompare(b.label),
  );
}

/** Use the same inset projection for the contour field and every mark on it. */
function position(point: { x: number; y: number }): { x: number; y: number } {
  return {
    x: (atlasLeft(point.x) * WIDTH) / 100,
    y: (atlasTop(point.y) * HEIGHT) / 100,
  };
}

function Terrain({
  block,
  zones,
}: {
  block: CartesianMapBlock;
  zones: CartesianZone[];
}): JSX.Element {
  const contours = buildAtlasTerrain({
    fitPeak: true,
    items: block.points,
    zones: zones.map((zone) => ({
      x: zone.x,
      y: zone.y,
      members: zone.memberIds.length,
    })),
  });
  const labels = layoutMapLabels(
    zones.slice(0, LABELED_TERRITORIES).map((zone) => {
      const { x, y } = position(zone);
      return {
        id: zone.id,
        label: zone.label,
        count: zone.memberIds.length,
        x,
        y: y - 21,
      };
    }),
    WIDTH,
    HEIGHT,
  );
  return (
    <div className="knowledge-map-canvas">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-labelledby="knowledge-map-title knowledge-map-description"
      >
        <title id="knowledge-map-title">{block.label}</title>
        <desc id="knowledge-map-description">{block.description}</desc>
        <g
          className="atlas-terrain"
          transform={`scale(${WIDTH / 100} ${HEIGHT / 100})`}
          aria-hidden="true"
        >
          {contours.map((ring) => (
            <path
              key={ring.step}
              d={ring.d}
              strokeOpacity={ring.opacity}
              strokeWidth={ring.index ? 1.2 : 0.7}
              vectorEffect="non-scaling-stroke"
              style={{ animationDelay: `${-ring.step * 2.3}s` }}
            />
          ))}
        </g>
        {block.points.map((point) => (
          <g
            key={point.id}
            className="knowledge-point"
            data-member-of={point.zoneId}
          >
            <title>{`${point.label} · ${point.category}`}</title>
            <MapMark
              category={knowledgePointCategory(point.category)}
              {...position(point)}
              className={{ mark: "knowledge-point-mark" }}
            />
          </g>
        ))}
        {zones.map((zone, rank) => {
          const label = labels.get(zone.id);
          return (
            <g
              key={zone.id}
              className="knowledge-zone"
              data-knowledge-zone={zone.id}
              data-map-active={rank === 0}
            >
              <title>{zone.label}</title>
              <MapMark
                category={KNOWLEDGE_ZONE}
                {...position(zone)}
                className={{
                  mark: "knowledge-zone-ring",
                  anchor: "knowledge-zone-anchor",
                }}
              />
              {label && (
                <text
                  className="knowledge-zone-label"
                  data-knowledge-label={zone.id}
                  data-label-truncated={label.text !== label.fullText}
                  x={label.x}
                  y={label.y}
                  textAnchor="middle"
                >
                  <title>{label.fullText}</title>
                  {label.text}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function KnowledgeMapPanel({
  block,
  entityTotal,
  featuredZone,
}: {
  block: CartesianMapBlock | undefined;
  entityTotal: number;
  featuredZone?: string | undefined;
}): JSX.Element {
  const zones = sortTerritories(block?.zones ?? []);
  const indexed = zones.slice(0, INDEX_TERRITORIES);
  const drawn = new Set<string>(
    block?.points.map((point) => knowledgePointCategory(point.category).id),
  );
  if (zones.length) drawn.add(KNOWLEDGE_ZONE.id);
  return (
    <OperatorSection
      id="knowledge"
      data-card-map="knowledge"
      aria-labelledby="knowledge-heading"
    >
      <h2 className="brain-heading" id="knowledge-heading">
        Knowledge
      </h2>
      <div
        className="knowledge-map-field map-field public-atlas"
        data-knowledge-atlas
        data-featured-zone={featuredZone}
      >
        {block ? (
          <>
            <div className="atlas-sheet">
              <Terrain block={block} zones={zones} />
              <div
                role="group"
                className="map-legend atlas-key"
                aria-label="Knowledge map legend"
              >
                <MapLegendItems
                  categories={KNOWLEDGE_CATEGORIES}
                  drawn={drawn}
                />
              </div>
            </div>
            <div className="atlas-copy">
              <dl
                className="knowledge-atlas-summary atlas-stats"
                aria-label="Knowledge map summary"
              >
                <div>
                  <dt>of {entityTotal} public entries mapped</dt>
                  <dd>
                    <strong>{block.points.length}</strong>
                  </dd>
                </div>
                <div>
                  <dt>{zones.length === 1 ? "topic" : "topics"}</dt>
                  <dd>
                    <strong>{zones.length}</strong>
                  </dd>
                </div>
              </dl>
              <div className="atlas-selection" aria-live="polite">
                <a data-selected-topic="" className="brain-quote" hidden />
                <p data-selected-description="" />
              </div>
              {indexed.length > 0 && (
                <details>
                  <summary>Highlight a topic on the map</summary>
                  <aside
                    className="atlas-topics"
                    data-map-index=""
                    aria-label="Largest topics by number of entries"
                  >
                    <ol>
                      {indexed.map((zone, index) => (
                        <li key={zone.id}>
                          <button
                            type="button"
                            data-knowledge-zone-ref={zone.id}
                            aria-pressed={index === 0}
                            title={zone.label}
                          >
                            <strong>{zone.label}</strong>
                            <span>{zone.memberIds.length}</span>
                          </button>
                        </li>
                      ))}
                    </ol>
                    {zones.length > indexed.length && (
                      <p data-map-index-remainder="">
                        <a href="#topics">
                          + {zones.length - indexed.length} more topics
                        </a>
                      </p>
                    )}
                    <p data-map-index-note="">
                      Choose a topic to highlight its entries.
                    </p>
                  </aside>
                </details>
              )}
            </div>
          </>
        ) : (
          <OperatorMapEmpty className="map-empty">
            The map fills in as this brain's public topics are indexed.
          </OperatorMapEmpty>
        )}
      </div>
    </OperatorSection>
  );
}
