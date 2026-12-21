/** @jsxImportSource react */
import type { JSX } from "react";
import { defineSection, z, type SiteSectionDefinition } from "@rizom/site";
import { inline } from "../foundation/inline";
import { Arrow } from "../method/network";

const challengeSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.array(z.string()),
  privacy: z.string(),
  organization: z.string(),
  name: z.string(),
  email: z.string(),
  challenge: z.string(),
  placeholder: z.string(),
  submit: z.string(),
  // Starts the message on the contact form, for a visitor without the script.
  topic: z.string().min(1).max(200),
  confirmation: z.string(),
  error: z.string(),
  contact: z.string(),
});

/**
 * A challenge is a contact request (`/contact`), which keeps a name, an
 * address and a message: the page's script puts the organization at the head
 * of the message. The form needs the script for its token, so it stays hidden
 * until the script runs; without it, the page links the contact form.
 */
function Challenge(words: z.infer<typeof challengeSchema>): JSX.Element {
  const contact = `/contact?topic=${encodeURIComponent(words.topic)}`;
  return (
    <div className="method-page challenge-page">
      <link rel="stylesheet" href="/styles/method.css" precedence="page" />
      <script src="/method.js" defer />
      <section className="wrap columns section">
        <div className="intro">
          <p className="caption">{words.eyebrow}</p>
          <h1 id="challenge-title">{words.title}</h1>
          {words.body.map((p) => (
            <p key={p}>{inline(p)}</p>
          ))}
          <p className="privacy" id="challenge-privacy">
            {words.privacy}
          </p>
        </div>
        <div className="form">
          <form
            id="challenge"
            method="post"
            action="/contact"
            aria-labelledby="challenge-title"
            aria-describedby="challenge-privacy"
            hidden
          >
            <div className="form__step">
              <div className="form__field">
                <label htmlFor="challenge-organization">
                  {words.organization}
                </label>
                <input
                  id="challenge-organization"
                  name="organization"
                  type="text"
                  autoComplete="organization"
                  maxLength={160}
                  pattern=".*\S.*"
                  required
                  data-lead={words.organization}
                />
              </div>
              <div className="form__field">
                <label htmlFor="challenge-name">{words.name}</label>
                <input
                  id="challenge-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={120}
                  pattern=".*\S.*"
                  required
                />
              </div>
              <div className="form__field">
                <label htmlFor="challenge-email">{words.email}</label>
                <input
                  id="challenge-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </div>
              <div className="form__field">
                <label htmlFor="challenge-message">{words.challenge}</label>
                <textarea
                  id="challenge-message"
                  name="message"
                  rows={7}
                  maxLength={2000}
                  placeholder={words.placeholder}
                  required
                />
              </div>
            </div>
            <input
              className="form__trap"
              aria-hidden="true"
              tabIndex={-1}
              name="website"
              autoComplete="off"
            />
            <button type="submit" className="action">
              {words.submit}
              <Arrow />
            </button>
            <p className="form__error" role="alert" hidden>
              {words.error} <a href={contact}>{words.contact}</a>
            </p>
          </form>
          <p className="form__notice" tabIndex={-1} hidden>
            {words.confirmation}
          </p>
          <noscript>
            <a className="action" href={contact}>
              {words.contact}
            </a>
          </noscript>
        </div>
      </section>
    </div>
  );
}

export const challengeSection: SiteSectionDefinition = defineSection(
  challengeSchema,
  Challenge,
  {
    title: "Bring a challenge",
    description:
      "The form an organization brings its challenge to a meeting with",
  },
);
