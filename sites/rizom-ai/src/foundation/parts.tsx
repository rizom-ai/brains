/** @jsxImportSource react */
import type { JSX, ReactNode } from "react";
import { z } from "@rizom/site";
import { Glyph } from "../story/glyph";
import { inline } from "./inline";

/**
 * What the pages told in parts share: the supporters page, the activities
 * and a lab's own page. Styled by ./styles.
 */

type DoorSchema = z.ZodObject<{ label: z.ZodString; href: z.ZodString }>;
type TermSchema = z.ZodObject<{ term: z.ZodString; text: z.ZodString }>;
type GlyphSchema = z.ZodEnum<{
  file: "file";
  link: "link";
  person: "person";
  team: "team";
  network: "network";
}>;

export const doorSchema: DoorSchema = z.object({
  label: z.string(),
  href: z.string(),
});
export const termSchema: TermSchema = z.object({
  term: z.string(),
  text: z.string(),
});
const glyphSchema: GlyphSchema = z.enum([
  "file",
  "link",
  "person",
  "team",
  "network",
]);
export const pictureSchema: z.ZodObject<
  TermSchema["shape"] & { glyph: GlyphSchema }
> = termSchema.extend({ glyph: glyphSchema });

export const Eyebrow = ({ children }: { children: string }): JSX.Element => (
  <p className="sup-eyebrow">{children}</p>
);

export const Picture = ({
  name,
}: {
  name: z.infer<GlyphSchema>;
}): JSX.Element => (
  <svg className="sup-pic" viewBox="0 0 24 24" aria-hidden="true">
    <Glyph name={name} />
  </svg>
);

/** A part of the page: its heading on the left, what it holds on the right. */
export function Part({
  id,
  label,
  heading,
  intro = "",
  kind,
  children,
}: {
  id?: string;
  label: string;
  heading: string;
  intro?: string;
  kind: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section className={`sup-sec sup-${kind}`} id={id}>
      <div className="sup-sec__head">
        <Eyebrow>{label}</Eyebrow>
        <h2>{heading}</h2>
        {intro && <p>{inline(intro)}</p>}
      </div>
      <div className="sup-sec__body">{children}</div>
    </section>
  );
}
