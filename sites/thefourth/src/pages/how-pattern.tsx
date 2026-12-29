import { type JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { Label, PageWrap } from "./common";
import { lightLinkSchema, Lines } from "./how-common";

/** A colored rule over a link to the method it names. */
function RuleLink({
  link,
}: {
  link: z.infer<typeof lightLinkSchema>;
}): JSX.Element {
  return (
    <a className="tf-rule-link" href={link.href}>
      <span className={`tf-rule-link__rule tf-bar-mark--${link.light}`} />
      <span>{link.label}</span>
    </a>
  );
}

/** Chinese only: a step's name on the track, and its small English tag. */
const trackNameShape = {
  name: z.string().default(""),
  tag: z.string().default(""),
};

const patternSchema = z.object({
  label: z.string(),
  headline: z.string(),
  diagramLabel: z.string(),
  steps: z.array(
    z.object({ title: z.string(), text: z.string(), ...trackNameShape }),
  ),
  gather: lightLinkSchema,
  reach: z.object({ title: z.string(), text: z.string(), ...trackNameShape }),
  rings: z.object({
    story: z.string(),
    creators: z.string(),
    audiences: z.string(),
    beyond: z.string(),
  }),
  reachLink: lightLinkSchema,
  /** Chinese only: the fourth step, the promise, and its link. */
  promise: z
    .object({
      title: z.string(),
      text: z.string(),
      ...trackNameShape,
      link: lightLinkSchema,
    })
    .default({
      title: "",
      text: "",
      name: "",
      tag: "",
      link: { label: "", href: "", light: "ink" },
    }),
  /** Chinese only: the line under the track that sends it round again. */
  repeat: z
    .object({ label: z.string(), text: z.string() })
    .default({ label: "", text: "" }),
});

function Handset(): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 34 34"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="2" width="16" height="30" rx="3" />
      <path d="M15 27 h4" />
    </svg>
  );
}

