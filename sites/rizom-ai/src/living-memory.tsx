/** @jsxImportSource react */
import type { JSX } from "react";
import { defineSection, sectionGroup, z } from "@rizom/site";
import type { SiteSectionGroup } from "@rizom/site";
import { renderHighlightedText } from "./rizom";
import { ctaSchema } from "./shared";
import { emphasize } from "./story/emphasis";

/**
 * The former homepage's chapters: the science, the shift, the organism, where
 * this goes and the two ways in. The homepage now tells the Brain story and
 * keeps where this goes (see ./routes); the science is told on rizom.work.
 * The opening is its own template (see ./opening). Each section is authored from one zod schema;
 * copy is content-driven, stored as markdown in
 * rizom-content/site-content/living-memory, and the section ids stay stable.
 */

const lead = {
  cap: z.string(),
  claim: z.string(),
  body: z.array(z.string()).min(1),
};
function Copy({ paragraphs }: { paragraphs: string[] }): JSX.Element {
  return (
    <>
      {paragraphs.map((paragraph) => (
        <p key={paragraph}>
          {renderHighlightedText(
            paragraph,
            "font-medium not-italic text-theme",
          )}
        </p>
      ))}
    </>
  );
}

/* ============ the science ============ */

const dimensionSchema = z.object({
  name: z.string(),
  title: z.string(),
  emphasis: z.string(),
  text: z.string(),
});
const scienceSchema = z.object({
  ...lead,
  dimensions: z.array(dimensionSchema).length(3),
});
function ScienceSection({
  cap,
  claim,
  body,
  dimensions,
}: z.infer<typeof scienceSchema>): JSX.Element {
  return (
    <section id="science" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(claim)}</h2>
      <Copy paragraphs={body} />
      <dl className="dims">
        {dimensions.map((dimension) => (
          <div key={dimension.name}>
            <dt>{dimension.name}</dt>
            <dd>{dimension.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ============ the shift ============ */

const turnSchema = z.object({
  cap: z.string(),
  quote: z.string(),
  emphasis: z.string(),
  body: z.array(z.string()).min(1),
});
function TurnSection({
  cap,
  quote,
  emphasis,
  body,
}: z.infer<typeof turnSchema>): JSX.Element {
  return (
    <section id="turn" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>
        {quote} <em>{emphasis}</em>
      </h2>
      <Copy paragraphs={body} />
    </section>
  );
}

/* ============ one organism: the site's rooms ============ */

const growthSchema = z.object({
  cap: z.string(),
  claim: z.string(),
  stages: z
    .array(z.object({ key: z.string(), title: z.string(), text: z.string() }))
    .length(3),
});
// The three parts are the site's rooms; the network is the opening above.
const ROOMS: Record<string, string> = {
  You: "/brain",
  Team: "/work",
  Network: "/ask",
};
function GrowthSection({
  cap,
  claim,
  stages,
}: z.infer<typeof growthSchema>): JSX.Element {
  return (
    <section id="growth" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(claim)}</h2>
      <dl className="parts">
        {stages.map((stage) => {
          const href = ROOMS[stage.key];
          return (
            <div key={stage.key}>
              <dt>{href ? <a href={href}>{stage.title}</a> : stage.title}</dt>
              <dd>{stage.text}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/* ============ where this goes ============ */

const arcSchema = z.object({
  cap: z.string(),
  claim: z.string(),
  introduction: z.string().default(""),
  rows: z
    .array(
      z.object({
        no: z.string(),
        kicker: z.string(),
        title: z.string(),
        text: z.string(),
        meta: z.string(),
      }),
    )
    .length(3),
  goalsLabel: z.string().trim().default(""),
});
function ArcSection({
  cap,
  claim,
  introduction,
  rows,
  goalsLabel,
}: z.infer<typeof arcSchema>): JSX.Element {
  return (
    <section id="arc" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(claim)}</h2>
      {introduction && <p>{emphasize(introduction)}</p>}
      <dl className="parts">
        {rows.map((row) => (
          <div key={row.no}>
            <dt>
              {row.title} <span className="status">{row.meta}</span>
            </dt>
            <dd>{row.text}</dd>
          </div>
        ))}
      </dl>
      {goalsLabel && (
        <p className="onward">
          <a href="/common-sense#goals">{goalsLabel}</a>
        </p>
      )}
    </section>
  );
}

/* ============ two ways in ============ */

const doorsSchema = z.object({
  ...lead,
  doors: z
    .array(
      z.object({
        room: z.enum(["work", "platform"]),
        key: z.string(),
        title: z.string(),
        text: z.string(),
        cta: ctaSchema,
      }),
    )
    .length(2),
});
function DoorsSection({
  cap,
  claim,
  body,
  doors,
}: z.infer<typeof doorsSchema>): JSX.Element {
  return (
    <section id="doors" className="chapter">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(claim)}</h2>
      <Copy paragraphs={body} />
      <div className="doors">
        {doors.map((door) => (
          <a
            key={door.key}
            className={door.room === "work" ? "door door--work" : "door"}
            href={door.cta.href}
          >
            <span className="door__room">{door.key}</span>
            <span className="door__title">{door.title}</span>
            <span className="door__text">{door.text}</span>
            <span className="door__go">{door.cta.label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ============ the living-memory section group ============ */

export const livingMemorySections: SiteSectionGroup = sectionGroup(
  "living-memory",
  {
    science: defineSection(scienceSchema, ScienceSection, {
      title: "Science",
      description: "Transactive memory and its three dimensions",
    }),
    turn: defineSection(turnSchema, TurnSection, {
      title: "Turn",
      description: "The shift to hybrid teams",
    }),
    growth: defineSection(growthSchema, GrowthSection, {
      title: "Growth",
      description: "One organism: the brain, the practice and the network",
    }),
    arc: defineSection(arcSchema, ArcSection, {
      title: "Arc",
      description: "Measure, connect, coordinate, with honest status labels",
    }),
    doors: defineSection(doorsSchema, DoorsSection, {
      title: "Doors",
      description: "A Knowledge Audit or the open-source platform",
    }),
  },
);
