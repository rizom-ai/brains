/** @jsxImportSource react */
import { Fragment, type JSX, type ReactNode } from "react";
import { defineSection, sectionGroup, z } from "@rizom/site";
import type { SiteSectionGroup } from "@rizom/site";
import { ctaSchema } from "./shared";
import { emphasize } from "./story/emphasis";
import { ChapterIcon } from "./story/glyph";
import { Exchange, Sources } from "./story/interludes";

/**
 * The homepage follows one handover from a private question to a team
 * decision. Chapters illustrate the sources and the exchange inline, so
 * Studio and the worksheet can use the full reading area.
 * Each section is authored from one zod schema; copy is content-driven,
 * stored as markdown in site-content/brain/<section>.md, and the section ids
 * stay stable. The DOM anchors are the ones the content links to.
 */

const lead = {
  cap: z.string(),
  headline: z.string(),
  body: z.array(z.string()).min(1),
};
const asideSchema = z.object({
  text: z.string(),
  links: z.array(ctaSchema).max(1),
});
const chapterSchema = z.object({ ...lead, aside: asideSchema });
// Everything in a disclosure is public HTML, even when collapsed. Cite the
// published original, never a private Brain record or a chat transcript.
const sourceSchema = ctaSchema.extend({
  label: z.string().min(1),
  href: z.string().check(z.url({ protocol: /^https$/ })),
});
const excerptSchema = z.object({
  label: z.string().min(1),
  text: z.string().min(1),
  links: z.array(sourceSchema).max(1).default([]),
});
const exampleSchema = chapterSchema.extend({
  excerpts: z.array(excerptSchema).max(2).default([]),
});
// The builder collects Markdown image references from the Brain. Require
// descriptive alt text; the same captures are read inline without scripting.
const studioImage = /^!\[([^\]\n]+)\]\(entity:\/\/image\/([a-zA-Z0-9_-]+)\)$/;
const studioSchema = chapterSchema.extend({
  views: z
    .array(
      z.object({
        label: z.string().min(1),
        caption: z.string().min(1),
        image: z.string().regex(studioImage),
      }),
    )
    .max(3)
    .default([]),
});
const exchangeSchema = chapterSchema.extend({
  sender: z.string().default(""),
  recipient: z.string().default(""),
  // A question, one or two possible replies, then what stayed private.
  excerpts: z
    .array(
      excerptSchema.extend({
        illustration: z.enum(["none", "inbox", "staff"]).default("none"),
        signal: z.string().max(3).default(""),
      }),
    )
    .max(4)
    .default([]),
});
const heroSchema = z.object({
  ...lead,
  provenance: z.string(),
  primaryCta: ctaSchema,
  secondaryCta: ctaSchema,
});
const layersSchema = z.object({
  label: z.string(),
  headline: z.string().default(""),
  items: z
    .array(z.object({ title: z.string(), tag: z.string(), text: z.string() }))
    .length(3),
});
const ownershipSchema = z.object({
  ...lead,
  items: z.array(z.object({ title: z.string(), text: z.string() })).length(3),
  foundationLabel: z.string().trim().default(""),
});
const codeSchema = z.object({
  title: z.string(),
  note: z.string(),
  lines: z
    .array(
      z.object({
        text: z.string(),
        indent: z.number().int().min(0).max(8),
        kind: z.enum(["code", "comment", "optional"]),
      }),
    )
    .min(1),
});
const worksheetSchema = z.object({
  title: z.string().min(1),
  prompts: z.array(z.string().min(1)).min(1),
  download: z.string().min(1),
  formatLabel: z.string().default(""),
});
const quickstartSchema = z.object({
  ...lead,
  worksheets: z.array(worksheetSchema).max(1).default([]),
  code: codeSchema,
  options: z
    .array(
      z.object({
        cap: z.string(),
        title: z.string(),
        text: z.string(),
        cta: ctaSchema,
      }),
    )
    .min(1)
    .max(2),
});

// Keep a quoted question in its original position and reading order. Only
// Friday sets it apart from the surrounding paragraph.
function spoken(part: string | JSX.Element): ReactNode {
  if (typeof part !== "string") return part;
  return part.split(/(“[^”]+”)/).map((phrase, i) =>
    i % 2 ? (
      <span className="spoken" key={i}>
        {phrase}
      </span>
    ) : (
      phrase
    ),
  );
}

