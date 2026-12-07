/** @jsxImportSource react */
import type { JSX } from "react";
import {
  mapLabelStyles,
  operatorViewStylexCSS,
} from "@rizom/brain-ui/internal";
import type { ProximityMapData } from "../lib/proximity-map-schema";
import { ProximityAgentList, ProximityMap } from "../widgets/proximity-map";

const SITE_STYLES = `
.agent-proximity-site {
  --console-accent: var(--color-accent, var(--color-brand, #92400e));
  --console-secondary: var(--color-secondary, #7653a6);
  --console-bg-deep: var(--color-bg-subtle, #eee7d9);
  --console-card: var(--color-bg, #f6f0e5);
  --console-text: var(--color-text, #211d18);
  --console-text-dim: var(--color-text-muted, #5f584e);
  /* Text, not a rule: readable, as the console's muted and faint text are. */
  --console-text-muted: var(--color-text-light, #5f584e);
  --console-text-faint: var(--color-text-light, #5f584e);
  --console-secondary-text: var(--color-secondary-text, var(--console-secondary));
  --console-rule: color-mix(in srgb, var(--color-text, #211d18) 12%, transparent);
  --console-rule-strong: color-mix(in srgb, var(--color-text, #211d18) 24%, transparent);
  /* The list of agents uses the console's disclosure and list styles. */
  --console-rule-accent: color-mix(in srgb, var(--console-accent) 48%, transparent);
  --console-accent-text: color-mix(in srgb, var(--console-accent) 65%, var(--console-text));
  --console-accent-soft: color-mix(in srgb, var(--console-accent) 12%, transparent);
  --console-ui: var(--font-body, system-ui, sans-serif);
  --console-warn: var(--color-status-warning-text, var(--color-accent, #92400e));
  --console-display: var(--font-display, var(--font-heading, Georgia, serif));
  --console-mono: var(--font-mono, ui-monospace, monospace);
  /* Full-bleed on the page background — no card fill, so left-edge page
     motifs (the mycelium rail) stay visible beside the hero. Horizontal
     padding tracks the standard section gutter (px-6 / md:px-10 / xl:px-20). */
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 100%;
  padding: clamp(2.5rem, 6vw, 4.25rem) 1.5rem clamp(1.75rem, 4vw, 2.5rem);
  background: radial-gradient(circle at 76% 44%, color-mix(in srgb, var(--console-secondary) 8%, transparent), transparent 34%);
  color: var(--console-text);
}
@media (min-width: 768px) {
  .agent-proximity-site { padding-left: 2.5rem; padding-right: 2.5rem; }
}
@media (min-width: 1280px) {
  .agent-proximity-site { padding-left: 5rem; padding-right: 5rem; }
}
.agent-proximity-site__grid {
  display: grid;
  grid-template-columns: minmax(0, 10fr) minmax(0, 9fr);
  /* The one row below the map is its list of agents, set close under it. */
  column-gap: clamp(2rem, 4vw, 3.5rem);
  row-gap: 0;
  align-items: center;
}
.agent-proximity-site__copy { position: relative; z-index: 2; }
.agent-proximity-site__kicker {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0 0 1rem;
  color: var(--console-accent);
  font-family: var(--console-mono);
  font-size: 0.67rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}
.agent-proximity-site__kicker::before {
  content: "";
  width: 1.2rem;
  height: 1px;
  background: currentColor;
}
.agent-proximity-site__heading {
  max-width: 10.5em;
  margin: 0;
  color: var(--console-text);
  font-family: var(--console-display);
  font-size: clamp(2.5rem, 5.2vw, 4.6rem);
  font-weight: 435;
  font-variation-settings: "SOFT" 92, "opsz" 130;
  letter-spacing: -0.022em;
  line-height: 1;
}
.agent-proximity-site__heading em {
  color: var(--console-accent);
  font-style: italic;
  font-weight: 430;
  font-variation-settings: "SOFT" 100, "opsz" 72;
}
.agent-proximity-site__lede {
  max-width: 46ch;
  margin: 1.35rem 0 0;
  color: var(--console-text-dim);
  font-size: 1.06rem;
  line-height: 1.7;
}
.agent-proximity-site__lede b {
  color: var(--console-text);
  font-weight: 550;
}
.agent-proximity-site__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1.4rem;
  margin-top: 0.9rem;
  padding-top: 0.8rem;
  border-top: 1px solid var(--console-rule);
  color: var(--console-text-muted);
  font-family: var(--console-mono);
  font-size: 0.6rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.agent-proximity-site__foot b { color: var(--console-accent); font-weight: 600; }
.agent-proximity-site__live { opacity: 0.65; }
.agent-proximity-site__cta {
  display: inline-flex;
  align-items: center;
  margin-top: 1.9rem;
  padding: 0.72rem 1.5rem;
  border-radius: 3px;
  background: var(--console-accent);
  color: var(--console-card);
  font-size: 0.9rem;
  font-weight: 600;
  text-decoration: none;
  transition: filter 160ms ease, transform 160ms ease;
}
.agent-proximity-site__cta:hover,
.agent-proximity-site__cta:focus-visible { filter: brightness(1.08); transform: translateY(-1px); }
.agent-proximity-site__note {
  margin: 0.9rem 0 0;
  color: var(--console-text-muted);
  font-family: var(--console-mono);
  font-size: 0.65rem;
}
.agent-proximity-site__map { position: relative; min-width: 0; }
.agent-proximity-site__grid > .proximity-list { grid-column: 2; }
.agent-proximity-site .proximity-field {
  position: relative;
  min-height: 22rem;
  isolation: isolate;
}
/* The drawing sits in the pan the dashboard scrolls; the site never pans.
   It keeps to its crop around the disc: marks past the crop stay hidden,
   never drawn over the copy beside the map. */
.agent-proximity-site .proximity-pan > svg {
  display: block;
  width: 100%;
  min-height: 21rem;
}
.agent-proximity-site .proximity-hud { display: none; }
/* Every label is drawn over a halo of the page, so it reads at its own color
   wherever it falls: on a glow, a mist, a ring or a thread. The halo is set
   in ems, as it grows with the label. Labels render at the site's small text
   at every width (the map-label styles below); the sizes here are the
   fallback where CSS cannot read the drawn scale. */
.agent-proximity-site .proximity-node-label,
.agent-proximity-site .proximity-center-label,
.agent-proximity-site .proximity-strata-label,
.agent-proximity-site .proximity-cluster-label {
  font-family: var(--console-mono);
  stroke: var(--console-card);
  stroke-width: 0.34em;
  stroke-linejoin: round;
  paint-order: stroke;
}
.agent-proximity-site .proximity-node-label {
  fill: var(--console-text-dim);
  font-size: 9px;
  letter-spacing: 0.07em;
}
.agent-proximity-site .proximity-sighting .proximity-node-label { fill: var(--console-text-muted); }
.agent-proximity-site .proximity-agent[data-proximity-status="archived"] .proximity-node-label { font-style: italic; }
.agent-proximity-site .proximity-agent[data-proximity-status="archived"] > path { opacity: 0.16; }
.agent-proximity-site .proximity-center-label {
  fill: var(--console-text-dim);
  font-size: 9px;
  letter-spacing: 0.26em;
  text-anchor: middle;
  text-transform: uppercase;
}
.agent-proximity-site .proximity-strata-label {
  fill: var(--console-text-faint);
  font-size: 8px;
  letter-spacing: 0.08em;
}
.agent-proximity-site .proximity-cluster-label {
  fill: var(--console-secondary-text);
  stroke-width: 0.45em;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}
.agent-proximity-site .proximity-agent,
.agent-proximity-site .proximity-sighting,
.agent-proximity-site .proximity-cluster-weave,
.agent-proximity-site .proximity-cluster-mist {
  cursor: pointer;
  transition: opacity 180ms ease;
}
.agent-proximity-site .proximity-center-halo {
  transform-box: fill-box;
  transform-origin: center;
  animation: agentProximityBreathe 5.2s ease-in-out infinite;
}
.agent-proximity-site .proximity-bulb-glow { animation: agentProximityFlicker 4.6s ease-in-out infinite; }
.agent-proximity-site .proximity-spore { animation: agentProximitySpore 11s linear infinite; }
.agent-proximity-site .proximity-tooltip {
  position: absolute;
  z-index: 6;
  max-width: 16rem;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--console-rule-strong);
  border-radius: 0.5rem;
  background: var(--console-card);
  box-shadow: 0 1.2rem 2.5rem -1.2rem color-mix(in srgb, var(--console-text) 55%, transparent);
  color: var(--console-text-dim);
  font-family: var(--console-mono);
  font-size: 0.62rem;
  line-height: 1.55;
  letter-spacing: 0.04em;
  pointer-events: none;
}
.agent-proximity-site .proximity-tooltip-name {
  font-family: var(--font-body, system-ui, sans-serif);
  font-size: 0.8rem;
  color: var(--console-text);
}
.agent-proximity-site .proximity-tooltip-meta { color: var(--console-text-muted); }
.agent-proximity-site .proximity-tooltip-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.3rem;
}
.agent-proximity-site .proximity-tooltip-tag {
  padding: 0 0.45rem;
  border: 1px solid var(--console-rule-strong);
  border-radius: 100px;
  color: var(--console-text-dim);
  font-size: 0.56rem;
  letter-spacing: 0.08em;
  text-transform: lowercase;
}
.agent-proximity-site .proximity-field--dense .proximity-node-label,
.agent-proximity-site .proximity-field--dense .proximity-label-leader {
  opacity: 0;
  transition: opacity 160ms ease;
}
.agent-proximity-site .proximity-field--dense .proximity-agent:hover .proximity-node-label,
.agent-proximity-site .proximity-field--dense .proximity-agent:hover .proximity-label-leader {
  opacity: 1;
}
.agent-proximity-site .proximity-empty {
  display: grid;
  min-height: 18rem;
  place-content: center;
  color: var(--console-text-muted);
  text-align: center;
}
@keyframes agentProximityBreathe {
  0%, 100% { opacity: 0.55; transform: scale(1); }
  50% { opacity: 0.95; transform: scale(1.18); }
}
@keyframes agentProximityFlicker {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}
@keyframes agentProximitySpore {
  0% { opacity: 0; transform: translateY(14px); }
  18% { opacity: 0.42; }
  82% { opacity: 0.3; }
  100% { opacity: 0; transform: translateY(-26px); }
}
@keyframes proximityRippleShimmer {
  0%, 100% { filter: none; }
  2.5% { filter: brightness(2) drop-shadow(0 0 7px color-mix(in srgb, var(--console-accent) 85%, transparent)); }
  9% { filter: none; }
}
@media (max-width: 900px) {
  .agent-proximity-site__grid { grid-template-columns: 1fr; }
  .agent-proximity-site__grid > .proximity-list { grid-column: auto; }
  .agent-proximity-site__map { margin-top: clamp(2rem, 4vw, 3.5rem); }
  .agent-proximity-site__heading { max-width: 17ch; }
  .agent-proximity-site__lede { max-width: 60ch; }
  .agent-proximity-site .proximity-field { min-height: 22rem; }
  .agent-proximity-site .proximity-pan > svg { min-height: 21rem; }
}
@media (max-width: 560px) {
  .agent-proximity-site { padding: 2rem 1rem; border-radius: 0.5rem; }
  .agent-proximity-site .proximity-field { min-height: 18rem; }
  .agent-proximity-site .proximity-pan > svg { min-height: 17rem; }
}
@media (prefers-reduced-motion: reduce) {
  .agent-proximity-site .proximity-center-halo,
  .agent-proximity-site .proximity-bulb-glow,
  .agent-proximity-site .proximity-spore { animation: none; }
  /* SMIL motion can't be paused from CSS — hide the animated dots/rings. */
  .agent-proximity-site .proximity-pulse,
  .agent-proximity-site .proximity-ripple { display: none; }
  /* the shimmer delay is inlined per node, so the override needs force */
  .agent-proximity-site .proximity-agent { animation: none !important; }
}
`;