function PatternSection(props: z.infer<typeof patternSchema>): JSX.Element {
  const { rings } = props;
  return (
    <section className="tf-pattern">
      <PageWrap className="tf-pattern__inner">
        <div className="tf-stack">
          <Label>{props.label}</Label>
          <h2 className="tf-pattern__headline tf-reveal">{props.headline}</h2>
        </div>
        <figure
          className="tf-pattern__figure"
          role="group"
          aria-label={props.diagramLabel}
        >
          <div className="tf-howgrid">
            <div className="tf-stack tf-stack--loose">
              <ol className="tf-shape">
                {props.steps.map((step, index) => (
                  <li key={step.title} className="tf-shape__step">
                    <span className="tf-shape__number">{index + 1}</span>
                    <span className="tf-shape__words">
                      <span className="tf-shape__title">{step.title}</span>
                      <span className="tf-shape__text">{step.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <RuleLink link={props.gather} />
            </div>
            <span className="tf-into" aria-hidden="true">
              →
            </span>
            <div className="tf-stack tf-stack--loose">
              <div className="tf-shape__reach">
                <span className="tf-shape__number tf-shape__number--mint">
                  {props.steps.length + 1}
                </span>
                <span className="tf-shape__words">
                  <span className="tf-shape__big">{props.reach.title}</span>
                  <span className="tf-shape__text">{props.reach.text}</span>
                </span>
              </div>
              <div className="tf-rings" aria-hidden="true">
                <span className="tf-ring tf-ring--3" />
                <span className="tf-ring tf-ring--2" />
                <span className="tf-ring tf-ring--1" />
                <span className="tf-ring tf-ring--pulse" />
                <span className="tf-ring tf-ring--pulse tf-ring--later" />
                <span className="tf-rings__story">{rings.story}</span>
                <span className="tf-ringlabel tf-ringlabel--creators">
                  <span className="tf-ringlabel__phones">
                    <Handset />
                    <Handset />
                    <Handset />
                  </span>
                  {rings.creators}
                </span>
                <span className="tf-ringlabel tf-ringlabel--audiences">
                  {rings.audiences}
                </span>
                <span className="tf-ringlabel tf-ringlabel--beyond">
                  {rings.beyond}
                </span>
              </div>
              <ul className="tf-legend">
                <li>● {rings.creators}</li>
                <li className="tf-legend--audiences">● {rings.audiences}</li>
                <li className="tf-legend--beyond">● {rings.beyond}</li>
              </ul>
              <RuleLink link={props.reachLink} />
            </div>
          </div>
        </figure>
      </PageWrap>
    </section>
  );
}

export const pattern: SectionDefinition = defineSection(
  patternSchema,
  PatternSection,
  {
    components: { "zh-TW": PatternChinese },
    title: "How — the pattern",
    description:
      "The shape of every project: label, headline, the diagram's name for screen readers, the steps that get the story right (title and text), the link to the method behind them, the reach step (title and text), the rings' words (the story, matched creators, their audiences, people beyond) and the link to the method behind the reach.",
  },
);

type Pattern = z.infer<typeof patternSchema>;

interface TrackStep {
  name: string;
  tag: string;
  title: string;
  text: string;
  lit: boolean;
}

/** One step on the track: its number on a dot, name, title and text. */
function TrackItem({
  step,
  index,
}: {
  step: TrackStep;
  index: number;
}): JSX.Element {
  return (
    <li className="tf-track__step">
      <span className="tf-track__dotrow">
        <span
          className={step.lit ? "tf-track__n tf-track__n--red" : "tf-track__n"}
        >
          {index + 1}
        </span>
      </span>
      <span className="tf-track__name">
        {step.name}
        {step.tag && (
          <>
            {" "}
            <span className="tf-track__tag">{step.tag}</span>
          </>
        )}
      </span>
      <strong className="tf-track__title">{step.title}</strong>
      <span className="tf-track__text">{step.text}</span>
    </li>
  );
}

/** A bracket under the steps it spans, leading down to their method. */
function Bracket({
  link,
  from,
  span,
}: {
  link: Pattern["gather"];
  from: number;
  span: number;
}): JSX.Element {
  return (
    <a
      className={`tf-bracket tf-bracket--${link.light} tf-bracket--from-${from} tf-bracket--span-${span}`}
      href={link.href}
    >
      <span className="tf-bracket__line" aria-hidden="true" />
      <span className="tf-bracket__label">
        {link.label}{" "}
        <span className="tf-bracket__arrow" aria-hidden="true">
          ↓
        </span>
      </span>
    </a>
  );
}

function PatternChinese(pattern: Pattern): JSX.Element {
  const { steps, reach, reachLink, promise, gather, repeat } = pattern;
  const track: TrackStep[] = [
    ...steps.map((step) => ({ ...step, lit: false })),
    { ...reach, lit: reachLink.light === "red" },
    ...(promise.name ? [{ ...promise, lit: false }] : []),
  ];
  return (
    <section id="pattern" className="tf-zpattern">
      <PageWrap className="tf-zpattern__inner">
        <div className="tf-stack">
          <Label>{pattern.label}</Label>
          <h2 className="tf-zpattern__headline">
            <Lines text={pattern.headline} />
          </h2>
        </div>
        <ol className="tf-track" aria-label={pattern.diagramLabel || undefined}>
          {track.map((step, index) => (
            <TrackItem
              key={step.name || step.title}
              step={step}
              index={index}
            />
          ))}
        </ol>
        <div className="tf-brackets">
          <Bracket link={gather} from={1} span={steps.length} />
          <Bracket link={reachLink} from={steps.length + 1} span={1} />
          {promise.link.href && (
            <Bracket link={promise.link} from={steps.length + 2} span={1} />
          )}
        </div>
        {repeat.label && (
          <p className="tf-repeat">
            <span className="tf-repeat__mark" aria-hidden="true">
              ↻
            </span>
            <span>
              <strong>{repeat.label}</strong>：{repeat.text}
            </span>
          </p>
        )}
      </PageWrap>
    </section>
  );
}