function Copy({
  paragraphs,
  pullQuote = false,
}: {
  paragraphs: string[];
  pullQuote?: boolean;
}): JSX.Element {
  return (
    <>
      {paragraphs.map((text) => (
        <p key={text}>
          {pullQuote ? emphasize(text).map(spoken) : emphasize(text)}
        </p>
      ))}
    </>
  );
}
function Aside({ text, links }: z.infer<typeof asideSchema>): JSX.Element {
  return (
    <p className="aside">
      {text}
      {links.map((link) => (
        <Fragment key={link.href}>
          {" "}
          <a href={link.href}>{link.label}</a>
        </Fragment>
      ))}
    </p>
  );
}
/** The terminal: comments and optional lines dimmed, the prompt lit. */
function Code({ title, lines }: z.infer<typeof codeSchema>): JSX.Element {
  return (
    <pre className="code" aria-label={title} tabIndex={0}>
      {lines.map((line, index) => {
        const text = `${" ".repeat(line.indent)}${line.text}`;
        return (
          <span key={index} className={`code-${line.kind}`}>
            {line.kind !== "code" ? (
              <i>{text}</i>
            ) : text.startsWith("$ ") ? (
              <>
                <b>$</b>
                {text.slice(1)}
              </>
            ) : (
              text
            )}
            {"\n"}
          </span>
        );
      })}
    </pre>
  );
}

/* ============ the opening ============ */

function Hero({
  cap,
  headline,
  body,
  primaryCta,
  secondaryCta,
}: z.infer<typeof heroSchema>): JSX.Element {
  const [lede, ...rest] = body;
  const title = emphasize(headline);
  // Only bookend a two-part title. No assumptions about its words or language.
  const pair = title.length === 3 && title[0] && !title[2];
  return (
    <section id="brain-hero" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h1>
        {pair ? (
          <>
            <span>{title[0]}</span>
            {title[1]}
          </>
        ) : (
          title
        )}
      </h1>
      <div className="opening-intro">
        <p className="lede">{lede}</p>
        <Copy paragraphs={rest} />
        <p className="doors-in">
          <a href={primaryCta.href}>{primaryCta.label}</a>
          <a href={secondaryCta.href}>{secondaryCta.label}</a>
        </p>
      </div>
    </section>
  );
}

/* ============ answers, capabilities, the collective ============ */

function Chapter({
  id,
  data,
  children,
}: {
  id: string;
  data: z.infer<typeof chapterSchema>;
  children?: ReactNode;
}): JSX.Element {
  return (
    <section id={id} className="chapter">
      <p className="eyebrow">{data.cap}</p>
      <h2>{emphasize(data.headline)}</h2>
      <Copy paragraphs={data.body} pullQuote={id === "why"} />
      <Aside {...data.aside} />
      {children}
    </section>
  );
}

const turnIcons = {
  question: "link",
  reply: "answer",
  private: "file",
} as const;

function exchangeTurn(index: number, count: number): keyof typeof turnIcons {
  if (index === 0) return "question";
  return count >= 3 && index === count - 1 ? "private" : "reply";
}

function Passage({
  text,
  links: [source],
}: z.infer<typeof excerptSchema>): JSX.Element {
  return (
    <p>
      {emphasize(text)}
      {source && (
        <>
          {" "}
          <a href={source.href}>{source.label}</a>
        </>
      )}
    </p>
  );
}
const Why = (data: z.infer<typeof chapterSchema>): JSX.Element => (
  <Chapter id="why" data={data} />
);
const Answers = (data: z.infer<typeof exampleSchema>): JSX.Element => (
  <Chapter id="answers" data={data}>
    {data.excerpts.length === 2 && <Sources />}
    {data.excerpts.map((excerpt) => (
      <details className="excerpt" name="answers" key={excerpt.label}>
        <summary>
          <ChapterIcon name="file" />
          {excerpt.label}
        </summary>
        <Passage {...excerpt} />
      </details>
    ))}
  </Chapter>
);
function Capabilities(data: z.infer<typeof studioSchema>): JSX.Element {
  return (
    <Chapter id="capabilities" data={data}>
      {data.views.length > 0 && (
        <fieldset className="studio-review" aria-label={data.cap}>
          {data.views.map(({ label, caption, image }, index) => {
            const [, alt, id] = studioImage.exec(image) ?? [];
            const control = `studio-view-${index}`;
            return (
              <Fragment key={control}>
                <input
                  id={control}
                  type="radio"
                  name="studio-view"
                  defaultChecked={index === 0}
                  aria-controls={`${control}-panel`}
                  aria-describedby={`${control}-caption`}
                />
                <label htmlFor={control}>{label}</label>
                <div className="studio-view" id={`${control}-panel`}>
                  <img
                    loading="lazy"
                    width={920}
                    height={840}
                    src={`/images/${id}.webp`}
                    alt={alt}
                  />
                  <p id={`${control}-caption`}>{caption}</p>
                </div>
              </Fragment>
            );
          })}
        </fieldset>
      )}
    </Chapter>
  );
}
function Collective(data: z.infer<typeof exchangeSchema>): JSX.Element {
  const turns = data.excerpts.map((excerpt, index) => {
    const kind = exchangeTurn(index, data.excerpts.length);
    return {
      kind,
      label: excerpt.label,
      signal: excerpt.signal,
      illustration:
        kind === "reply" && excerpt.illustration !== "none"
          ? excerpt.illustration
          : undefined,
      passage: <Passage {...excerpt} />,
    };
  });
  return (
    <Chapter id="collective" data={data}>
      {turns.length >= 3 ? (
        <Exchange
          title={data.cap}
          sender={data.sender}
          recipient={data.recipient}
          turns={turns}
        />
      ) : (
        turns.map(({ kind, label, illustration, passage }) => (
          <details className="excerpt" key={label} name="collective">
            <summary>
              <ChapterIcon
                name={illustration === "staff" ? "person" : turnIcons[kind]}
              />
              {label}
            </summary>
            {passage}
          </details>
        ))
      )}
    </Chapter>
  );
}

