/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import type { SiteSectionGroup } from "@rizom/site";
import { defineSection, sectionGroup, z } from "@rizom/site";
import { Glyph } from "../story/glyph";
import { inline } from "./inline";
import { FOUNDATION_STYLESHEET_PATH } from "./styles";

/**
 * The founding-supporters page: the ask beside the opening, the promises as
 * a numbered row, then each part with its heading on the left and what it
 * holds on the right, down to the pledge form. The signature under it is the
 * reading pages' close.
 */

const doorSchema = z.object({ label: z.string(), href: z.string() });
const termSchema = z.object({ term: z.string(), text: z.string() });
const glyphSchema = z.enum(["file", "link", "person", "team", "network"]);
const pictureSchema = termSchema.extend({ glyph: glyphSchema });

const Eyebrow = ({ children }: { children: string }): JSX.Element => (
  <p className="sup-eyebrow">{children}</p>
);

const Picture = ({
  name,
}: {
  name: z.infer<typeof glyphSchema>;
}): JSX.Element => (
  <svg className="sup-pic" viewBox="0 0 24 24" aria-hidden="true">
    <Glyph name={name} />
  </svg>
);

/** A part of the page: its heading on the left, what it holds on the right. */
function Part({
  label,
  heading,
  intro = "",
  kind,
  children,
}: {
  label: string;
  heading: string;
  intro?: string;
  kind: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section className={`sup-sec sup-${kind}`}>
      <div className="sup-sec__head">
        <Eyebrow>{label}</Eyebrow>
        <h2>{heading}</h2>
        {intro && <p>{inline(intro)}</p>}
      </div>
      <div className="sup-sec__body">{children}</div>
    </section>
  );
}

/* ============ the opening, with the ask ============ */

const openingSchema = z.object({
  label: z.string(),
  title: z.string(),
  lede: z.string(),
  body: z.array(z.string()).default([]),
  ask: z.object({
    label: z.string(),
    sum: z.string(),
    text: z.string(),
    pledge: doorSchema,
    note: z.string(),
    more: doorSchema,
  }),
});

function Opening({
  label,
  title,
  lede,
  body,
  ask,
}: z.infer<typeof openingSchema>): JSX.Element {
  return (
    <section className="sup-hero">
      <link
        rel="stylesheet"
        href={FOUNDATION_STYLESHEET_PATH}
        precedence="page"
      />
      <div className="sup-hero__words">
        <Eyebrow>{label}</Eyebrow>
        <h1>{title}</h1>
        <p className="sup-lede">{inline(lede)}</p>
        {body.map((paragraph) => (
          <p key={paragraph}>{inline(paragraph)}</p>
        ))}
      </div>
      <aside className="sup-ask">
        <Eyebrow>{ask.label}</Eyebrow>
        <p className="sup-ask__sum">{ask.sum}</p>
        <p>{inline(ask.text)}</p>
        <a className="sup-button" href={ask.pledge.href}>
          {ask.pledge.label}
        </a>
        <p className="sup-ask__note">
          {inline(ask.note)} <a href={ask.more.href}>{ask.more.label}</a>
        </p>
      </aside>
    </section>
  );
}

/* ============ the promises, as a numbered row ============ */

const promisesSchema = z.object({
  heading: z.string(),
  lede: z.string().default(""),
  items: z.array(termSchema).min(1),
  closing: z.string().default(""),
});

function Promises({
  heading,
  lede,
  items,
  closing,
}: z.infer<typeof promisesSchema>): JSX.Element {
  return (
    <section className="sup-goals" id="goals">
      {lede && <Eyebrow>{lede}</Eyebrow>}
      <h2>{heading}</h2>
      <dl>
        {items.map((item, index) => (
          <div className="sup-goal" key={item.term}>
            <span>{String(index + 1).padStart(2, "0")}</span>
            <dt>{item.term}</dt>
            <dd>{inline(item.text)}</dd>
          </div>
        ))}
      </dl>
      {closing && <p className="sup-goals__foot">{inline(closing)}</p>}
    </section>
  );
}

