import type { CSSProperties, JSX } from "react";

/**
 * What counts as a phone: a narrow screen, or a touch screen. A phone pictures
 * a paperstage by its poster and never loads a live page to preview it: a page
 * at a screen's size, scaled down, holds a full stage's layers at the phone's
 * pixel density, and a few of them closed the tab on an iPhone.
 */
export const PHONE_QUERY = "(max-width: 700px), (pointer: coarse)";

interface PosterColors {
  paper: string;
  lamp: string;
  edge: string;
  ink: string;
  accent: string;
}

// Each built-in stage's paper, lamp, edge, ink and accent, as the paperstage
// stylesheet sets them in daylight.
const PAPER: PosterColors = {
  paper: "#f1e3c6",
  lamp: "#fff7e6",
  edge: "#d8bd8e",
  ink: "#1d1611",
  accent: "#a8281e",
};

const STAGES: Record<string, PosterColors> = {
  paper: PAPER,
  theatre: {
    paper: "#f5ecdb",
    lamp: "#fff8ea",
    edge: "#e6d4b2",
    ink: "#1f1b3d",
    accent: "#e2553a",
  },
  riso: {
    paper: "#f4f0e6",
    lamp: "#fffdf6",
    edge: "#e9e2d2",
    ink: "#23356b",
    accent: "#ff48b0",
  },
  dusk: {
    paper: "#1a2148",
    lamp: "#3c3f7a",
    edge: "#0b0f2a",
    ink: "#f7ecd6",
    accent: "#f1c375",
  },
  night: {
    paper: "#2b2118",
    lamp: "#5a3f22",
    edge: "#17110b",
    ink: "#f3e6cc",
    accent: "#e2763c",
  },
  grocer: {
    paper: "#c8a173",
    lamp: "#d8b688",
    edge: "#a7804f",
    ink: "#1e1915",
    accent: "#c8362a",
  },
  noir: {
    paper: "#17161a",
    lamp: "#4a463d",
    edge: "#0c0b0d",
    ink: "#efe8d6",
    accent: "#d23b3b",
  },
  cyanotype: {
    paper: "#1c4a86",
    lamp: "#2a63a8",
    edge: "#123766",
    ink: "#f4f7fb",
    accent: "#ffe7a3",
  },
  flat: {
    paper: "#fbfaf6",
    lamp: "#fbfaf6",
    edge: "#fbfaf6",
    ink: "#18132a",
    accent: "#b8410c",
  },
  site: {
    paper: "var(--color-bg, #f2eee8)",
    lamp: "color-mix(in srgb, var(--color-bg, #f2eee8) 80%, white)",
    edge: "color-mix(in srgb, var(--color-bg, #f2eee8) 88%, black)",
    ink: "var(--color-text, #1a1625)",
    accent: "var(--color-brand, #e87722)",
  },
};

/** A poster's rules: a lamp-lit sheet of the stage's paper with the title on it. */
export const PAPERSTAGE_POSTER_CSS = `
.ps-poster { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 0.6em; padding: 8% 10%; box-sizing: border-box; overflow: hidden; text-align: center; container-type: inline-size;
  background: radial-gradient(ellipse 75% 65% at 50% 42%, var(--pp-lamp) 0%, var(--pp-paper) 58%, var(--pp-edge) 100%);
  color: var(--pp-ink); font-family: var(--font-heading, Georgia, serif); }
.ps-poster__title { display: block; max-width: 100%; font-size: clamp(0.85rem, 6.5cqi, 1.9rem); line-height: 1.1;
  font-weight: 600; overflow-wrap: anywhere; }
.ps-poster__rule { display: block; width: 2.2em; height: 0.18em; border-radius: 0.1em; background: var(--pp-accent); }
`;

/**
 * A paperstage's poster: its opening, drawn light, as its title on its stage's
 * paper. No frame, picture, filter or script: a phone draws it at no cost.
 * A stage the format does not ship plays on paper.
 */
export function PaperstagePoster({
  title,
  stage,
}: {
  title: string;
  stage?: string | null | undefined;
}): JSX.Element {
  const found = stage ? STAGES[stage] : undefined;
  const name = found && stage ? stage : "paper";
  const colors = found ?? PAPER;
  const style: CSSProperties & Record<`--${string}`, string> = {
    "--pp-paper": colors.paper,
    "--pp-lamp": colors.lamp,
    "--pp-edge": colors.edge,
    "--pp-ink": colors.ink,
    "--pp-accent": colors.accent,
  };
  return (
    <span className="ps-poster" data-stage={name} style={style}>
      <span className="ps-poster__title">{title}</span>
      <span className="ps-poster__rule" />
    </span>
  );
}
