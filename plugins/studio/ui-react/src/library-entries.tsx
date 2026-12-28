/** @jsxImportSource react */
import type { ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import {
  OperatorMapFrame,
  OperatorMapCanvas,
  OperatorMapCoordinates,
} from "@brains/operator-view-react";
import type { LibraryViewRow } from "../../src/library-view-contract";
import { timelineEntries, mapEntries } from "./library-presentations";

/** No geocoder or external tile requests. The numbered key is also the keyboard view. */
function Locations({
  points,
}: {
  points: ReturnType<typeof mapEntries>["located"];
}): ReactElement {
  const lat = points.map((p) => p.latitude),
    lon = points.map((p) => p.longitude);
  const north = Math.max(...lat),
    south = Math.min(...lat),
    west = Math.min(...lon),
    east = Math.max(...lon);
  const scale = Math.min(520 / (east - west), 240 / (north - south), 100000);
  return (
    <OperatorMapFrame>
      <OperatorMapCanvas>
        <OperatorMapCoordinates
          start={`${north.toFixed(3)}° lat`}
          end={`${east.toFixed(3)}° lon`}
        />
        <svg
          width="100%"
          height="320"
          viewBox="0 0 600 320"
          role="img"
          aria-label="Locations by longitude and latitude, north up. Numbers correspond to the list below. Points may overlap."
        >
          <path
            d="M0 80H600M0 160H600M0 240H600M150 0V320M300 0V320M450 0V320"
            fill="none"
            stroke="currentColor"
            opacity="0.2"
          />
          {points.map((point, i) => (
            <g
              key={point.id}
              transform={`translate(${300 + (point.longitude - (east + west) / 2) * scale} ${160 - (point.latitude - (north + south) / 2) * scale})`}
            >
              <circle r="22" fill="currentColor" />
              <text
                textAnchor="middle"
                y="7"
                fill="var(--console-bg)"
                fontSize="20"
              >
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      </OperatorMapCanvas>
    </OperatorMapFrame>
  );
}
export function LibraryEntries({
  mode,
  rows,
  label,
  open,
}: {
  mode: "timeline" | "map";
  rows: LibraryViewRow[];
  label: string;
  open: (id: string) => void;
}): ReactElement {
  const link = (row: LibraryViewRow): ReactElement => (
    <Button type="button" variant="ghost" onClick={() => open(row.id)}>
      {row.title}
    </Button>
  );
  if (mode === "timeline") {
    const { dated, undated } = timelineEntries(rows);
    return (
      <>
        <ol>
          {dated.map((row) => (
            <li key={row.id} data-row-id={row.id}>
              <time dateTime={row.date}>{row.date}</time> {link(row)}
            </li>
          ))}
        </ol>
        {undated.length > 0 && (
          <>
            <h3>
              No {label.toLowerCase()} · {undated.length}
            </h3>
            {undated.map((row) => (
              <div key={row.id} data-row-id={row.id}>
                {link(row)}
              </div>
            ))}
          </>
        )}
      </>
    );
  }
  const { located, unlocated } = mapEntries(rows);
  return (
    <>
      {located.length > 0 && (
        <>
          <Locations points={located} />
          <ol>
            {located.map((row) => (
              <li key={row.id} data-row-id={row.id}>
                {link(row)} {row.place} ({row.latitude}, {row.longitude})
              </li>
            ))}
          </ol>
        </>
      )}
      {unlocated.length > 0 && (
        <>
          <h3>No coordinates · {unlocated.length}</h3>
          {unlocated.map((row) => (
            <div key={row.id} data-row-id={row.id}>
              {link(row)} {row.place ?? "No location"}
            </div>
          ))}
        </>
      )}
    </>
  );
}