/* ============ you, team, network ============ */

const layerIcons = ["person", "team", "network"] as const;

function Layers({
  label,
  headline,
  items,
}: z.infer<typeof layersSchema>): JSX.Element {
  return (
    <section id="run" className="chapter" data-title={label}>
      <p className="eyebrow">{label}</p>
      {headline && <h2>{emphasize(headline)}</h2>}
      <dl className="parts">
        {items.map((item, index) => (
          <div key={item.title}>
            <dt>
              <ChapterIcon name={layerIcons[index] ?? "network"} />
              {item.title} <span className="status">{item.tag}</span>
            </dt>
            <dd>{item.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ============ stays yours ============ */

function Ownership({
  cap,
  headline,
  body,
  items,
  foundationLabel,
}: z.infer<typeof ownershipSchema>): JSX.Element {
  return (
    <section id="yours" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      <Copy paragraphs={body} />
      <dl className="parts">
        {items.map((item) => (
          <div key={item.title}>
            <dt>{item.title}</dt>
            <dd>{item.text}</dd>
          </div>
        ))}
      </dl>
      {foundationLabel && (
        <p className="onward">
          <a href="/foundation#why">{foundationLabel}</a>
        </p>
      )}
    </section>
  );
}

/* ============ quick start ============ */

// One source for the on-page preview and the offline Markdown file. No
// form, analytics event or request to a Brain is needed to take a copy.
function Worksheet({
  title,
  prompts,
  download,
  formatLabel,
}: z.infer<typeof worksheetSchema>): JSX.Element {
  const markdown =
    [`# ${title}`, ...prompts.map((prompt) => `## ${prompt}`)].join("\n\n") +
    "\n\n";
  return (
    <div className="worksheet">
      <h3>
        <ChapterIcon name="file" />
        {title}
      </h3>
      {formatLabel && (
        <div className="note-format">
          <label>
            <input type="checkbox" aria-controls="note-source" />
            {formatLabel}
          </label>
          <pre id="note-source">{markdown}</pre>
        </div>
      )}
      <ol>
        {prompts.map((prompt) => (
          <li key={prompt}>{prompt}</li>
        ))}
      </ol>
      <a
        href={`data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`}
        download={`${title}.md`}
      >
        {download} <span aria-hidden="true">↓</span>
      </a>
    </div>
  );
}

function Quickstart({
  cap,
  headline,
  body,
  worksheets,
  code,
  options,
}: z.infer<typeof quickstartSchema>): JSX.Element {
  return (
    <section id="quickstart" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      <Copy paragraphs={body} />
      {worksheets.map((worksheet) => (
        <Worksheet key={worksheet.title} {...worksheet} />
      ))}
      {worksheets.length ? (
        <details className="setup">
          <summary>{code.title}</summary>
          <Code {...code} />
        </details>
      ) : (
        <Code {...code} />
      )}
      <div className="doors">
        {options.map((option) => (
          <a
            key={option.title}
            className={
              option.cta.href.startsWith("/work") ? "door door--work" : "door"
            }
            href={option.cta.href}
          >
            <span className="door__room">{option.cap}</span>
            <span className="door__title">{option.title}</span>
            <span className="door__text">{option.text}</span>
            <span className="door__go">{option.cta.label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

// The section ids are content identity. The old closing content stays in
// the content repository, unrouted; its doors are Quickstart's.
export const brainSections: SiteSectionGroup = sectionGroup("brain", {
  hero: defineSection(heroSchema, Hero, {
    title: "Hero",
    description: "The opening: intelligence of your own, and two doors",
  }),
  why: defineSection(chapterSchema, Why, {
    title: "Why a Brain",
    description: "What you know needs a home you own",
  }),
  capture: defineSection(exampleSchema, Answers, {
    title: "Answers",
    description: "Source-grounded answers through the brain and its clients",
  }),
  ask: defineSection(studioSchema, Capabilities, {
    title: "Capabilities",
    description:
      "Optional Studio views: label, caption and screenshot as ![alt](entity://image/<id>)",
  }),
  run: defineSection(layersSchema, Layers, {
    title: "You, Team, Network",
    description: "Individual, team and network ownership",
  }),
  connect: defineSection(exchangeSchema, Collective, {
    title: "Collective",
    description:
      "An exchange: a question, one or two alternative replies, then what stayed private",
  }),
  "your-data": defineSection(ownershipSchema, Ownership, {
    title: "Stays Yours",
    description: "Portable content, provider choice and open software",
  }),
  quickstart: defineSection(quickstartSchema, Quickstart, {
    title: "Quick Start",
    description: "The terminal and one or two ways to start",
  }),
});
