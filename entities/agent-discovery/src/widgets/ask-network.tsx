/** @jsxImportSource react */
import type { JSX } from "react";
import { placeNetwork, type BrainKind } from "../lib/ask-network";
import {
  proximityCenterLabel,
  type ProximityMapData,
} from "../lib/proximity-map-schema";

const kinds: Record<BrainKind, string> = {
  person: "Person",
  team: "Team",
  organization: "Organization",
};

/** The Ask room's radial drawing, without a composer or a guest session. */
export function AskNetwork({ data }: { data: ProximityMapData }): JSX.Element {
  const { brains, tendrils, kin, dust } = placeNetwork(data);
  const byId = new Map(brains.map((brain) => [brain.id, brain]));
  const count = brains.filter((brain) => brain.status === "approved").length;
  const pending = brains.length - count;
  const center = proximityCenterLabel(data.center);
  return (
    <div className="ask-network" data-ask-network="">
      <div className="net-copy">
        <h3>
          <span className="proximity-count-number">{count}</span> connected{" "}
          {count === 1 ? "Brain" : "Brains"}
        </h3>
        {brains.length > 0 ? (
          <>
            <p>
              {data.center.kind === "identity"
                ? "The closer a Brain sits to the centre, the more its work resembles this Brain’s."
                : "The centre is the middle of the network, not this Brain."}
            </p>
            {pending > 0 && (
              <p>{pending} pending review. Hollow marks aren’t connections.</p>
            )}
            <div className="net-key">
              {Object.entries(kinds)
                .filter(([kind]) => brains.some((b) => b.kind === kind))
                .map(([kind, label]) => (
                  <span key={kind} data-kind={kind}>
                    <i aria-hidden="true" />
                    {label}
                  </span>
                ))}
            </div>
            <div className="net-reading" aria-live="polite">
              <strong>Explore a Brain</strong>
              <p>Choose a mark to see its name, status and public tags.</p>
              <a hidden>Read profile →</a>
            </div>
          </>
        ) : (
          <p>No public Brains are mapped yet.</p>
        )}
        {data.pendingCount > 0 && (
          <p>{data.pendingCount} awaiting placement.</p>
        )}
      </div>
      {brains.length > 0 && (
        <div className="net-art">
          <svg
            className="net-svg"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <g className="net-habitat">
              {dust.map(({ x, y, r }, i) => (
                <circle key={i} cx={x} cy={y} r={r} />
              ))}
              {kin.map(({ from, to }, i) => {
                const a = byId.get(from),
                  b = byId.get(to);
                return (
                  a &&
                  b && (
                    <path
                      key={i}
                      d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 4} ${b.x} ${b.y}`}
                    />
                  )
                );
              })}
            </g>
            {tendrils.map(({ id, route }) => (
              <g
                key={id}
                className="net-reply"
                data-route={id}
                data-status={byId.get(id)?.status}
              >
                <path className="net-thread" d={route} pathLength="1" />
              </g>
            ))}
          </svg>
          <div className="net-origin" role="img" aria-label={center} />
          {brains.map((brain) => {
            const status =
              brain.status === "approved" ? "Approved" : "Pending review";
            return (
              <button
                type="button"
                key={brain.id}
                className="net-mark"
                data-proximity-node={brain.id}
                data-status={brain.status}
                data-kind={brain.kind}
                data-description={[status, kinds[brain.kind], brain.topics]
                  .filter(Boolean)
                  .join(" · ")}
                aria-pressed="false"
                aria-label={`${brain.name} · ${status}`}
                style={{ left: `${brain.x}%`, top: `${brain.y}%` }}
              >
                <i aria-hidden="true" />
                <span className="net-name" data-align={brain.align}>
                  {brain.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
