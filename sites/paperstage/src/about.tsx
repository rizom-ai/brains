/** @jsxImportSource react */
import type { JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";

const introSchema: z.ZodObject<{
  heading: z.ZodString;
  paragraphs: z.ZodArray<z.ZodString>;
  links: z.ZodArray<z.ZodObject<{ label: z.ZodString; href: z.ZodString }>>;
}> = z.object({
  heading: z.string(),
  paragraphs: z.array(z.string()),
  links: z.array(z.object({ label: z.string(), href: z.string() })),
});
type Intro = z.infer<typeof introSchema>;

/**
 * The About page's opening, written to the brain once: what paperstage is,
 * who makes it, and where its library lives.
 */
export const introContent: Intro = {
  heading: "About Paperstage",
  paragraphs: [
    "Paperstage turns a markdown outline into a presentation in layers: screens that slide in and keep their place, turn over, and open onto the detail behind them. Write one here, or in any editor, then present it, send its link, save it as a PDF or download it as one file that plays offline.",
    "Paperstage is made by [yeehaa](https://yeehaa.io). paperstage.tech is powered by [Rizom Brain](https://rizom.ai): it writes outlines with you, draws the cut-outs, and answers questions about your talk below.",
    "The player is an open-source library, Apache-2.0, so a paperstage can play on any site. Making and giving a talk is free; [Pricing](/pricing) says what the paid plan adds, and how it keeps Paperstage maintained.",
  ],
  links: [
    {
      label: "How Paperstage works: the tutorial",
      href: "/paperstage/tutorial",
    },
    {
      label: "The paperstage library on GitHub",
      href: "https://github.com/yeehaa123/paperstage",
    },
  ],
};

/** A web, mail or site address a paragraph may link to; nothing else is a link. */
const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\/[^\s)]*)\)/g;

/** A paragraph, its `[text](address)` links as links and the rest as text. */
export function Paragraph({ text }: { text: string }): JSX.Element {
  const parts: (string | JSX.Element)[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    parts.push(text.slice(last, match.index));
    parts.push(
      <a key={match.index} href={match[2]}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return <p>{parts}</p>;
}

function AboutIntro({ heading, paragraphs, links }: Intro): JSX.Element {
  return (
    <section className="paperstage-about">
      <h1>{heading}</h1>
      {paragraphs.map((paragraph) => (
        <Paragraph key={paragraph} text={paragraph} />
      ))}
      {links.length > 0 && (
        <ul className="paperstage-about__links">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const introSection: SectionDefinition = defineSection(
  introSchema,
  AboutIntro,
  {
    title: "About",
    description:
      "The About page's opening: what paperstage is, who makes it, and links such as its library.",
  },
);

export const aboutCSS = `
.paperstage-about { max-width: 42rem; margin: 2.5rem 0 1rem; }
.paperstage-about h1 { font-family: var(--font-heading); color: var(--color-heading); font-size: clamp(2rem, 5vw, 3rem); line-height: 1.1; margin: 0 0 1.2rem; }
.paperstage-about p { font-size: 1.1rem; line-height: 1.6; margin: 0 0 1rem; color: var(--color-text); }
.paperstage-about p a { color: inherit; text-decoration: underline; text-decoration-color: var(--color-accent); text-underline-offset: 3px; }
.paperstage-about__links { list-style: none; padding: 0; margin: 1.2rem 0 0; font-family: var(--font-sans); font-size: 1rem; }
.paperstage-about__links a { color: var(--color-text); text-decoration: underline; text-decoration-color: var(--color-accent); text-underline-offset: 3px; }
`;
