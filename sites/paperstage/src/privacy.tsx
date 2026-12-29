/** @jsxImportSource react */
import type { JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";
import { Paragraph } from "./about";

const privacySchema: z.ZodObject<{
  heading: z.ZodString;
  paragraphs: z.ZodArray<z.ZodString>;
  parts: z.ZodArray<
    z.ZodObject<{
      heading: z.ZodString;
      items: z.ZodArray<z.ZodString>;
      paragraphs: z.ZodArray<z.ZodString>;
    }>
  >;
}> = z.object({
  heading: z.string(),
  /** What opens the page: who runs it, and that no account is needed. */
  paragraphs: z.array(z.string()),
  /** Each part: its heading, a list, then any text. */
  parts: z.array(
    z.object({
      heading: z.string(),
      items: z.array(z.string()),
      paragraphs: z.array(z.string()),
    }),
  ),
});
type Privacy = z.infer<typeof privacySchema>;

const HELLO = "[hello@paperstage.tech](mailto:hello@paperstage.tech)";

/** The privacy page's words, written to the brain once. */
export const privacyContent: Privacy = {
  heading: "Privacy at Paperstage",
  paragraphs: [
    `Paperstage is run by Yeehaa Holding B.V., Noordvest 30 B, 3111 PH Schiedam, the Netherlands (Chamber of Commerce 98269968). Questions or requests: ${HELLO}.`,
    "You don't need an account. You can write, play and share talks without giving us anything.",
  ],
  parts: [
    {
      heading: "What we keep, and why",
      items: [
        "Talks you make. The outline you write is stored so its link works. A talk nobody claims is deleted after 30 days.",
        "Your email address, only if you give it: to claim a talk, sign in, draw pictures, join the paid waitlist or get the newsletter. We use it to send you the link or code you asked for, and for what you signed up to. Sign-in and drawing links expire within 30 minutes.",
        "Questions you ask on About. They're sent to OpenAI to write the answer, and we keep them for up to 30 days to see what people ask and to keep costs in check.",
        "Consent records: when you agreed to a notice, and which version of it.",
        "Cookies only to make things work. One keeps you signed in for drawing and your paperstages, one holds a sign-in or drawing link while you wait for it, and one keeps a conversation going for an hour when you ask a question on About. No tracking cookies, no ad cookies.",
        "Drafts in your own browser. Your editor draft and your list of talks you made stay on your device.",
      ],
      paragraphs: [],
    },
    {
      heading: "Who else handles it",
      items: [
        "AI drafting. When you use “Write it for me”, “Tidy it into layers”, draw a picture or ask a question on About, your topic, outline or question is sent to OpenAI to generate the result. OpenAI doesn't use data sent through its API to train its models, and keeps it for up to 30 days for abuse monitoring.",
        "Email goes out through Resend.",
        "Hosting: the site runs on servers operated by Rizom B.V. at Hetzner in Germany.",
        "Visitor counts come from Cloudflare Web Analytics, which uses no cookies and doesn't track you across sites.",
        "Fonts are served by paperstage.tech itself.",
        "Imported decks never leave your device. PowerPoint and PDF files are read in your browser.",
      ],
      paragraphs: [],
    },
    {
      heading: "Your rights",
      items: [],
      paragraphs: [
        `You can ask to see, correct or delete what we hold about you, and unsubscribe from the newsletter at any time with the link in every email. Write to ${HELLO}. You can also complain to the Dutch Data Protection Authority (Autoriteit Persoonsgegevens).`,
      ],
    },
  ],
};

function PrivacyPage({ heading, paragraphs, parts }: Privacy): JSX.Element {
  return (
    <article className="ps-privacy">
      <h1>{heading}</h1>
      {paragraphs.map((paragraph) => (
        <Paragraph key={paragraph} text={paragraph} />
      ))}
      {parts.map((part) => (
        <section key={part.heading}>
          <h2>{part.heading}</h2>
          {part.items.length > 0 && (
            <ul>
              {part.items.map((item) => (
                <li key={item}>
                  <Paragraph text={item} />
                </li>
              ))}
            </ul>
          )}
          {part.paragraphs.map((paragraph) => (
            <Paragraph key={paragraph} text={paragraph} />
          ))}
        </section>
      ))}
    </article>
  );
}

export const privacySection: SectionDefinition = defineSection(
  privacySchema,
  PrivacyPage,
  {
    title: "Privacy",
    description:
      "The privacy page: who runs Paperstage, what it keeps and why, who else handles it, and your rights.",
  },
);

/** The privacy page on the paper: one readable column, a hairline between parts. */
export const privacyCSS = `
.ps-privacy { max-width: 42rem; margin: 2.5rem 0 1rem; }
.ps-privacy h1 { font-family: var(--font-heading); color: var(--color-heading); font-size: clamp(2rem, 5vw, 3rem); line-height: 1.1; margin: 0 0 1.2rem; }
.ps-privacy h2 { font-family: var(--font-heading); color: var(--color-heading); font-size: 1.5rem; line-height: 1.15; margin: 2.2rem 0 0.8rem; padding-top: 1.6rem; border-top: 1px solid var(--ps-line, var(--color-rule-strong)); }
.ps-privacy p { font-size: 1.05rem; line-height: 1.6; margin: 0 0 1rem; color: var(--color-text); }
.ps-privacy ul { margin: 0; padding-left: 1.2rem; list-style: disc outside; }
.ps-privacy li { margin: 0 0 1rem; font-size: 1.05rem; line-height: 1.6; }
.ps-privacy li p { margin: 0; }
.ps-privacy li::marker { color: var(--color-accent); }
.ps-privacy a { color: inherit; text-decoration: underline; text-decoration-color: var(--color-accent); text-underline-offset: 3px; }
`;
