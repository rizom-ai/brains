/** @jsxImportSource react */
import type { JSX } from "react";
import type { SiteSectionGroup } from "@rizom/site";
import { defineSection, sectionGroup, z } from "@rizom/site";
import { renderHighlightedText } from "../rizom";
import { emphasize } from "../story/emphasis";
import { inline } from "./inline";
import { FOUNDATION_STYLESHEET_PATH } from "./styles";

/**
 * The Foundation's home, rizom.ai's homepage, told as a story beside its
 * drawing (see ./organism): the opening, the case, the writing, the mission,
 * events, the founding supporters, why a foundation and the board; the
 * layout closes it with the newsletter (see ../site-layout). Each
 * chapter is authored from one zod schema; its words live in the brain as
 * site-content/foundation/<chapter>.md and start from ./home-copy. The
 * writing chapter reads the archive (see ./writing-chapter); the events
 * chapter leads to /events, whose list is the `calendar` section here.
 */

const doorSchema = z.object({ label: z.string(), href: z.string() });

const ACCENT = "text-accent";

/* ============ the opening ============ */

const openingSchema = z.object({
  headline: z.string(),
  lede: z.string(),
  door: doorSchema,
});

/** The two halves of the name's promise, each in one bracket of the mark. */
function Opening({
  headline,
  lede,
  door,
}: z.infer<typeof openingSchema>): JSX.Element {
  const title = emphasize(headline);
  // Only bookend a two-part title. No assumptions about its words or language.
  const pair = title.length === 3 && title[0] && !title[2];
  return (
    <section id="foundation-opening" className="chapter" data-title="Rizom">
      <link
        rel="stylesheet"
        href={FOUNDATION_STYLESHEET_PATH}
        precedence="page"
      />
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
      <p className="lede">{lede}</p>
      <p className="doors-in">
        <a href={door.href}>{door.label}</a>
      </p>
    </section>
  );
}

/* ============ the case ============ */

const heroSchema = z.object({
  eyebrow: z.string(),
  headline: z.string(),
  lede: z.string(),
  body: z.array(z.string()).default([]),
  doors: z.array(doorSchema).default([]),
});