/* ============ a statement, and what follows from it ============ */

const statementSchema = z.object({
  label: z.string(),
  heading: z.string(),
  statement: z.string(),
  body: z.array(z.string()).default([]),
});

function Statement({
  label,
  heading,
  statement,
  body,
}: z.infer<typeof statementSchema>): JSX.Element {
  return (
    <Part kind="why" label={label} heading={heading}>
      <p className="sup-statement">{inline(statement)}</p>
      {body.map((paragraph) => (
        <p key={paragraph}>{inline(paragraph)}</p>
      ))}
    </Part>
  );
}

/* ============ rows and cards, each under its pictogram ============ */

const picturesSchema = z.object({
  label: z.string(),
  heading: z.string(),
  intro: z.string().default(""),
  items: z.array(pictureSchema).min(1),
});
type Pictures = z.infer<typeof picturesSchema>;

function Rows({ label, heading, intro, items }: Pictures): JSX.Element {
  return (
    <Part kind="get" label={label} heading={heading} intro={intro}>
      <ul>
        {items.map((item) => (
          <li key={item.term}>
            <Picture name={item.glyph} />
            <div>
              <h3>{item.term}</h3>
              <p>{inline(item.text)}</p>
            </div>
          </li>
        ))}
      </ul>
    </Part>
  );
}

function Cards({ label, heading, intro, items }: Pictures): JSX.Element {
  return (
    <Part kind="ways" label={label} heading={heading} intro={intro}>
      <div className="sup-cards">
        {items.map((item) => (
          <article key={item.term}>
            <Picture name={item.glyph} />
            <h3>{item.term}</h3>
            <p>{inline(item.text)}</p>
          </article>
        ))}
      </div>
    </Part>
  );
}

/* ============ figures, what stands behind them, and where to check ============ */

const proofSchema = z.object({
  label: z.string(),
  heading: z.string(),
  intro: z.string().default(""),
  figures: z
    .array(
      z.object({ figure: z.string(), label: z.string(), note: z.string() }),
    )
    .default([]),
  items: z.array(termSchema).default([]),
  doors: z.array(doorSchema).default([]),
});

function Proof({
  label,
  heading,
  intro,
  figures,
  items,
  doors,
}: z.infer<typeof proofSchema>): JSX.Element {
  return (
    <Part kind="trust" label={label} heading={heading} intro={intro}>
      {figures.length > 0 && (
        <div className="sup-stats">
          {figures.map((entry) => (
            <div key={entry.label}>
              <b>{entry.figure}</b>
              <span>{entry.label}</span>
              <small>{entry.note}</small>
            </div>
          ))}
        </div>
      )}
      {items.map((item) => (
        <div className="sup-proof" key={item.term}>
          <h3>{item.term}</h3>
          <p>{inline(item.text)}</p>
        </div>
      ))}
      {doors.length > 0 && (
        <p className="sup-links">
          {doors.map((door) => (
            <a key={door.href + door.label} href={door.href}>
              {door.label}
            </a>
          ))}
        </p>
      )}
    </Part>
  );
}

/* ============ the pledge form ============ */

const pledgeSchema = z.object({
  label: z.string(),
  heading: z.string(),
  body: z.array(z.string()).default([]),
  privacy: z.string(),
  form: z.object({
    kind: z.string(),
    kinds: z.array(z.string()).min(1),
    name: z.string(),
    organization: z.string(),
    email: z.string(),
    message: z.string(),
    placeholder: z.string().default(""),
    submit: z.string(),
    topic: z.string(),
    confirmation: z.string(),
    error: z.string(),
    contact: z.string(),
  }),
});

