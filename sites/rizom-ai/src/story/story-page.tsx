/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import { ASK_ROOM_ATTRIBUTE } from "@brains/contracts";
import type { StorySequence } from "./organism";

/**
 * Chapters share a reading thread. A continuous story stages one drawing
 * beside them. For inline artwork the story itself carries the stage.
 */

export interface StoryFigure {
  className: string;
  organism: StorySequence;
}

// The live rail's root, one slow S every half screen, and its two twigs.
const RAIL_ROOT =
  "M34,0 C22,120 44,200 32,330 C22,440 46,520 34,650 C26,760 44,840 34,1000";
const RAIL_TWIGS = [
  "M33,255 C16,272 12,300 4,312",
  "M35,720 C18,740 14,770 6,784",
];

export function ReadingThread(): JSX.Element {
  return (
    <nav className="rail" aria-label="On this page">
      <svg
        className="rail__svg"
        viewBox="0 0 70 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path className="rail__root" d={RAIL_ROOT} />
        <path className="rail__fill" d={RAIL_ROOT} pathLength={1} />
        <g className="rail__twigs">
          {RAIL_TWIGS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <circle className="rail__spark" r={2.6} />
      </svg>
      <ol className="rail__nodes" />
    </nav>
  );
}

export function StoryPage({
  figure,
  children,
}: {
  /** Null for the Ask room, which manages its own network. */
  figure: StoryFigure | null;
  children: ReactNode;
}): JSX.Element {
  const inline = figure && !figure.organism.svg;
  const stages = figure && {
    "data-stage": 0,
    "data-stages": figure.organism.stageCount,
  };
  return (
    <>
      <link rel="stylesheet" href="/styles/story.css" precedence="page" />
      <ReadingThread />
      <div
        className={
          !figure
            ? "story story--room"
            : inline
              ? `story ${figure.className}`
              : "story"
        }
        {...(inline && stages)}
        {...{ [ASK_ROOM_ATTRIBUTE]: "" }}
      >
        <div className="chapters">{children}</div>
        {figure?.organism.svg && (
          <div className="figure-track">
            <figure
              className={`figure ${figure.className}`}
              {...stages}
              aria-hidden="true"
            >
              {figure.organism.svg()}
            </figure>
          </div>
        )}
      </div>
    </>
  );
}
