import { Fragment, type JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { Label, lightSchema, PageWrap, statSchema } from "./common";
import { Lines, pad } from "./how-common";

const chainSchema = z.object({
  label: z.string(),
  links: z.array(z.string()),
  lead: z.string().default(""),
  note: z.string(),
  /** Chinese only: a line under the label, and the stage of each link. */
  sub: z.string().default(""),
  stages: z.array(z.string()).default([]),
});

/** Chinese only: one creator seen by a usual platform and by ContentDNA. */
const compareSchema = z.object({
  label: z.string(),
  badge: z.string(),
  creator: z.object({
    initial: z.string(),
    name: z.string(),
    meta: z.string(),
  }),
  usual: z.object({ label: z.string(), stats: z.array(statSchema) }),
  ours: z.object({
    label: z.string(),
    layers: z.array(
      z.object({
        label: z.string(),
        light: lightSchema,
        tags: z.array(z.string()),
      }),
    ),
  }),
  rows: z.array(
    z.object({ label: z.string(), usual: z.string(), ours: z.string() }),
  ),
});

/** Chinese only: what goes into ContentDNA and what comes out. */
const flowSchema = z.object({
  title: z.string(),
  inputs: z.array(z.object({ title: z.string(), text: z.string() })),
  into: z.string(),
  engine: z.string(),
  out: z.string(),
  outputs: z.array(z.object({ title: z.string(), text: z.string() })),
});

const methodSchema = z.object({
  id: z.string(),
  label: z.string(),
  headline: z.string(),
  /** Chinese only: the method's name in Chinese, beside the English. */
  gloss: z.string().default(""),
  tagline: z.string(),
  points: z.array(z.object({ strong: z.string(), text: z.string() })),
  chainsLabel: z.string().default(""),
  chains: z.array(chainSchema).default([]),
  match: z
    .object({
      label: z.string(),
      layer: z.string(),
      left: z.string(),
      right: z.string(),
      rows: z.array(
        z.object({ layer: z.string(), left: z.string(), right: z.string() }),
      ),
      resultLabel: z.string(),
      result: z.string(),
    })
    .default({
      label: "",
      layer: "",
      left: "",
      right: "",
      rows: [],
      resultLabel: "",
      result: "",
    }),
  /** Chinese only: the chains' caption, the word between links, the unit. */
  chainsNote: z.string().default(""),
  handoff: z.string().default(""),
  chainsUnit: z.string().default(""),
  compare: compareSchema.nullable().default(null),
  flow: flowSchema.nullable().default(null),
});

type Chain = z.infer<typeof chainSchema>;

function ChainRow({ chain }: { chain: Chain }): JSX.Element {
  return (
    <div className={chain.lead ? "tf-chain" : "tf-chain tf-chain--usual"}>
      <span className="tf-plabel tf-plabel--muted">{chain.label}</span>
      <div className="tf-chain__links">
        {[chain.lead, ...chain.links].filter(Boolean).flatMap((link, index) => [
          ...(index > 0
            ? [
                <span
                  key={`to-${index}`}
                  className="tf-chain__arrow"
                  aria-hidden="true"
                >
                  →
                </span>,
              ]
            : []),
          <span
            key={link}
            className={
              link === chain.lead
                ? "tf-chain__link tf-chain__link--lead"
                : "tf-chain__link"
            }
          >
            {link}
          </span>,
        ])}
      </div>
      <p className="tf-chain__note">{chain.note}</p>
    </div>
  );
}

function MethodSection(props: z.infer<typeof methodSchema>): JSX.Element {
  const { match } = props;
  return (
    <section id={props.id} className="tf-band">
      <PageWrap className="tf-band__inner tf-split tf-method">
        <div className="tf-stack tf-stack--loose">
          <Label>{props.label}</Label>
          <h2 className="tf-h2 tf-h2--small tf-reveal">{props.headline}</h2>
          <p className="tf-method__tagline">{props.tagline}</p>
          {match.rows.length > 0 && <Points points={props.points} />}
        </div>
        <div className="tf-stack tf-stack--loose">
          {match.rows.length === 0 && <Points points={props.points} />}
          {props.chains.length > 0 && (
            <figure
              className="tf-chains"
              role="group"
              aria-label={props.chainsLabel}
            >
              {props.chains.map((chain) => (
                <ChainRow key={chain.label} chain={chain} />
              ))}
            </figure>
          )}
          {match.rows.length > 0 && (
            <div className="tf-match" role="table" aria-label={match.label}>
              <span className="tf-plabel tf-plabel--light">{match.label}</span>
              <div className="tf-match__row tf-match__row--head" role="row">
                <span className="tf-match__layer" role="columnheader">
                  {match.layer}
                </span>
                <span
                  className="tf-match__left tf-match__name"
                  role="columnheader"
                >
                  {match.left}
                </span>
                <span className="tf-match__arrow" aria-hidden="true" />
                <span
                  className="tf-match__right tf-match__name"
                  role="columnheader"
                >
                  {match.right}
                </span>
              </div>
              {match.rows.map((row) => (
                <div key={row.layer} className="tf-match__row" role="row">
                  <span className="tf-match__layer" role="rowheader">
                    {row.layer}
                  </span>
                  <span className="tf-match__left" role="cell">
                    {row.left}
                  </span>
                  <span className="tf-match__arrow" aria-hidden="true">
                    ↔
                  </span>
                  <span className="tf-match__right" role="cell">
                    {row.right}
                  </span>
                </div>
              ))}
              <p className="tf-match__result">
                <strong>{match.resultLabel}</strong> {match.result}
              </p>
            </div>
          )}
        </div>
      </PageWrap>
    </section>
  );
}

function Points({
  points,
}: {
  points: Array<{ strong: string; text: string }>;
}): JSX.Element {
  return (
    <ul className="tf-points">
      {points.map((point, index) => (
        <li key={point.strong}>
          <span className="tf-points__n">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>
            <strong>{point.strong}</strong> {point.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const method: SectionDefinition = defineSection(
  methodSchema,
  MethodSection,
  {
    components: { "zh-TW": MethodChinese },
    title: "How — a method",
    description:
      "A method behind the work: its anchor id, label, headline, tagline and numbered points (bold lead and text), then either handoff chains compared (their name for screen readers; each a label, an optional lead link, the links and a note) or a match shown as a table (label, column names, rows of layer, left and right, and the result).",
  },
);

type Method = z.infer<typeof methodSchema>;

/** The usual windows a story passes through, against one team. */
function Windows({ method }: { method: Method }): JSX.Element {
  const { chains, chainsLabel, chainsNote, handoff, chainsUnit } = method;
  return (
    <figure className="tf-windows" aria-label={chainsLabel || undefined}>
      {chains.map((chain, index) => (
        <Fragment key={chain.label}>
          {index > 0 && <div className="tf-windows__rule" aria-hidden="true" />}
          <div className="tf-windows__row">
            <div className="tf-windows__who">
              <strong>{chain.label}</strong>
              {chain.sub && (
                <span className="tf-windows__sub">{chain.sub}</span>
              )}
            </div>
            {chain.lead ? (
              <div className="tf-windows__lead">
                <strong>{chain.lead}</strong>
                <div className="tf-windows__dots">
                  {chain.stages.map((stage) => (
                    <span key={stage}>{stage}</span>
                  ))}
                </div>
              </div>
            ) : (
              <ol className="tf-windows__chips">
                {chain.links.map((link, at) => (
                  <li key={link} className="tf-windows__chip">
                    {at > 0 && handoff && (
                      <span className="tf-windows__hand" aria-hidden="true">
                        {handoff}
                        <span className="tf-windows__dash" />
                      </span>
                    )}
                    {chain.stages[at] && (
                      <span className="tf-windows__stage">
                        {chain.stages[at]}
                      </span>
                    )}
                    <strong>{link}</strong>
                  </li>
                ))}
              </ol>
            )}
            <span className="tf-windows__count">
              {chain.lead ? 1 : chain.links.length}
              <span className="tf-windows__unit">{chainsUnit}</span>
            </span>
          </div>
        </Fragment>
      ))}
      {chainsNote && <figcaption>{chainsNote}</figcaption>}
    </figure>
  );
}

type Compare = NonNullable<Method["compare"]>;

function Creator({ creator }: { creator: Compare["creator"] }): JSX.Element {
  return (
    <div className="tf-view__creator">
      <span className="tf-view__avatar" aria-hidden="true">
        {creator.initial}
      </span>
      <span className="tf-view__who">
        <strong>{creator.name}</strong>
        <span className="tf-view__meta">{creator.meta}</span>
      </span>
    </div>
  );
}

/** One creator, as a usual platform sees them and as ContentDNA does. */
function Views({ compare }: { compare: Compare }): JSX.Element {
  return (
    <div className="tf-views">
      <p className="tf-views__label">
        {compare.label}
        {compare.badge && (
          <span className="tf-views__badge">{compare.badge}</span>
        )}
      </p>
      <div className="tf-views__cards">
        <div className="tf-view tf-view--usual">
          <span className="tf-view__label">{compare.usual.label}</span>
          <Creator creator={compare.creator} />
          <div className="tf-view__stats">
            {compare.usual.stats.map((stat) => (
              <span key={stat.label} className="tf-view__stat">
                <span className="tf-view__stat-label">{stat.label}</span>
                {stat.value ? (
                  <strong>{stat.value}</strong>
                ) : (
                  <span className="tf-view__blank" aria-hidden="true" />
                )}
              </span>
            ))}
          </div>
          {compare.rows.map((row) => (
            <div key={row.label} className="tf-view__row">
              <span className="tf-view__row-label">{row.label}</span>
              <span className="tf-view__row-text">{row.usual}</span>
            </div>
          ))}
        </div>
        <div className="tf-view tf-view--ours">
          <span className="tf-view__label">{compare.ours.label}</span>
          <Creator creator={compare.creator} />
          <div className="tf-view__layers">
            {compare.ours.layers.map((layer) => (
              <div key={layer.label} className="tf-view__layer">
                <span className="tf-view__layer-label">{layer.label}</span>
                <span className="tf-view__tags">
                  {layer.tags.map((tag) => (
                    <span
                      key={tag}
                      className={`tf-view__tag tf-view__tag--${layer.light}`}
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
          {compare.rows.map((row) => (
            <div key={row.label} className="tf-view__row">
              <span className="tf-view__row-label">{row.label}</span>
              <span className="tf-view__row-text">{row.ours}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** What goes into ContentDNA, and what comes out. */
function Flow({ flow }: { flow: NonNullable<Method["flow"]> }): JSX.Element {
  return (
    <div className="tf-flow">
      <p className="tf-flow__title">{flow.title}</p>
      <div className="tf-flow__strip">
        <div className="tf-flow__inputs">
          {flow.inputs.map((input) => (
            <span key={input.title} className="tf-flow__box">
              <strong>{input.title}</strong>
              <span>{input.text}</span>
            </span>
          ))}
        </div>
        <span className="tf-flow__arrow">
          {flow.into}
          <span aria-hidden="true">→</span>
        </span>
        <span className="tf-flow__engine">{flow.engine}</span>
        <span className="tf-flow__arrow">
          {flow.out}
          <span aria-hidden="true">→</span>
        </span>
        <div className="tf-flow__outputs">
          {flow.outputs.map((output) => (
            <span key={output.title} className="tf-flow__box tf-flow__box--out">
              <strong>{output.title}</strong>
              <span>{output.text}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Columns({
  points,
  four,
}: {
  points: Method["points"];
  four: boolean;
}): JSX.Element {
  return (
    <ol className={four ? "tf-cols tf-cols--4" : "tf-cols"}>
      {points.map((point, index) => (
        <li key={point.strong}>
          <span className="tf-cols__n">{pad(index)}</span>
          <strong>{point.strong}</strong>
          <span className="tf-cols__text">{point.text}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * A method in Chinese. Seamless Communication: its name over its Chinese
 * gloss, the windows compared, three points. ContentDNA (the one with a
 * comparison): on ink, its name small and its tagline as the headline, the
 * two views, the flow, four points.
 */
function MethodChinese(method: Method): JSX.Element {
  const { compare, flow } = method;
  if (compare) {
    return (
      <section id={method.id} className="tf-zmethod tf-zmethod--dark">
        <PageWrap className="tf-zmethod__inner">
          <div className="tf-zmethod__head">
            <Label>{method.label}</Label>
            <p className="tf-zmethod__kicker">
              {method.headline}
              {method.gloss && (
                <>
                  {" "}
                  <span className="tf-zmethod__gloss">{method.gloss}</span>
                </>
              )}
            </p>
            <h2 className="tf-zmethod__name tf-reveal">
              <Lines text={method.tagline} markClass="tf-zmethod__mark" />
            </h2>
          </div>
          <Views compare={compare} />
          {flow && <Flow flow={flow} />}
          <Columns points={method.points} four />
        </PageWrap>
      </section>
    );
  }
  return (
    <section id={method.id} className="tf-zmethod">
      <PageWrap className="tf-zmethod__inner">
        <div className="tf-zmethod__head">
          <Label>{method.label}</Label>
          <h2 className="tf-zmethod__name tf-reveal">
            {method.headline}
            {method.gloss && (
              <span className="tf-zmethod__gloss">{method.gloss}</span>
            )}
          </h2>
          <p className="tf-zmethod__tagline">{method.tagline}</p>
        </div>
        {method.chains.length > 0 && <Windows method={method} />}
        <Columns points={method.points} four={false} />
      </PageWrap>
    </section>
  );
}