/**
 * The pledge goes to the brain's contact form at /contact, which takes a
 * name, an email and a message, and only with the token its own page issues.
 * The page's script asks for that token and sends who the visitor writes for
 * and their fund or organization as the first lines of the message. Until
 * the script runs the form stays closed and the link to /contact stands in
 * its place: that form works without script.
 */
function Pledge({
  label,
  heading,
  body,
  privacy,
  form,
}: z.infer<typeof pledgeSchema>): JSX.Element {
  const contact = `/contact?topic=${encodeURIComponent(form.topic)}`;
  return (
    <section className="sup-pledge" id="pledge">
      <div className="sup-pledge__words">
        <Eyebrow>{label}</Eyebrow>
        <h2 id="pledge-title">{heading}</h2>
        {body.map((paragraph) => (
          <p key={paragraph}>{inline(paragraph)}</p>
        ))}
        <p className="sup-pledge__note" id="pledge-privacy">
          {privacy}
        </p>
      </div>
      <div className="sup-pledge__form">
        <form
          id="pledge-form"
          method="post"
          action="/contact"
          aria-labelledby="pledge-title"
          aria-describedby="pledge-privacy"
          data-topic={form.topic}
          hidden
        >
          <div className="sup-field">
            <label htmlFor="pledge-kind">{form.kind}</label>
            <select id="pledge-kind" name="kind" data-lead={form.kind}>
              {form.kinds.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </div>
          <div className="sup-field">
            <label htmlFor="pledge-name">{form.name}</label>
            <input
              id="pledge-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={120}
              pattern=".*\S.*"
              required
            />
          </div>
          <div className="sup-field">
            <label htmlFor="pledge-organization">{form.organization}</label>
            <input
              id="pledge-organization"
              name="organization"
              type="text"
              autoComplete="organization"
              maxLength={200}
              data-lead={form.organization}
            />
          </div>
          <div className="sup-field">
            <label htmlFor="pledge-email">{form.email}</label>
            <input
              id="pledge-email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
            />
          </div>
          <div className="sup-field">
            <label htmlFor="pledge-message">{form.message}</label>
            <textarea
              id="pledge-message"
              name="message"
              rows={5}
              maxLength={3400}
              placeholder={form.placeholder}
            />
          </div>
          <input
            className="sup-trap"
            aria-hidden="true"
            tabIndex={-1}
            name="website"
            autoComplete="off"
          />
          <button type="submit" className="sup-button">
            {form.submit}
          </button>
          <p className="sup-pledge__error form__error" role="alert" hidden>
            {form.error} <a href={contact}>{form.contact}</a>
          </p>
        </form>
        <p className="sup-pledge__notice form__notice" tabIndex={-1} hidden>
          {form.confirmation}
        </p>
        <noscript>
          <a className="sup-button" href={contact}>
            {form.contact}
          </a>
        </noscript>
      </div>
      <script src="/method.js" defer />
    </section>
  );
}

export const supportSections: SiteSectionGroup = sectionGroup("support", {
  opening: defineSection(openingSchema, Opening, {
    title: "Opening",
    description: "The page's title and opening words, beside the ask",
  }),
  promises: defineSection(promisesSchema, Promises, {
    title: "Promises",
    description: "What is promised, as a numbered row",
  }),
  statement: defineSection(statementSchema, Statement, {
    title: "Statement",
    description: "One sentence set large, and the paragraphs after it",
  }),
  rows: defineSection(picturesSchema, Rows, {
    title: "Rows",
    description: "Rows, each with a pictogram, a title and its text",
  }),
  cards: defineSection(picturesSchema, Cards, {
    title: "Cards",
    description: "Cards side by side, each under a pictogram",
  }),
  proof: defineSection(proofSchema, Proof, {
    title: "Proof",
    description: "Figures, what stands behind them and where to check",
  }),
  pledge: defineSection(pledgeSchema, Pledge, {
    title: "Pledge",
    description: "The pledge form, and what a visitor reads beside it",
  }),
});
