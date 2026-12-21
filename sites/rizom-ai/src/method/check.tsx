/** @jsxImportSource react */
import type { JSX } from "react";
import {
  defineSection,
  z,
  type SectionMeta,
  type SiteSectionDefinition,
} from "@rizom/site";
import { inline } from "../foundation/inline";
import { AnswerMap, Arrow } from "./network";

const prompt = z.object({
  label: z.string(),
  question: z.string(),
  finding: z.string(),
  inquiry: z.string(),
  action: z.string(),
});
const checkSchema = z.object({
  cap: z.string(),
  title: z.string(),
  intro: z.string(),
  privacy: z.string(),
  options: z.object({
    yes: z.string(),
    partly: z.string(),
    no: z.string(),
    unsure: z.string(),
  }),
  dimensions: z
    .array(
      z.object({
        title: z.string(),
        strength: z.string(),
        prompts: z.array(prompt).length(2),
      }),
    )
    .length(3),
  controls: z.object({
    back: z.string(),
    next: z.string(),
    finish: z.string(),
    review: z.string(),
    reset: z.string(),
    of: z.string(),
  }),
  profile: z.string(),
  explanation: z.string(),
  invitation: z.object({
    title: z.string(),
    intro: z.string(),
    privacy: z.string(),
    name: z.string(),
    email: z.string(),
    submit: z.string(),
    topic: z.string().min(1).max(200),
    confirmation: z.string(),
    error: z.string(),
    contact: z.string(),
  }),
  worksheet: z.object({
    title: z.string(),
    intro: z.string(),
    download: z.string(),
    // The name the downloaded exercise is saved under.
    file: z.string().default("rizom-trace-one-decision.md"),
    questions: z.array(z.string()),
    followup: z.string(),
    fields: z.array(z.string()),
  }),
});

type CheckCopy = z.infer<typeof checkSchema>;

/** An independent contact request. No check input is a member of this form. */
function Introduction({
  words,
}: {
  words: CheckCopy["invitation"];
}): JSX.Element {
  return (
    <div className="handoff columns" id="handoff" hidden>
      <div>
        <h3 id="invite-title">{words.title}</h3>
        <p>{inline(words.intro)}</p>
        <p className="privacy" id="invite-privacy">
          {words.privacy}
        </p>
      </div>
      <div className="form">
        <form
          id="introduction"
          method="post"
          action="/contact"
          aria-labelledby="invite-title"
          aria-describedby="invite-privacy"
        >
          <div className="form__step">
            <div className="form__field">
              <label htmlFor="invite-name">{words.name}</label>
              <input
                id="invite-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={120}
                pattern=".*\S.*"
                required
              />
            </div>
            <div className="form__field">
              <label htmlFor="invite-email">{words.email}</label>
              <input
                id="invite-email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>
          </div>
          <input type="hidden" name="message" value={words.topic} />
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
            {words.error}{" "}
            <a href={`/contact?topic=${encodeURIComponent(words.topic)}`}>
              {words.contact}
            </a>
          </p>
        </form>
        <p className="form__notice" tabIndex={-1} hidden>
          {words.confirmation}
        </p>
      </div>
    </div>
  );
}

