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
    "Paperstage is made by Yeeha. paperstage.tech is powered by Rizom Brain: it writes outlines with you, draws the cut-outs, and answers questions about your talk below.",
    "The player is an open-source library, Apache-2.0, so a paperstage can play on any site.",
  ],
  links: [
    {
      label: "The paperstage library on GitHub",
      href: "https://github.com/yeehaa123/paperstage",
    },
  ],
};

function AboutIntro({ heading, paragraphs, links }: Intro): JSX.Element {
  return (
    <section className="paperstage-about">
      <h1>{heading}</h1>
      {paragraphs.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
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
.paperstage-about__links { list-style: none; padding: 0; margin: 1.2rem 0 0; font-family: var(--font-mono); font-size: var(--text-label-md); }
.paperstage-about__links a { color: var(--color-accent); }
`;
