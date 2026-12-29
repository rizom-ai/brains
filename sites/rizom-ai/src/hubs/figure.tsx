/** @jsxImportSource react */
import type { JSX } from "react";
import { RIZOM_GLYPHS, type RizomGlyph } from "@brains/brand-rizom";
import { Frame, type PlateWords } from "../method/network";

export interface HubWords extends PlateWords {
  question: string;
  answer: string;
  staff: string;
  away: string;
}

// A floor of nine places: eight members around the staff desk.
const X = [120, 340, 560] as const;
const Y = [95, 260, 425] as const;
const DESK = { x: X[1], y: Y[1] };
const ASKS = { x: X[0], y: Y[1] };
const REPLIES = { x: X[2], y: Y[1] };
const MEMBERS = Y.flatMap((y) => X.map((x) => ({ x, y }))).filter(
  ({ x, y }) => x !== DESK.x || y !== DESK.y,
);
/** A pictogram's scale on the plate, and the clear space around one. */
const SCALE = 2.4;
const CLEAR = 40;
const LANE = DESK.y - 84;

const INBOUND = `M${ASKS.x + CLEAR},${DESK.y} H${DESK.x - CLEAR}`;
const OUTBOUND = `M${DESK.x + CLEAR},${DESK.y} H${REPLIES.x - CLEAR}`;
// Over the desk, not through it.
const DIRECT = [
  `M${ASKS.x},${ASKS.y - CLEAR} V${LANE + 22}`,
  `Q${ASKS.x},${LANE} ${ASKS.x + 22},${LANE} H${REPLIES.x - 22}`,
  `Q${REPLIES.x},${LANE} ${REPLIES.x},${LANE + 22} V${REPLIES.y - CLEAR}`,
].join(" ");
/** Neighbor to neighbor along the floor's edge, never across the desk. */
const WEB = [
  ...[Y[0], Y[2]].flatMap((y) => [
    `M${X[0] + CLEAR},${y} L${X[1] - CLEAR},${y}`,
    `M${X[1] + CLEAR},${y} L${X[2] - CLEAR},${y}`,
  ]),
  ...[X[0], X[2]].map((x) => `M${x},${Y[1] + CLEAR} L${x},${Y[2] - CLEAR}`),
];

function spoke({ x, y }: { x: number; y: number }): string {
  const length = Math.hypot(DESK.x - x, DESK.y - y);
  const ux = (DESK.x - x) / length;
  const uy = (DESK.y - y) / length;
  const from = [x + ux * CLEAR, y + uy * CLEAR].map(Math.round);
  const to = [DESK.x - ux * CLEAR, DESK.y - uy * CLEAR].map(Math.round);
  return `M${from} L${to}`;
}

function Mark({
  name,
  at,
  state,
}: {
  name: RizomGlyph;
  at: { x: number; y: number };
  state?: "on" | "away";
}): JSX.Element {
  const [ink, signal] = RIZOM_GLYPHS[name];
  const half = 12 * SCALE;
  return (
    <g
      className={state ? `glyph ${state}` : "glyph"}
      transform={`translate(${at.x - half} ${at.y - half}) scale(${SCALE})`}
    >
      <path className="glyph-ink" d={ink} />
      <path className="glyph-signal" d={signal} />
    </g>
  );
}

function Journey({ d, delay }: { d: string; delay: number }): JSX.Element {
  return (
    <>
      <path className="route" d={d} />
      <rect
        className="signal"
        x={-6.5}
        y={-6.5}
        width={13}
        height={13}
        style={{ offsetPath: `path("${d}")`, animationDelay: `${delay}ms` }}
      />
    </>
  );
}

function Label({
  at,
  children,
}: {
  at: { x: number; y: number };
  children: string;
}): JSX.Element {
  return (
    <text className="annotation" x={at.x} y={at.y + 62}>
      {children}
    </text>
  );
}

/**
 * A hub in four views: members around a staff desk; every introduction runs
 * through the staff; the person is away and questions queue; after one
 * introduction two members ask each other directly.
 */
export function HubPlate({ words }: { words: HubWords }): JSX.Element {
  const [floor, through, empty, direct] = words.captions;
  return (
    <Frame words={words}>
      <g className="threads hub-floor">
        <path className="hub-frame" d="M40,318 V62 Q40,38 64,38 H430" />
        <path className="hub-frame" d="M640,202 V458 Q640,482 616,482 H250" />
        {MEMBERS.map((member) => (
          <path
            key={`${member.x}-${member.y}`}
            className="dotted"
            d={spoke(member)}
          />
        ))}
      </g>
      <g>
        {MEMBERS.map((member) => (
          <Mark key={`${member.x}-${member.y}`} name="brain" at={member} />
        ))}
        <Mark name="person" at={DESK} />
      </g>
      <g data-view={floor} className="active">
        <Label at={DESK}>{words.staff}</Label>
      </g>
      <g data-view={through}>
        <Journey d={INBOUND} delay={0} />
        <Journey d={OUTBOUND} delay={850} />
        <Mark name="brain" at={ASKS} state="on" />
        <Mark name="person" at={DESK} state="on" />
        <Mark name="brain" at={REPLIES} state="on" />
        <Label at={ASKS}>{words.question}</Label>
        <Label at={DESK}>{words.staff}</Label>
        <Label at={REPLIES}>{words.answer}</Label>
      </g>
      <g data-view={empty}>
        <Journey d={INBOUND} delay={0} />
        <circle className="desk-clear" cx={DESK.x} cy={DESK.y} r={36} />
        <Mark name="person" at={DESK} state="away" />
        {[0, 1, 2].map((n) => (
          <rect
            key={n}
            className="queued"
            x={DESK.x - CLEAR - 20 - n * 22}
            y={DESK.y - 6.5}
            width={13}
            height={13}
            style={{ animationDelay: `${900 + n * 250}ms` }}
          />
        ))}
        <Mark name="brain" at={ASKS} state="on" />
        <Label at={ASKS}>{words.question}</Label>
        <Label at={DESK}>{words.away}</Label>
      </g>
      <g data-view={direct} data-route="direct">
        <g className="threads web">
          {WEB.map((d, n) => (
            <path
              key={d}
              className="grow"
              pathLength={1}
              style={{ animationDelay: `${n * 90}ms` }}
              d={d}
            />
          ))}
        </g>
        <Journey d={DIRECT} delay={600} />
        <Mark name="brain" at={ASKS} state="on" />
        <Mark name="brain" at={REPLIES} state="on" />
        <Label at={ASKS}>{words.question}</Label>
        <Label at={REPLIES}>{words.answer}</Label>
      </g>
    </Frame>
  );
}
