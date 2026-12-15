/** @jsxImportSource react */
import type { JSX } from "react";
import {
  ASK_BOX_SCRIPT_PATH,
  ASK_FILL_ATTRIBUTE,
  AskBox,
  defineSection,
  z,
  type SectionDefinition,
} from "@rizom/site";

// Web Chat owns /ask, including its redirect to Studio when guests can't ask.
// Keep the handbook and its direct reading links available in either state.
export const ASK_PATH = "/ask-docs";

const askSchema: z.ZodObject<{
  kicker: z.ZodString;
  heading: z.ZodString;
  introduction: z.ZodString;
  placeholder: z.ZodString;
  notice: z.ZodString;
  unavailable: z.ZodString;
  about: z.ZodString;
  questionsHeading: z.ZodString;
  examples: z.ZodArray<
    z.ZodObject<{
      question: z.ZodString;
      section: z.ZodString;
      href: z.ZodString;
    }>
  >;
}> = z.object({
  kicker: z.string(),
  heading: z.string(),
  introduction: z.string(),
  placeholder: z.string(),
  notice: z.string(),
  unavailable: z.string(),
  about: z.string(),
  questionsHeading: z.string(),
  examples: z.array(
    z.object({
      question: z.string(),
      section: z.string(),
      href: z.string().regex(/^\/(docs|guides)\/[a-z0-9-]+(?:#[a-z0-9-]+)?$/),
    }),
  ),
});

type AskCopy = z.output<typeof askSchema>;

export const startingAsk: AskCopy = {
  kicker: "Rizom Brain handbook",
  heading: "Ask the Docs",
  introduction:
    "What are you trying to do? Ask the Docs Brain in your own words, then follow the sources back to the handbook.",
  placeholder: "What would you like to know?",
  notice:
    "Leave out private details. AI answers can be wrong, so check the sources.",
  unavailable:
    "Live questions are unavailable here. You can still follow the links below to read the handbook.",
  about: "I’m reading",
  questionsHeading: "Common questions",
  examples: [
    {
      question: "How do I get a Brain?",
      section: "Getting started",
      href: "/docs/getting-started",
    },
    {
      question: "Who can see my notes?",
      section: "Note visibility",
      href: "/docs/content-management#visibility",
    },
    {
      question: "Can I bring my existing Obsidian vault?",
      section: "Start with a new vault",
      href: "/guides/obsidian#start-with-a-new-vault",
    },
    {
      question: "How do I set up a Brain for my team?",
      section: "Choose a recipe",
      href: "/guides/self-hosting#choose-a-recipe",
    },
  ],
};

function DocsAsk(words: AskCopy): JSX.Element {
  return (
    <section className="dh da" aria-labelledby="da-title">
      <div className="dh-wrap da-page">
        <div className="da-desk" data-about={words.about}>
          <header className="dh-intro">
            <p className="dh-kicker">{words.kicker}</p>
            <h1 id="da-title">{words.heading}</h1>
            <p className="dh-lede da-live">{words.introduction}</p>
            <p className="dh-lede da-away">{words.unavailable}</p>
          </header>
          <a className="da-back" hidden>
            <span aria-hidden="true">← </span>
          </a>
          <AskBox prefix="da" placeholder={words.placeholder} />
          <p className="da-notice da-live">{words.notice}</p>
        </div>
        <div className="da-index">
          <h2 className="dh-kicker">{words.questionsHeading}</h2>
          <ul>
            {words.examples.map(({ question, section, href }) => (
              <li key={question}>
                <button type="button" {...{ [ASK_FILL_ATTRIBUTE]: question }}>
                  {question}
                </button>
                <span>{question}</span>
                <a href={href}>
                  {section} <span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <script defer src={ASK_BOX_SCRIPT_PATH} />
    </section>
  );
}

export const askSection: SectionDefinition = defineSection(askSchema, DocsAsk, {
  title: "Ask the Docs",
  description: "A question for the Docs Brain and short paths to the handbook.",
});
