import { type JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { linkSchema } from "../home/links";
import { Dot, Label, lightSchema, PageWrap } from "./common";
import { lightLinkSchema } from "./how-common";

/** A pill that points down the page to the method behind a move. */
function MethodPill({
  link,
}: {
  link: z.infer<typeof lightLinkSchema>;
}): JSX.Element {
  return (
    <a className="tf-pill" href={link.href}>
      <Dot light={link.light} />
      {link.label}
    </a>
  );
}

const caseSchema = z.object({
  stat: z.string(),
  statLabel: z.string(),
  label: z.string(),
  text: z.string(),
  question: z.string(),
  more: linkSchema,
});

function CaseSection(props: z.infer<typeof caseSchema>): JSX.Element {
  return (
    <section className="tf-howcase">
      <PageWrap className="tf-howcase__inner">
        <div className="tf-stack">
          <span className="tf-howcase__stat">{props.stat}</span>
          <span className="tf-howcase__label">{props.statLabel}</span>
        </div>
        <div className="tf-stack tf-stack--loose">
          <span className="tf-plabel tf-plabel--pale">{props.label}</span>
          <p className="tf-howcase__text">{props.text}</p>
          <p className="tf-howcase__question">{props.question}</p>
          <a className="tf-link" href={props.more.href}>
            {props.more.label}
          </a>
        </div>
      </PageWrap>
    </section>
  );
}

export const howCase: SectionDefinition = defineSection(
  caseSchema,
  CaseSection,
  {
    components: { "zh-TW": NoCase },
    title: "How — the case",
    description:
      "The case the page tells: the figure and what it counts, the label, the situation, the question it raises and the link down to the answer.",
  },
);

const storySchema = z.object({
  label: z.string(),
  headline: z.string(),
  moves: z.array(
    z.object({
      light: lightSchema,
      title: z.string(),
      text: z.string(),
      method: lightLinkSchema,
    }),
  ),
  quote: z.object({ text: z.string(), by: z.string() }),
  aside: z.object({ title: z.string(), text: z.string() }),
});

function StorySection({
  label,
  headline,
  moves,
  quote,
  aside,
}: z.infer<typeof storySchema>): JSX.Element {
  return (
    <section id="story">
      <PageWrap className="tf-band__inner tf-story-band">
        <div className="tf-stack">
          <Label>{label}</Label>
          <h2 className="tf-h2 tf-h2--small tf-reveal">{headline}</h2>
        </div>
        <ol className="tf-moves">
          {moves.map((move, index) => (
            <li key={move.title} className="tf-move">
              <span className={`tf-move__number tf-pdot--${move.light}`}>
                {index + 1}
              </span>
              <div className="tf-move__words">
                <h3 className="tf-move__title">{move.title}</h3>
                <p className="tf-body">{move.text}</p>
                <MethodPill link={move.method} />
              </div>
            </li>
          ))}
        </ol>
        <figure className="tf-case__quote tf-story-band__quote">
          <blockquote>{quote.text}</blockquote>
          <figcaption>{quote.by}</figcaption>
        </figure>
        <div className="tf-pcard tf-aha">
          <span className="tf-aha__title">{aside.title}</span>
          <p className="tf-body">{aside.text}</p>
        </div>
      </PageWrap>
    </section>
  );
}

export const story: SectionDefinition = defineSection(
  storySchema,
  StorySection,
  {
    components: { "zh-TW": NoCase },
    title: "How — the four moves",
    description:
      "The case step by step: the label and headline, each move (light, title, text and the pill to its method: label, link, light), the client's quote and the closing aside (title and text).",
  },
);

/** Sam's Chinese page tells How without the case: those sections stay out. */
function NoCase(): JSX.Element {
  return <></>;
}
