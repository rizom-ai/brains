/** @jsxImportSource react */
import type { JSX } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteSectionDefinition,
  type SiteSectionGroup,
} from "@rizom/site";
import {
  ContactPart,
  contactFormSchema,
  EmailField,
  Field,
  NameField,
  OrganizationField,
} from "../foundation/contact-part";
import { inline } from "../foundation/inline";
import {
  doorSchema,
  Eyebrow,
  Part,
  Picture,
  pictureSchema,
  termSchema,
} from "../foundation/parts";
import { FOUNDATION_STYLESHEET_PATH } from "../foundation/styles";
import { EntryList } from "./list";

/**
 * The activities page: the way to its three parts beside the opening, then
 * the labs and the events, each with what is planned above what has been,
 * and the newest writing (see ./writing). A lab has a page of its own.
 */

const Styles = (): JSX.Element => (
  <link rel="stylesheet" href={FOUNDATION_STYLESHEET_PATH} precedence="page" />
);

/* ============ the activities ============ */

const openingSchema = z.object({
  label: z.string(),
  title: z.string(),
  lede: z.string(),
  parts: z.array(pictureSchema.extend({ href: z.string() })).min(1),
});

function Opening({
  label,
  title,
  lede,
  parts,
}: z.infer<typeof openingSchema>): JSX.Element {
  return (
    <section className="sup-hero">
      <Styles />
      <div className="sup-hero__words">
        <Eyebrow>{label}</Eyebrow>
        <h1>{title}</h1>
        <p className="sup-lede">{inline(lede)}</p>
      </div>
      <nav className="sup-ask act-index" aria-label="On this page">
        {parts.map((part) => (
          <a key={part.href} href={part.href}>
            <Picture name={part.glyph} />
            <span>
              <b>{part.term}</b>
              <small>{part.text}</small>
            </span>
            <i aria-hidden="true">↓</i>
          </a>
        ))}
      </nav>
    </section>
  );
}

const entrySchema = z.object({
  when: z.string(),
  title: z.string(),
  text: z.string().default(""),
  note: z.string().default(""),
  href: z.string().nullable().default(null),
});
const programSchema = z.object({
  label: z.string(),
  heading: z.string(),
  intro: z.string().default(""),
  upcomingLabel: z.string(),
  upcoming: z.array(entrySchema).default([]),
  doors: z.array(doorSchema).default([]),
  previousLabel: z.string(),
  previous: z.array(entrySchema).default([]),
});

/** One kind of activity: what is planned, how to join, and what has been. */
function defineProgram(
  id: string,
  meta: { title: string; description: string },
): SiteSectionDefinition {
  return defineSection(
    programSchema,
    (words: z.infer<typeof programSchema>): JSX.Element => (
      <Part
        id={id}
        kind="act"
        label={words.label}
        heading={words.heading}
        intro={words.intro}
      >
        {words.upcoming.length > 0 && (
          <div className="act-group">
            <p className="act-label">{words.upcomingLabel}</p>
            <EntryList entries={words.upcoming} />
          </div>
        )}
        {words.doors.length > 0 && (
          <p className="act-doors">
            {words.doors.map((door, index) => (
              <a
                key={door.href}
                className={index === 0 ? "sup-button" : "act-link"}
                href={door.href}
              >
                {door.label}
              </a>
            ))}
          </p>
        )}
        {words.previous.length > 0 && (
          <div className="act-group act-group--past">
            <p className="act-label">{words.previousLabel}</p>
            <EntryList entries={words.previous} />
          </div>
        )}
      </Part>
    ),
    meta,
  );
}

export const activitiesSections: SiteSectionGroup = sectionGroup("activities", {
  opening: defineSection(openingSchema, Opening, {
    title: "Opening",
    description: "The page's title, beside the way to its parts",
  }),
  labs: defineProgram("labs", {
    title: "Labs",
    description: "The labs, planned above finished",
  }),
  events: defineProgram("events", {
    title: "Events",
    description: "The events, planned above held",
  }),
});

/* ============ a lab's own page ============ */

const labOpeningSchema = z.object({
  label: z.string(),
  title: z.string(),
  lede: z.string(),
  body: z.array(z.string()).default([]),
  next: z.object({
    label: z.string(),
    date: z.string(),
    text: z.string(),
    door: doorSchema,
  }),
});

function LabOpening({
  label,
  title,
  lede,
  body,
  next,
}: z.infer<typeof labOpeningSchema>): JSX.Element {
  return (
    <section className="sup-hero">
      <Styles />
      <div className="sup-hero__words">
        <Eyebrow>{label}</Eyebrow>
        <h1>{title}</h1>
        <p className="sup-lede">{inline(lede)}</p>
        {body.map((paragraph) => (
          <p key={paragraph}>{inline(paragraph)}</p>
        ))}
      </div>
      <aside className="sup-ask">
        <Eyebrow>{next.label}</Eyebrow>
        <p className="lab-date">{next.date}</p>
        <p>{inline(next.text)}</p>
        <a className="sup-button" href={next.door.href}>
          {next.door.label}
        </a>
      </aside>
    </section>
  );
}

const stepsSchema = z.object({
  label: z.string(),
  heading: z.string(),
  items: z.array(termSchema.extend({ when: z.string() })).min(1),
});

function Steps({
  label,
  heading,
  items,
}: z.infer<typeof stepsSchema>): JSX.Element {
  return (
    <section className="sup-goals">
      <Eyebrow>{label}</Eyebrow>
      <h2>{heading}</h2>
      <dl>
        {items.map((item, index) => (
          <div className="sup-goal" key={item.term}>
            <span>{String(index + 1).padStart(2, "0")}</span>
            <dt>{item.term}</dt>
            <dd>
              <b className="lab-when">{item.when}</b>
              {inline(item.text)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const challengeSchema = z.object({
  label: z.string(),
  heading: z.string(),
  body: z.array(z.string()).default([]),
  privacy: z.string(),
  form: contactFormSchema.extend({
    organization: z.string(),
    name: z.string(),
    email: z.string(),
    challenge: z.string(),
    placeholder: z.string().default(""),
  }),
});

function Challenge({
  label,
  heading,
  body,
  privacy,
  form,
}: z.infer<typeof challengeSchema>): JSX.Element {
  return (
    <ContactPart
      id="challenge"
      label={label}
      heading={heading}
      body={body}
      privacy={privacy}
      form={form}
    >
      <OrganizationField
        id="challenge-organization"
        label={form.organization}
        required
      />
      <NameField id="challenge-name" label={form.name} />
      <EmailField id="challenge-email" label={form.email} />
      <Field id="challenge-message" label={form.challenge}>
        <textarea
          id="challenge-message"
          name="message"
          rows={5}
          maxLength={3400}
          placeholder={form.placeholder}
          required
        />
      </Field>
    </ContactPart>
  );
}

export const labSections: SiteSectionGroup = sectionGroup("lab", {
  opening: defineSection(labOpeningSchema, LabOpening, {
    title: "Opening",
    description: "The lab and who it is for, beside its next date",
  }),
  steps: defineSection(stepsSchema, Steps, {
    title: "Steps",
    description: "How the lab runs, as a numbered row with dates",
  }),
  challenge: defineSection(challengeSchema, Challenge, {
    title: "Bring a challenge",
    description: "The form an organization brings its challenge with",
  }),
});
