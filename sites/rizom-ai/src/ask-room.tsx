/** @jsxImportSource react */
import type { JSX } from "react";
import { proximityMapDataSchema } from "@brains/agent-discovery/proximity-map";
import {
  ASK_BOX_SCRIPT_PATH,
  ASK_COLUMN_ATTRIBUTE,
  ASK_DRAWING_ATTRIBUTE,
  ASK_MARK_ATTRIBUTE,
} from "@brains/contracts";
import { StructuredContentFormatter } from "@brains/content-formatters";
import { AskBoxHost } from "@brains/site-atlas";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/site-runtime";
import { AskQuestions, z } from "@rizom/site";
import { placeNetwork, type PlacedNetwork } from "./story/network";

/**
 * The Ask room, /ask: the guest box beside the live network, told as a story
 * without a figure. An answer's sources light the brains they came from and
 * on a phone the room lends the drawing, including the question's stem,
 * to the open conversation. The same drawing serves the saved answers.
 */
type AskRoomCopySchema = z.ZodObject<{
  cap: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  claim: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  body: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}>;

export const askRoomCopySchema: AskRoomCopySchema = z.object({
  /** The eyebrow. */
  cap: z.string().nullable().default(null),
  /** The heading. */
  claim: z.string().nullable().default(null),
  /** The line under the heading. */
  body: z.string().nullable().default(null),
});

const DEFAULT_COPY = {
  claim: "Ask Rizom",
  body: "Start with Rizom’s published work. If another Brain could help, you can ask it too.",
};

/** The live network with the drafted questions and whether Web Chat serves the box (see ./opening-datasource). */
export const askRoomSchema: z.ZodObject<
  (typeof proximityMapDataSchema)["shape"] &
    AskRoomCopySchema["shape"] & {
      topics: z.ZodDefault<z.ZodArray<z.ZodString>>;
      prompt: z.ZodDefault<z.ZodNullable<z.ZodString>>;
      askBox: z.ZodDefault<z.ZodBoolean>;
    }
> = proximityMapDataSchema.extend({
  ...askRoomCopySchema.shape,
  topics: z.array(z.string()).default([]),
  prompt: z.string().nullable().default(null),
  askBox: z.boolean().default(false),
});

export type AskRoomData = z.output<typeof askRoomSchema>;

/** The server draws the real routes. The browser etches fine roots along
 * those paths once, and uses the very same geometry for travelling signals. */
function NetworkLayer({
  brains,
  tendrils,
  kin,
  dust,
}: PlacedNetwork): JSX.Element | null {
  if (!brains.length) return null;
  const byId = new Map(brains.map((b) => [b.id, b]));
  return (
    <figure className="net-layer" {...{ [ASK_DRAWING_ATTRIBUTE]: "" }}>
      <div className="net-frame">
        <div className="net-art">
          <svg className="net-stem" aria-hidden="true" />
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
              {kin.map(({ from, to }) => {
                const a = byId.get(from),
                  b = byId.get(to);
                return (
                  a &&
                  b && (
                    <path
                      key={`${from}:${to}`}
                      data-from={from}
                      data-to={to}
                      d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2} 50 ${b.x} ${b.y}`}
                    />
                  )
                );
              })}
            </g>
            {tendrils.flatMap(({ branches }) =>
              branches.map(({ id, route }) => (
                <g key={id} className="net-reply" data-brain={id}>
                  <path
                    className="net-thread"
                    data-brain={id}
                    d={route}
                    pathLength={1}
                  />
                  <path className="net-pulse" d={route} pathLength={1} />
                </g>
              )),
            )}
          </svg>
          <div className="net-origin" role="img" aria-label="Rizom" />
          <ul className="net-marks">
            {brains.map((brain) => (
              <li
                key={brain.id}
                className="net-mark"
                data-brain={brain.id}
                {...{ [ASK_MARK_ATTRIBUTE]: brain.id }}
                data-kind={brain.kind}
                data-align={brain.align}
                data-above={brain.y < 50 || undefined}
                data-topics={brain.topics || undefined}
                style={{ left: `${brain.x}%`, top: `${brain.y}%` }}
              >
                <a href={`/agents/${brain.slug}`} aria-label={brain.name}>
                  <i aria-hidden="true" />
                  <span className="net-name" data-brain={brain.id}>
                    {brain.name}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <figcaption>Select a Brain to explore its work</figcaption>
      </div>
    </figure>
  );
}

export function AskRoom(data: AskRoomData): JSX.Element {
  const network = placeNetwork(data);
  const count = network.brains.length;
  const label = count
    ? `${count} connected ${count === 1 ? "Brain" : "Brains"}`
    : "Ask";
  return (
    <>
      <NetworkLayer {...network} />
      <section id="ask" className="chapter chapter--opening" data-title="Ask">
        <div className="opening__words" {...{ [ASK_COLUMN_ATTRIBUTE]: "" }}>
          <div className="ask-intro">
            <p className="eyebrow">
              <a href="/agents">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M9 3h6v6H9zM3 16h5v5H3zM16 16h5v5h-5zM5.5 14v-1a2 2 0 0 1 2-2h1M18.5 14v-1a2 2 0 0 0-2-2h-1M10 18.5h4" />
                </svg>
                {data.cap ?? label}
              </a>
            </p>
            <h1>
              {data.claim ?? (
                <>
                  {DEFAULT_COPY.claim}
                  <em>.</em>
                </>
              )}
            </h1>
            <p className="lede">{data.body ?? DEFAULT_COPY.body}</p>
          </div>
          <AskBoxHost
            prefix="opening"
            placeholder={data.prompt ?? "What would you like to know?"}
          />
          <div className="ask-starters">
            <p className="eyebrow">Try a question</p>
            {data.topics.length ? (
              <AskQuestions
                prefix="ask"
                questions={data.topics}
                label="Suggested questions"
              />
            ) : (
              <ul
                className="ask__questions"
                aria-label="Suggested questions"
                data-kept-questions=""
              />
            )}
          </div>
          <script src={ASK_BOX_SCRIPT_PATH} defer />
        </div>
      </section>
    </>
  );
}

// The room's words, edited as an ordinary markdown section and spliced over
// the live data by the content overlay.
const askRoomCopyFormatter = new StructuredContentFormatter(askRoomCopySchema, {
  title: "Ask",
  mappings: [
    { key: "cap", label: "Cap", type: "string" },
    { key: "claim", label: "Claim", type: "string" },
    { key: "body", label: "Body", type: "string" },
  ],
});

export const askRoomTemplate: Template = createTemplate({
  name: "ask-room",
  description:
    "The Ask room: the guest box beside the live network, which an answer lights",
  schema: askRoomSchema,
  dataSourceId: "rizom:opening",
  overlayFormatter: askRoomCopyFormatter,
  requiredPermission: "public",
  layout: { component: AskRoom },
});