function Worksheet({ words }: { words: CheckCopy["worksheet"] }): JSX.Element {
  const markdown = [
    `# ${words.title}`,
    words.intro,
    ...words.questions.map((line) => `## ${line}`),
    words.followup,
    ...words.fields.map((label) => `${label}:`),
  ].join("\n\n");
  return (
    <details className="worksheet">
      <summary>{words.title}</summary>
      <div className="columns">
        <div className="intro">
          <p>{words.intro}</p>
          <div className="actions">
            <a
              className="action"
              download={words.file}
              href={`data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`}
            >
              {words.download}
              <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
                <path d="M12 2v13m-6-6 6 6 6-6M4 15v6h16v-6" />
              </svg>
            </a>
          </div>
        </div>
        <div>
          <ol className="prompts">
            {words.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ol>
          <p className="followup">{words.followup}</p>
        </div>
      </div>
    </details>
  );
}

/** Kept in the document, never posted to a quiz-result target. Only the
 * separate, opt-in invitation uses the Foundation's forms service. */
function Check({
  words,
  map,
}: {
  words: CheckCopy;
  map: JSX.Element;
}): JSX.Element {
  const { dimensions, options, controls } = words;
  return (
    <div className="method-page">
      <section id="exercise" className="exercise" aria-label={words.title}>
        <div className="wrap section">
          <div className="columns" id="check" hidden>
            <div className="intro">
              <p className="caption">{words.cap}</p>
              <h2 id="check-title" tabIndex={-1} data-profile={words.profile}>
                {words.title}
              </h2>
              <p id="context" data-profile={words.explanation}>
                {words.intro}
              </p>
              <div className="answer-map" aria-hidden="true">
                {map}
                <div className="check-key">
                  <span>
                    <b className="line" /> {options.yes}
                  </span>
                  <span>
                    <b className="line partial" /> {options.partly}
                  </span>
                  <span>
                    <b className="gap">×</b> {options.no}
                  </span>
                  <span>
                    <b className="unknown">?</b> {options.unsure}
                  </span>
                </div>
              </div>
            </div>
            <form
              id="test"
              method="dialog"
              autoComplete="off"
              aria-labelledby="dimension"
            >
              <div className="check-head">
                <h3 id="dimension" tabIndex={-1} aria-describedby="step" />
                <span id="step">
                  <span id="position" /> {controls.of} {dimensions.length}
                </span>
              </div>
              <div className="progress" aria-hidden="true">
                {dimensions.map((item) => (
                  <span key={item.title} />
                ))}
              </div>
              {dimensions.map(({ title, prompts }, i) => (
                <div key={title} data-dimension={title} hidden>
                  {prompts.map(
                    ({ label, question, finding, action, inquiry }, j) => {
                      const n = 2 * i + j + 1;
                      return (
                        <fieldset
                          key={n}
                          data-label={label}
                          data-finding={finding}
                          data-action={action}
                          data-inquiry={inquiry}
                          disabled
                        >
                          <legend>
                            <span className="q-number">0{n}</span>
                            {question}
                          </legend>
                          <div className="choices">
                            {Object.entries(options).map(([value, text]) => (
                              <label key={value}>
                                <input
                                  type="radio"
                                  name={`q${n}`}
                                  value={value}
                                  required
                                />
                                {text}
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      );
                    },
                  )}
                </div>
              ))}
              <div className="check-nav">
                <button type="button" className="link" id="back">
                  {controls.back}
                </button>
                <button type="submit" className="action">
                  <span id="advance" data-finish={controls.finish}>
                    {controls.next}
                  </span>
                  <Arrow />
                </button>
              </div>
              <p className="privacy">{words.privacy}</p>
            </form>
            <div id="profile" hidden>
              <div id="findings">
                {dimensions.map(({ title, strength }) => (
                  <div key={title} className="finding" data-strength={strength}>
                    <h3>{title}</h3>
                    <p className="reading">
                      <span />
                      <span />
                    </p>
                    <p className="advice" />
                  </div>
                ))}
              </div>
              <div className="check-nav">
                <button type="button" className="link" id="review">
                  {controls.review}
                </button>
                <button type="button" className="link" id="restart">
                  {controls.reset}
                </button>
              </div>
            </div>
          </div>
          <Introduction words={words.invitation} />
          <Worksheet words={words.worksheet} />
        </div>
      </section>
    </div>
  );
}

/** A memory check beside the small map its page draws the answers on. */
export function defineCheck(
  map: JSX.Element,
  meta: SectionMeta,
): SiteSectionDefinition {
  return defineSection(
    checkSchema,
    (words) => <Check words={words} map={map} />,
    meta,
  );
}

export const checkSection: SiteSectionDefinition = defineCheck(<AnswerMap />, {
  title: "Team memory check",
  description:
    "Six private questions, three readings, a separate introduction request and a team worksheet",
});
