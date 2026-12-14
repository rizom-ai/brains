/** @jsxImportSource react */
import type { JSX } from "react";
import { organism, type Organism, type OrganismSpec } from "./organism";
import { RIZOM_GLYPHS, type RizomGlyph } from "@brains/brand-rizom";

/** Two inks, no font or sprite: the same paths work in a list and in the drawing. */
export function Glyph({ name }: { name: RizomGlyph }): JSX.Element {
  const [ink, signal] = RIZOM_GLYPHS[name];
  return (
    <g data-glyph={name} fill="none" stroke="currentColor" strokeWidth={2.25}>
      <path d={ink} />
      <path className="glyph-signal" d={signal} />
    </g>
  );
}

export function Joint(): JSX.Element {
  return (
    <g className="brain-joint" fill="none" strokeWidth={7}>
      <path
        stroke="currentColor"
        d="M-3-32h-20a10 10 0 0 0-10 10V10a10 10 0 0 0 10 10h20"
      />
      <path
        className="glyph-signal"
        d="M3-20h20a10 10 0 0 1 10 10v32a10 10 0 0 1-10 10H3"
      />
    </g>
  );
}

export function ChapterIcon({ name }: { name: RizomGlyph }): JSX.Element {
  return (
    <svg
      className="chapter-icon"
      width="32"
      height="32"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <Glyph name={name} />
    </svg>
  );
}

/** Only ship these rules with the drawing that uses them. */
export function illustratedOrganism(
  spec: OrganismSpec & { styles: string },
): Organism {
  const drawing = organism(spec);
  const frame = `.figure.${spec.id}`;
  return {
    ...drawing,
    css: () => `
${frame} {
  --paper: var(--color-bg);
  --ink: var(--color-text);
  --signal: var(--color-accent);
  color: var(--ink);
  mask-image: none;
  padding: 0;
  background: var(--color-bg);
}
${frame}::before, ${frame} :is(.o-lantern, .o-glow) { display: none; }
${frame} .o-box { color: var(--ink); background: var(--paper); container-type: inline-size; }
${frame} .glyph-ground { fill: var(--paper); }
${frame} .glyph-signal { stroke: var(--signal); }
${frame} .o-thread { stroke: var(--ink); stroke-width: 2; stroke-opacity: 0.65; }
${frame} .o-flow { stroke: var(--signal); stroke-width: 5; filter: none; }
${frame} .o-name {
  font: 500 clamp(0.74rem, 2.45cqi, 0.9rem)/1.2 var(--font-body);
  color: var(--ink);
  background: var(--paper);
  text-shadow: none;
  padding-inline: 0.25em;
}
${frame} .o-name:only-child {
  width: max-content;
  max-width: 96%;
  white-space: normal;
  text-align: center;
}
@media (max-width: 60rem) and (height > 30rem), (width < 38rem) {
  .story:has(${frame}) { --strip-h: clamp(12.5rem, 31svh, 20rem); }
  ${frame} .o-box { width: min(95%, calc(var(--strip-h) - 2rem)); }
  .story:has(${frame}) .chapter:first-child {
    min-height: calc(100svh - var(--bar-height, 4.6rem) - var(--strip-h));
    padding-top: 1rem;
  }
}
${spec.styles}
${drawing.css()}`,
  };
}

/** Mask the thread ends behind the pictogram, not across its open counter. */
export function nodeIcon(name: RizomGlyph, size: number): JSX.Element {
  return (
    <g transform={`scale(${size / 24})`}>
      <circle r={14} className="glyph-ground" />
      <g transform="translate(-12 -12)">
        <Glyph name={name} />
      </g>
    </g>
  );
}
