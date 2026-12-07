/** @jsxImportSource react */
import type { JSX } from "react";
import type { ProximityMapNode } from "../lib/proximity-map-schema";

type ProximityMapNodeKind = ProximityMapNode["kind"];

/**
 * What the proximity map draws, by category. The map and its legend both
 * draw through the mark components below, so each legend entry shows exactly
 * the marks the map draws for that category.
 */
export type ProximityMapCategoryId =
  ProximityMapNodeKind | "pending" | "archived" | "sighting" | "constellation";

export interface ProximityMapCategory {
  id: ProximityMapCategoryId;
  label: string;
}

export const PROXIMITY_MAP_CATEGORIES: readonly ProximityMapCategory[] = [
  { id: "person", label: "person" },
  { id: "team", label: "team" },
  { id: "organization", label: "organization" },
  { id: "pending", label: "pending review" },
  { id: "archived", label: "archived trace" },
  { id: "sighting", label: "second-order sighting" },
  { id: "constellation", label: "constellation" },
];

/** Archived agents leave a trace; pending ones a dashed outline; the rest light by kind. */
export function proximityNodeCategory(
  node: Pick<ProximityMapNode, "kind" | "status">,
): ProximityMapCategoryId {
  if (node.status === "archived") return "archived";
  if (node.status === "discovered") return "pending";
  return node.kind;
}

/** How many bulbs a kind lights, where, and how large. */
const ARRANGEMENTS: Readonly<
  Record<
    ProximityMapNodeKind,
    { angles: readonly number[]; orbit: number; radius: number }
  >
> = {
  person: { angles: [0], orbit: 0, radius: 3.4 },
  team: { angles: [90, 210, 330], orbit: 4.6, radius: 2.1 },
  organization: { angles: [18, 90, 162, 234, 306], orbit: 6.4, radius: 1.7 },
};

/** One agent: its kind's arrangement of bulbs, lit, pending or a trace. */
export function AgentMark({
  node,
  x,
  y,
  blurRef,
}: {
  node: Pick<ProximityMapNode, "kind" | "status">;
  x: number;
  y: number;
  blurRef: string;
}): JSX.Element {
  const category = proximityNodeCategory(node);
  if (category === "archived") {
    return (
      <circle
        className="proximity-archived-remnant"
        data-proximity-mark={category}
        cx={x}
        cy={y}
        r="1.4"
        fill="var(--console-text-faint)"
        opacity="0.18"
      />
    );
  }
  const { angles, orbit, radius } = ARRANGEMENTS[node.kind];
  return (
    <g>
      {angles.map((angle) => {
        const radians = (angle * Math.PI) / 180;
        const bulbX = x + Math.cos(radians) * orbit;
        const bulbY = y - Math.sin(radians) * orbit;
        return category === "pending" ? (
          <circle
            key={angle}
            data-proximity-mark={category}
            cx={bulbX}
            cy={bulbY}
            r={radius + 0.8}
            fill="none"
            stroke="var(--console-warn)"
            strokeWidth="1.1"
            strokeDasharray="2.4 2"
          />
        ) : (
          <g key={angle}>
            <circle
              className="proximity-bulb-glow"
              data-proximity-mark={category}
              cx={bulbX}
              cy={bulbY}
              r={radius * 3.2}
              fill="var(--console-accent)"
              opacity="0.13"
              filter={blurRef}
            />
            <circle
              data-proximity-mark={category}
              cx={bulbX}
              cy={bulbY}
              r={radius}
              fill="var(--console-accent)"
            />
            <circle
              data-proximity-mark={category}
              cx={bulbX}
              cy={bulbY}
              r={radius * 0.42}
              fill="var(--console-text)"
              opacity="0.9"
            />
          </g>
        );
      })}
    </g>
  );
}

/** A second-order sighting: hearsay at half light. */
export function SightingMark({
  x,
  y,
  blurRef,
}: {
  x: number;
  y: number;
  blurRef: string;
}): JSX.Element {
  return (
    <>
      <circle
        data-proximity-mark="sighting"
        cx={x}
        cy={y}
        r="7.8"
        fill="var(--console-accent)"
        opacity="0.07"
        filter={blurRef}
      />
      <circle
        data-proximity-mark="sighting"
        cx={x}
        cy={y}
        r="3"
        fill="var(--console-accent)"
        opacity="0.5"
      />
    </>
  );
}

/** A constellation's mist, under the threads its members weave. */
export function ConstellationMist({
  x,
  y,
  radius,
  mistRef,
}: {
  x: number;
  y: number;
  radius: number;
  mistRef: string;
}): JSX.Element {
  return (
    <circle
      className="proximity-cluster-mist"
      data-proximity-mark="constellation"
      cx={x}
      cy={y}
      r={radius}
      fill={mistRef}
    />
  );
}

/** One thread between two members of a constellation. */
export function ConstellationThread({
  path,
  blurRef,
}: {
  path: string;
  blurRef: string;
}): JSX.Element {
  return (
    <g>
      <path
        data-proximity-mark="constellation"
        d={path}
        fill="none"
        stroke="var(--console-secondary)"
        strokeOpacity="0.22"
        strokeWidth="2.6"
        filter={blurRef}
      />
      <path
        data-proximity-mark="constellation"
        d={path}
        fill="none"
        stroke="var(--console-secondary)"
        strokeOpacity="0.5"
        strokeWidth="0.9"
      />
    </g>
  );
}

/** The marks for one legend entry, centered on the origin. */
function LegendMarks({
  category,
  blurRef,
  mistRef,
}: {
  category: ProximityMapCategoryId;
  blurRef: string;
  mistRef: string;
}): JSX.Element {
  switch (category) {
    case "person":
    case "team":
    case "organization":
      return (
        <AgentMark
          node={{ kind: category, status: "approved" }}
          x={0}
          y={0}
          blurRef={blurRef}
        />
      );
    case "pending":
      return (
        <AgentMark
          node={{ kind: "person", status: "discovered" }}
          x={0}
          y={0}
          blurRef={blurRef}
        />
      );
    case "archived":
      return (
        <AgentMark
          node={{ kind: "person", status: "archived" }}
          x={0}
          y={0}
          blurRef={blurRef}
        />
      );
    case "sighting":
      return <SightingMark x={0} y={0} blurRef={blurRef} />;
    case "constellation":
      return (
        <>
          <ConstellationMist x={0} y={0} radius={8} mistRef={mistRef} />
          <ConstellationThread path="M -6 3 Q 0 -5, 6 2" blurRef={blurRef} />
        </>
      );
  }
}

/** The map's key: each category's own marks, then its name as text. */
export function ProximityLegend({
  blurRef,
  mistRef,
}: {
  blurRef: string;
  mistRef: string;
}): JSX.Element {
  return (
    <div className="proximity-legend" role="group" aria-label="Map key">
      {PROXIMITY_MAP_CATEGORIES.map((category) => (
        <span key={category.id} data-proximity-legend={category.id}>
          <svg viewBox="-9 -9 18 18" aria-hidden="true" focusable="false">
            <LegendMarks
              category={category.id}
              blurRef={blurRef}
              mistRef={mistRef}
            />
          </svg>
          {category.label}
        </span>
      ))}
    </div>
  );
}
