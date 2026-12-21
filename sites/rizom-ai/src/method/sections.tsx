/** @jsxImportSource react */
import type { JSX } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteSectionGroup,
} from "@rizom/site";
import { inline } from "../foundation/inline";
import { checkSection } from "./check";
import { Arrow, Plate } from "./network";

const link = z.object({ label: z.string(), href: z.string() });
const entry = z.object({ title: z.string(), text: z.string() });
const chapter = z.object({
  cap: z.string(),
  title: z.string(),
  body: z.array(z.string()),
});
const research = chapter.extend({
  eyebrow: z.string(),
  lede: z.string(),
  explore: z.string(),
  tryCheck: z.string(),
  heading: z.string(),
  diagram: z.object({
    title: z.string(),
    question: z.string(),
    referral: z.string(),
    answer: z.string(),
    expertise: z.string(),
    adviser: z.string(),
    previous: z.string(),
    next: z.string(),
    captions: z.array(z.string()).length(4),
  }),
  dimensions: z.array(entry).length(3),
  sources: z.array(link),
});
const audit = chapter.extend({
  attribution: z.string(),
  stages: z.array(entry),
});
const memory = chapter.extend({ note: z.string(), links: z.array(link) });

function Research(words: z.infer<typeof research>): JSX.Element {
  return (
    <div className="method-page">
      <link rel="stylesheet" href="/styles/method.css" precedence="page" />
      <script src="/method.js" defer />
      <div className="wrap columns study">
        <header className="hero">
          <p className="caption">{words.eyebrow}</p>
          <h1>{words.title}</h1>
          <p className="lede">{words.lede}</p>
          <div className="actions">
            <a className="action" href="#science">
              {words.explore}
              <Arrow direction="down" />
            </a>
            <a className="link" href="#exercise" hidden>
              {words.tryCheck}
            </a>
          </div>
        </header>
        <Plate words={words.diagram} />
        <section id="science" className="research">
          <p className="caption">{words.cap}</p>
          <h2>{words.heading}</h2>
          {words.body.map((p) => (
            <p key={p}>{inline(p)}</p>
          ))}
          <div className="lenses">
            {words.dimensions.map(({ title, text }) => (
              <button
                key={title}
                type="button"
                className="lens"
                disabled
                aria-controls="figure"
                aria-pressed="false"
              >
                <strong>{title}</strong>
                <span>{text}</span>
                <Arrow />
              </button>
            ))}
          </div>
          <p className="sources">
            {words.sources.map(({ label, href }) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </p>
        </section>
      </div>
    </div>
  );
}

function Audit(words: z.infer<typeof audit>): JSX.Element {
  return (
    <div className="method-page">
      <section id="method" className="wrap columns section">
        <div className="intro">
          <p className="caption">{words.cap}</p>
          <h2>{words.title}</h2>
          {words.body.map((p) => (
            <p key={p}>{inline(p)}</p>
          ))}
          <p className="note">{inline(words.attribution)}</p>
        </div>
        <ol className="stages">
          {words.stages.map(({ title, text }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Memory(words: z.infer<typeof memory>): JSX.Element {
  return (
    <div className="method-page">
      <section id="living-memory" className="wrap columns section">
        <div className="intro">
          <p className="caption">{words.cap}</p>
          <h2>{words.title}</h2>
        </div>
        <div>
          {words.body.map((p) => (
            <p key={p}>{inline(p)}</p>
          ))}
          <p className="note">{inline(words.note)}</p>
          <div className="actions">
            {words.links.map(({ href, label }) => (
              <a key={href} className="link" href={href}>
                {label}
                <Arrow direction="external" />
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export const methodSections: SiteSectionGroup = sectionGroup("method", {
  research: defineSection(research, Research, {
    title: "How teams remember",
    description:
      "The method, transactive memory and the illustrated research dimensions",
  }),
  check: checkSection,
  audit: defineSection(audit, Audit, {
    title: "The Knowledge Audit",
    description: "What the team compares and the three stages of an audit",
  }),
  memory: defineSection(memory, Memory, {
    title: "Living memory",
    description: "Keeping the team's record current",
  }),
});
