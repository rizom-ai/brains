/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SectionMeta,
  type SiteSectionDefinition,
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
/** What every plate says around its drawing: one caption per view. */
export const plateSchema: z.ZodObject<{
  title: z.ZodString;
  previous: z.ZodString;
  next: z.ZodString;
  captions: z.ZodArray<z.ZodString>;
}> = z.object({
  title: z.string(),
  previous: z.string(),
  next: z.string(),
  captions: z.array(z.string()).length(4),
});
type Text = z.ZodString;
type Link = z.ZodObject<{ label: Text; href: Text }>;
type Entry = z.ZodObject<{ title: Text; text: Text }>;
/** A page's opening and its first chapter; each page adds its own diagram. */
export const studySchema: z.ZodObject<{
  cap: Text;
  title: Text;
  body: z.ZodArray<Text>;
  eyebrow: Text;
  lede: Text;
  explore: Text;
  tryCheck: Text;
  heading: Text;
  dimensions: z.ZodArray<Entry>;
  sources: z.ZodArray<Link>;
}> = chapter.extend({
  eyebrow: z.string(),
  lede: z.string(),
  explore: z.string(),
  tryCheck: z.string(),
  heading: z.string(),
  dimensions: z.array(entry).length(3),
  sources: z.array(link),
});
const research = studySchema.extend({
  diagram: plateSchema.extend({
    question: z.string(),
    referral: z.string(),
    answer: z.string(),
    expertise: z.string(),
    adviser: z.string(),
  }),
});
const audit = chapter.extend({
  attribution: z.string(),
  stages: z.array(entry),
  actions: z.array(link).default([]),
});
/** A closing chapter: its words beside its heading, then where to go next. */
const aside = chapter.extend({
  note: z.string().nullable().default(null),
  links: z.array(link),
});

/**
 * The opening, the plate and the first chapter, on one reading spread. The
 * three dimensions follow the plate's second, third and fourth views.
 */
export function Study({
  words,
  children,
}: {
  words: z.infer<typeof studySchema>;
  children: ReactNode;
}): JSX.Element {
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
        {children}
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

function Research(words: z.infer<typeof research>): JSX.Element {
  return (
    <Study words={words}>
      <Plate words={words.diagram} />
    </Study>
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
          {words.actions.length > 0 && (
            <div className="actions">
              {words.actions.map(({ href, label }) => (
                <a key={href} className="action" href={href}>
                  {label}
                </a>
              ))}
            </div>
          )}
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

/** External links leave the site; an action is the page's own next step. */
function Aside({
  id,
  words,
  action = false,
}: {
  id: string;
  words: z.infer<typeof aside>;
  action?: boolean;
}): JSX.Element {
  return (
    <div className="method-page">
      <section id={id} className="wrap columns section">
        <div className="intro">
          <p className="caption">{words.cap}</p>
          <h2>{words.title}</h2>
        </div>
        <div>
          {words.body.map((p) => (
            <p key={p}>{inline(p)}</p>
          ))}
          {words.note && <p className="note">{inline(words.note)}</p>}
          <div className="actions">
            {words.links.map(({ href, label }) => (
              <a key={href} className={action ? "action" : "link"} href={href}>
                {label}
                {!action && <Arrow direction="external" />}
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** The Knowledge Audit as one page tells it. */
export function defineAudit(meta: SectionMeta): SiteSectionDefinition {
  return defineSection(audit, Audit, meta);
}

/** A closing chapter under its own anchor. */
export function defineAside(
  id: string,
  meta: SectionMeta,
  action = false,
): SiteSectionDefinition {
  return defineSection(
    aside,
    (words) => <Aside id={id} words={words} action={action} />,
    meta,
  );
}

export const methodSections: SiteSectionGroup = sectionGroup("method", {
  research: defineSection(research, Research, {
    title: "How teams remember",
    description:
      "The method, transactive memory and the illustrated research dimensions",
  }),
  check: checkSection,
  audit: defineAudit({
    title: "The Knowledge Audit",
    description: "What the team compares and the three stages of an audit",
  }),
  memory: defineAside("living-memory", {
    title: "Living memory",
    description: "Keeping the team's record current",
  }),
});
