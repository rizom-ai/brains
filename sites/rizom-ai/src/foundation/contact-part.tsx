/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import { z } from "@rizom/site";
import { inline } from "./inline";
import { Eyebrow } from "./parts";

/** The words every form here needs around its own fields. */
export const contactFormSchema: z.ZodObject<{
  submit: z.ZodString;
  topic: z.ZodString;
  confirmation: z.ZodString;
  error: z.ZodString;
  contact: z.ZodString;
}> = z.object({
  submit: z.string(),
  // Starts the message, and the one on the contact form without the script.
  topic: z.string(),
  confirmation: z.string(),
  error: z.string(),
  contact: z.string(),
});

export function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className="sup-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

interface TextField {
  id: string;
  label: string;
}

export const NameField = ({ id, label }: TextField): JSX.Element => (
  <Field id={id} label={label}>
    <input
      id={id}
      name="name"
      type="text"
      autoComplete="name"
      maxLength={120}
      pattern=".*\S.*"
      required
    />
  </Field>
);

export const EmailField = ({ id, label }: TextField): JSX.Element => (
  <Field id={id} label={label}>
    <input
      id={id}
      name="email"
      type="email"
      autoComplete="email"
      maxLength={254}
      required
    />
  </Field>
);

/** Sent as a line at the head of the message. */
export const OrganizationField = ({
  id,
  label,
  required = false,
}: TextField & { required?: boolean }): JSX.Element => (
  <Field id={id} label={label}>
    <input
      id={id}
      name="organization"
      type="text"
      autoComplete="organization"
      maxLength={200}
      pattern={required ? ".*\\S.*" : undefined}
      required={required}
      data-lead={label}
    />
  </Field>
);

/**
 * A part that closes on a form, its words on the left. It goes to the
 * brain's contact form at /contact, which takes a name, an email and a
 * message, and only with the token its own page issues. The page's script
 * asks for that token and sends every `data-lead` field as a first line of
 * the message. Until the script runs the form stays closed and the link to
 * /contact stands in its place: that form works without script.
 */
export function ContactPart({
  id,
  label,
  heading,
  body,
  privacy,
  form,
  children,
}: {
  id: string;
  label: string;
  heading: string;
  body: string[];
  privacy: string;
  form: z.infer<typeof contactFormSchema>;
  children: ReactNode;
}): JSX.Element {
  const contact = `/contact?topic=${encodeURIComponent(form.topic)}`;
  return (
    <section className="sup-pledge" id={id}>
      <div className="sup-pledge__words">
        <Eyebrow>{label}</Eyebrow>
        <h2 id={`${id}-title`}>{heading}</h2>
        {body.map((paragraph) => (
          <p key={paragraph}>{inline(paragraph)}</p>
        ))}
        <p className="sup-pledge__note" id={`${id}-privacy`}>
          {privacy}
        </p>
      </div>
      <div className="sup-pledge__form">
        <form
          id={`${id}-form`}
          method="post"
          action="/contact"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-privacy`}
          data-topic={form.topic}
          hidden
        >
          {children}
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