function Hero({
  eyebrow,
  headline,
  lede,
  body,
  doors,
}: z.infer<typeof heroSchema>): JSX.Element {
  return (
    <section id="foundation-hero" className="chapter">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{renderHighlightedText(headline, ACCENT)}</h1>
      <p className="lede">{lede}</p>
      {body.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <p className="doors-in">
        {doors.map((door) => (
          <a key={door.href + door.label} href={door.href}>
            {door.label}
          </a>
        ))}
      </p>
    </section>
  );
}

/* ============ events: the chapter, and the list on /events ============ */

const eventsSchema = z.object({
  cap: z.string(),
  headline: z.string(),
  intro: z.string(),
  more: doorSchema,
});

/** The home's events chapter: what the gatherings are, and the way to them. */
function Events({
  cap,
  headline,
  intro,
  more,
}: z.infer<typeof eventsSchema>): JSX.Element {
  return (
    <section id="events" className="chapter" data-title="Events">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      <p>{intro}</p>
      <p className="onward">
        <a href={more.href}>{more.label}</a>
      </p>
    </section>
  );
}

const gatheringSchema = z.object({
  kicker: z.string(),
  title: z.string(),
  text: z.string(),
  href: z.string().nullable().default(null),
});

const calendarSchema = z.object({
  cap: z.string(),
  headline: z.string(),
  intro: z.string(),
  items: z.array(gatheringSchema),
});

function GatheringBody({
  gathering,
}: {
  gathering: z.infer<typeof gatheringSchema>;
}): JSX.Element {
  return (
    <>
      <div className="piece__source">{gathering.kicker}</div>
      <div className="piece__copy">
        <h2>{gathering.title}</h2>
        <p>{gathering.text}</p>
      </div>
      {gathering.href && (
        <span aria-hidden="true" className="piece__arrow">
          ↗
        </span>
      )}
    </>
  );
}

/** /events: the one calendar, on the same thread as the writing. */
function Calendar({
  cap,
  headline,
  intro,
  items,
}: z.infer<typeof calendarSchema>): JSX.Element {
  return (
    <section id="events" className="archive">
      <link rel="stylesheet" href="/styles/writing.css" precedence="page" />
      <header className="archive__head">
        <p className="eyebrow">{cap}</p>
        <h1>{emphasize(headline)}</h1>
        <p className="lede">{intro}</p>
      </header>
      <ol className="thread-list">
        {items.map((gathering) => (
          <li key={gathering.title} className="piece piece--event">
            {gathering.href ? (
              <a href={gathering.href}>
                <GatheringBody gathering={gathering} />
              </a>
            ) : (
              <div>
                <GatheringBody gathering={gathering} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ============ the mission ============ */

const missionSchema = z.object({
  claim: z.string(),
  body: z.array(z.string()).default([]),
});

function Mission({ claim, body }: z.infer<typeof missionSchema>): JSX.Element {
  return (
    <section id="mission" className="chapter" data-title="Mission">
      <p className="pull">{renderHighlightedText(claim, ACCENT)}</p>
      {body.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </section>
  );
}

/* ============ founding supporters ============ */

const supportSchema = z.object({
  cap: z.string(),
  headline: z.string(),
  intro: z.string(),
  options: z.array(
    z.object({ name: z.string(), note: z.string(), text: z.string() }),
  ),
  aside: z.string(),
  pledge: doorSchema,
  onward: doorSchema.nullable().default(null),
});

function Support({
  cap,
  headline,
  intro,
  options,
  aside,
  pledge,
  onward,
}: z.infer<typeof supportSchema>): JSX.Element {
  return (
    <section id="support" className="chapter" data-title="Founding supporters">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      <p>{intro}</p>
      <dl className="parts">
        {options.map((option) => (
          <div key={option.name}>
            <dt>
              {option.name} <span className="status">{option.note}</span>
            </dt>
            <dd>{option.text}</dd>
          </div>
        ))}
      </dl>
      <p className="aside">{aside}</p>
      <a className="cta" href={pledge.href}>
        {pledge.label}
      </a>
      {onward && (
        <p className="onward">
          <a href={onward.href}>{onward.label}</a>
        </p>
      )}
    </section>
  );
}

/* ============ why a foundation ============ */

const whySchema = z.object({
  cap: z.string(),
  headline: z.string(),
  body: z.array(z.string()).min(1),
  figures: z.array(
    z.object({ figure: z.string(), label: z.string(), text: z.string() }),
  ),
});

function Why({
  cap,
  headline,
  body,
  figures,
}: z.infer<typeof whySchema>): JSX.Element {
  return (
    <section id="why" className="chapter" data-title="Why a foundation">
      <link
        rel="stylesheet"
        href={FOUNDATION_STYLESHEET_PATH}
        precedence="page"
      />
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      {body.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <dl className="figures">
        {figures.map((entry) => (
          <div key={entry.label}>
            <dt>{entry.figure}</dt>
            <dd>
              <b>{entry.label}</b>
              {inline(entry.text)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ============ the board ============ */

const boardSchema = z.object({
  cap: z.string(),
  headline: z.string(),
  /** What the board decides, under the headline. */
  text: z.string().default(""),
  members: z.array(z.object({ name: z.string(), role: z.string() })),
});

function Board({
  cap,
  headline,
  text,
  members,
}: z.infer<typeof boardSchema>): JSX.Element {
  return (
    <section id="board" className="chapter" data-title="The board">
      <p className="eyebrow">{cap}</p>
      <div className="board__words">
        <h2>{emphasize(headline)}</h2>
        {text && <p>{text}</p>}
      </div>
      <ul className="people">
        {members.map((member) => (
          <li key={member.name}>
            <b>{member.name}</b>
            <span>{member.role}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ============ how to follow ============ */

const followSchema = z.object({
  cap: z.string(),
  headline: z.string(),
  links: z.array(doorSchema),
});

function Follow({
  cap,
  headline,
  links,
}: z.infer<typeof followSchema>): JSX.Element {
  return (
    <section id="follow" className="chapter" data-title="Follow">
      <p className="eyebrow">{cap}</p>
      <h2>{emphasize(headline)}</h2>
      <p className="follow">
        {links.map((link) => (
          <a key={link.href + link.label} href={link.href}>
            {link.label}
          </a>
        ))}
      </p>
    </section>
  );
}

export const foundationSections: SiteSectionGroup = sectionGroup("foundation", {
  opening: defineSection(openingSchema, Opening, {
    title: "Opening",
    description:
      "The homepage's first screen: the two-part headline and one line",
  }),
  hero: defineSection(heroSchema, Hero, {
    title: "The case",
    description: "The case, the lede and the doors",
  }),
  mission: defineSection(missionSchema, Mission, {
    title: "Mission",
    description: "The mission, as a chapter of its own",
  }),
  events: defineSection(eventsSchema, Events, {
    title: "Events",
    description: "What the gatherings are, and the way to the events page",
  }),
  calendar: defineSection(calendarSchema, Calendar, {
    title: "Events",
    description:
      "The events page: the kinds of gathering, and their dates once set",
  }),
  support: defineSection(supportSchema, Support, {
    title: "Founding supporters",
    description: "The founding ask and the two ways to give",
  }),
  why: defineSection(whySchema, Why, {
    title: "Why a foundation",
    description: "Who owns what, and the figures that can be checked",
  }),
  board: defineSection(boardSchema, Board, {
    title: "The board",
    description: "The board by name and role",
  }),
  follow: defineSection(followSchema, Follow, {
    title: "Follow",
    description: "Where the Foundation's essays and research are published",
  }),
});
