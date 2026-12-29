import type { JSX } from "react";
import { defineSection, z, type SectionDefinition } from "@rizom/site";

/** Where the missing page sends a visitor on: the gallery. */
const GALLERY = "/paperstages";

const notFoundSchema: z.ZodObject<{
  heading: z.ZodString;
  text: z.ZodString;
  button: z.ZodString;
}> = z.object({
  heading: z.string(),
  text: z.string(),
  button: z.string(),
});
type NotFoundWords = z.infer<typeof notFoundSchema>;

/** The missing page's starting words, written to the brain once. */
export const notFoundContent: NotFoundWords = {
  heading: "Nothing here",
  text: "This address names no page. The gallery has every paperstage.",
  button: "Go to the gallery",
};

/**
 * A path the site has no page for, on the paper under the one bar: a serif
 * title, a line, and the gallery as a secondary way on, since Write one is
 * the bar's primary.
 */
export function NotFound({
  heading,
  text,
  button,
}: NotFoundWords): JSX.Element {
  return (
    <section className="ps-missing">
      <h1>{heading}</h1>
      <p>{text}</p>
      <a className="ps-btn ps-btn--secondary" href={GALLERY}>
        {button}
      </a>
    </section>
  );
}

export const notFoundSection: SectionDefinition = defineSection(
  notFoundSchema,
  NotFound,
  {
    title: "Missing page",
    description:
      "The page for an address the site has no page for: its title, its line and the button to the gallery.",
  },
);

/** The missing page's styles, over the paper the bar brings (the button). */
export const notFoundCSS: string = `
.ps-missing { max-width: 36rem; padding: clamp(2.5rem, 8vw, 5rem) 0 1rem; }
.ps-missing h1 { margin: 0 0 0.6rem; font: 700 clamp(1.9rem, 5vw, 2.4rem)/1.1 var(--font-heading); color: var(--color-text); }
.ps-missing p { margin: 0 0 1.4rem; font: 400 1.05rem/1.5 var(--font-sans); color: var(--color-text-muted); }
`;