/** Shared site-map styling, including the native empty-state styles. */
export const proximityMapSiteStyles: string =
  SITE_STYLES +
  mapLabelStyles(".agent-proximity-site .proximity-pan") +
  operatorViewStylexCSS;

// Plugin defaults for the hero copy. A site overrides any of these by
// authoring the section's markdown — the content-overlay merge splices the
// authored fields onto the live map payload; absent fields fall back here.
const DEFAULT_COPY = {
  kicker: "Agent network",
  headingLead: "The rhizome grows",
  headingAccent: "beneath this brain",
  lede: "Every agent this brain has met, mapped by how close its work runs to ours — distance measured in meaning, not geography. Threads thicken where practices touch; where several lights gather, a constellation forms.",
  ctaLabel: "Meet the agents",
  ctaHref: "/agents",
} as const;

/* Authored copy marks emphasis with *asterisks* (the same convention the
   site sections use); the lede renders them as <b> so the proposition
   triad carries weight. */
function renderLede(text: string): (string | JSX.Element)[] {
  return text
    .split(/\*([^*]+)\*/g)
    .map((part, i) => (i % 2 === 1 ? <b key={part}>{part}</b> : part));
}

export function AgentProximityMapTemplate(data: ProximityMapData): JSX.Element {
  const activeCount = data.nodes.filter(
    (node) => node.status !== "archived",
  ).length;

  const kicker = data.kicker ?? DEFAULT_COPY.kicker;
  const Heading = data.headingLevel ?? "h2";
  const headingLead = data.headingLead ?? DEFAULT_COPY.headingLead;
  const headingAccent = data.headingAccent ?? DEFAULT_COPY.headingAccent;
  const lede = data.lede ?? DEFAULT_COPY.lede;
  const ctaLabel = data.ctaLabel ?? DEFAULT_COPY.ctaLabel;
  const ctaHref = data.ctaHref ?? DEFAULT_COPY.ctaHref;

  return (
    <section className="agent-proximity-site" aria-label="Agent proximity map">
      <style>{proximityMapSiteStyles}</style>
      <div className="agent-proximity-site__grid">
        <div className="agent-proximity-site__copy">
          <p className="agent-proximity-site__kicker">{kicker}</p>
          <Heading className="agent-proximity-site__heading">
            {headingLead} <em>{headingAccent}</em>
          </Heading>
          <p className="agent-proximity-site__lede">{renderLede(lede)}</p>

          <a className="agent-proximity-site__cta" href={ctaHref}>
            {ctaLabel}
          </a>
          {data.pendingCount > 0 && (
            <p className="agent-proximity-site__note">
              {data.pendingCount} pending semantic indexing
            </p>
          )}
          {data.center.kind === "centroid" && (
            <p className="agent-proximity-site__note">
              This brain's own place is still being worked out, so the map
              centres on the middle of the network.
            </p>
          )}
        </div>

        <div className="agent-proximity-site__map">
          <ProximityMap data={data} surface="site" />
          {/* Rev 10: a quiet caption attached to the map — honest counts,
              nothing more. The big-number ledger and kind legend are gone. */}
          <div
            className="agent-proximity-site__foot"
            aria-label="Network summary"
          >
            <span className="agent-proximity-site__count">
              <b>{activeCount}</b> agents · <b>{data.clusters.length}</b>{" "}
              constellations discovered
            </span>
            <span className="agent-proximity-site__live">the map is live</span>
          </div>
        </div>
        {/* A row of its own under the map, so opening it never moves the
            copy and the map, which center on each other. */}
        <ProximityAgentList data={data} />
      </div>
    </section>
  );
}
