/** @jsxImportSource react */
import { Fragment, type JSX, type ReactNode } from "react";
import { Glyph, Joint } from "./glyph";

/** Two marked passages become one editable draft. At rest the two original
 * pages are visible, with or without support for scroll timelines. */
export function Sources(): JSX.Element {
  return (
    <svg
      className="source-folding"
      aria-hidden="true"
      viewBox="0 0 340 152"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
    >
      <g transform="translate(170 78)">
        <path className="trace axis" strokeDasharray="2 5" d="M-111 0H111" />
        {[0, 1].map((i) => (
          <g className={i ? "leaf second" : "leaf"} key={i}>
            <path className="stock" d="M-30-40H12L30-22V40H-30Z" />
            <path className="lit" d="M12-40V-22H30Z" />
            <path d="M-19-19h18M-19-9H18M-19 1H15M-19 11H18M-19 21H6" />
            <path
              className="trace"
              strokeWidth={6}
              d={i ? "M-20 10H9" : "M-20 0H18"}
            />
          </g>
        ))}
        <g className="draft-sheet">
          <path className="lit" d="M-42-44H45V57H-42Z" />
          <path className="stock" d="M-51-56H13L34-35V46H-51Z" />
          <path d="M13-56V-35H34M-38 14H5M-38 25H17" />
          <g transform="translate(-19 -21) scale(.29)">
            <Joint />
          </g>
          <g transform="translate(24 13)" strokeWidth={2.5}>
            <path className="lit" d="M-11-5l22-22 7 7L-4 2l-10 3Z" />
            <path d="M-11-5l7 7M7-23l7 7" />
            <path className="trace" d="M-6-6l13-13" />
          </g>
        </g>
        <g className="between">
          <Joint />
        </g>
      </g>
    </svg>
  );
}

function Archive({ peer = false }: { peer?: boolean }): JSX.Element {
  return (
    <g transform={`translate(${peer ? 285 : 55} 77)`}>
      <g
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinejoin="round"
        fill="none"
      >
        <path
          className="stock"
          transform={`rotate(${peer ? 11 : -11})`}
          d="M-39-51H28L39-40V48H-39Z"
        />
        <path
          className="stock"
          transform={`rotate(${peer ? 5 : -5})`}
          d="M-37-47H34V51H-37Z"
        />
        <path className="stock" d="M-35-43H18L35-26V54H-35Z" />
        <path className={peer ? "corner" : "lit"} d="M18-43V-26H35Z" />
        <path d="M-23 20H23M-23 29H18M-23 38H6" />
        <path
          className={peer ? "trace" : "highlight"}
          strokeWidth={6}
          d={peer ? "M-23 29H7" : "M-23 20H19"}
        />
        <path
          className="withheld"
          strokeWidth={7}
          d="M-22-14H9M-22-2H21M-22 10H12"
        />
      </g>
      <g
        className={peer ? "peer-mark" : "own-mark"}
        transform="translate(0 -8) scale(.48)"
      >
        <Joint />
      </g>
      {peer && (
        <g className="service" transform="translate(-17 -24) scale(1.45)">
          <Glyph name="answer" />
          <Glyph name="person" />
        </g>
      )}
    </g>
  );
}

interface Turn {
  label: string;
  kind: "question" | "reply" | "private";
  illustration: "staff" | "inbox" | undefined;
  signal: string;
  passage: ReactNode;
}

/** The message moves behind the stationary pages, never the other way round.
 * The symbols are decorative; each full passage labels its native control. */
export function Exchange({
  title,
  sender,
  recipient,
  turns,
}: {
  title: string;
  sender: string;
  recipient: string;
  turns: Turn[];
}): JSX.Element {
  return (
    <fieldset className="exchange" id="exchange" aria-label={title}>
      <div className="relay" aria-hidden="true">
        <svg viewBox="0 0 340 145">
          <g className="trace" fill="none" strokeWidth={2}>
            <path strokeDasharray="3 4" d="M103 70 Q170 24 237 70" />
            <path className="tip" d="M231 58l7 12 -14 2" />
          </g>
          {turns.map(
            ({ kind, signal }, i) =>
              kind !== "private" && (
                <g className={`packet packet-${i}`} key={i}>
                  <path className="lit" d="M-19-15H19V10H6L-3 18V10H-19Z" />
                  <text textAnchor="middle" y={4}>
                    {signal || (kind === "question" ? "?" : "…")}
                  </text>
                </g>
              ),
          )}
          <Archive />
          <Archive peer />
          <path
            className="withheld"
            stroke="currentColor"
            strokeWidth={3}
            fill="none"
            d="M101 34h7a9 9 0 0 1 9 9v53a9 9 0 0 1-9 9h-7M239 34h-7a9 9 0 0 0-9 9v53a9 9 0 0 0 9 9h7"
          />
        </svg>
        {sender && recipient && (
          <div className="participants">
            <span>{sender}</span>
            <span>{recipient}</span>
          </div>
        )}
      </div>
      {turns.map(({ label, kind, illustration, passage }, i) => {
        const id = `message-${i}`;
        return (
          <Fragment key={id}>
            <input
              id={id}
              type="radio"
              name="message"
              className={kind}
              data-service={illustration}
              defaultChecked={i === 0}
              aria-controls={`${id}-body`}
              aria-describedby={`${id}-body`}
            />
            <label htmlFor={id}>{label}</label>
            <div id={`${id}-body`} className="passage">
              {passage}
            </div>
          </Fragment>
        );
      })}
    </fieldset>
  );
}
