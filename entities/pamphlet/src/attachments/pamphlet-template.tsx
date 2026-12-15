import type { JSX } from "react";
import { MarkdownContent } from "@rizom/brain-ui";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import { pamphletLayoutScript } from "./pamphlet-layout-script";

/** A pamphlet's PDF is its printable, as a post's or a project's is. */
export const PAMPHLET_PRINTABLE_ATTACHMENT_TYPE = "printable";
export const PAMPHLET_PRINTABLE_TEMPLATE_NAME = "pamphlet:printable";

export const pamphletPrintableSchema: z.ZodObject<{
  title: z.ZodString;
  body: z.ZodString;
  subtitle: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  author: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  date: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  brandLabel: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}> = z.object({
  title: z.string().min(1),
  body: z.string(),
  subtitle: z.string().nullable().default(null),
  author: z.string().nullable().default(null),
  date: z.string().nullable().default(null),
  brandLabel: z.string().nullable().default(null),
});

export type PamphletPrintableData = z.output<typeof pamphletPrintableSchema>;

/** What the provider builds; absent fields print as nothing. */
export type PamphletPrintableInput = z.input<typeof pamphletPrintableSchema>;

/** Type scales the layout may set the text in, largest first. */
export const PAMPHLET_MAX_SCALE = 1.12;
export const PAMPHLET_MIN_SCALE = 0.88;
export const PAMPHLET_SCALE_STEP = 0.02;

/** A pamphlet as a folded A5 booklet: cover, text pages and back. */
export const pamphletPrintableTemplate: Template =
  createTemplate<PamphletPrintableData>({
    name: "printable",
    description:
      "A pamphlet as a folded A5 PDF: cover, text pages and back, a multiple of four pages",
    schema: pamphletPrintableSchema,
    requiredPermission: "public",
    layout: { formats: { pdf: PamphletPrintable } },
  });

/** A stated date as the title page prints it, or as stated when unreadable. */
function printedDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

const PAMPHLET_CSS = `
@import url("https://fonts.googleapis.com/css2?family=Libre+Caslon+Display&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&display=swap");
@page { size: 148mm 210mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #d9d0bf; }
.pamphlet {
  --ink: #1b1813;
  --paper: #f6f0e3;
  --rust: #a8461f;
  --brass: #b8955a;
  --muted: #6e6253;
  --pamphlet-scale: 1;
  color: var(--ink);
  font-family: "Libre Caslon Text", Georgia, serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.pamphlet-source { display: none; }
.pamphlet-page {
  position: relative;
  box-sizing: border-box;
  width: 148mm;
  height: 210mm;
  overflow: hidden;
  background: var(--paper);
  break-after: page;
}
.pamphlet-page:last-child { break-after: auto; }

/* Cover: a title page set on ink, framed in brass. */
.pamphlet-cover, .pamphlet-back { background: var(--ink); color: var(--paper); }
.pamphlet-cover-frame {
  position: absolute;
  inset: 9mm;
  border: 0.6pt solid var(--brass);
  outline: 0.6pt solid var(--brass);
  outline-offset: -2.2mm;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 18mm 13mm 14mm;
  text-align: center;
}
.pamphlet-brand {
  margin: 0;
  font-size: 7.5pt;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: var(--brass);
}
.pamphlet-title {
  margin: 0;
  font-family: "Libre Caslon Display", Georgia, serif;
  font-weight: 400;
  font-size: 30pt;
  line-height: 1.04;
  letter-spacing: 0.01em;
}
.pamphlet-rule {
  width: 22mm;
  height: 0;
  margin: 6mm auto;
  border: 0;
  border-top: 0.6pt solid var(--brass);
}
.pamphlet-subtitle {
  margin: 0;
  font-style: italic;
  font-size: 11pt;
  line-height: 1.4;
  color: #e8dcc4;
}
.pamphlet-byline {
  margin: 0;
  font-size: 8.5pt;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}
.pamphlet-date { margin: 2mm 0 0; font-size: 8pt; font-style: italic; color: var(--brass); }

/* Text pages: the type frame beside a dark rail on the outer edge. */
.pamphlet-text { display: grid; grid-template-rows: 100%; }
.pamphlet-text.recto { grid-template-columns: 1fr 13mm; }
.pamphlet-text.verso { grid-template-columns: 13mm 1fr; }
.pamphlet-text.recto .pamphlet-rail { order: 2; }
.pamphlet-rail {
  background: var(--ink);
  color: var(--paper);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 14mm 0 12mm;
}
.pamphlet-running {
  writing-mode: vertical-rl;
  font-size: 6.5pt;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--brass);
  white-space: nowrap;
  overflow: hidden;
  max-height: 140mm;
}
.pamphlet-text.verso .pamphlet-running { transform: rotate(180deg); }
.pamphlet-folio { font-family: "Libre Caslon Display", Georgia, serif; font-size: 11pt; }
/* The margins hold the padding; the frame inside is the measured type area. */
.pamphlet-margins { box-sizing: border-box; height: 210mm; padding: 15mm 12mm 17mm; }
.pamphlet-text.verso .pamphlet-margins { padding-left: 11mm; padding-right: 13mm; }
.pamphlet-frame { height: 100%; overflow: hidden; }
.pamphlet-flow {
  font-size: calc(9.6pt * var(--pamphlet-scale));
  line-height: 1.42;
  text-align: justify;
  hyphens: auto;
  -webkit-hyphens: auto;
  font-kerning: normal;
  font-variant-ligatures: common-ligatures;
}
.pamphlet-flow > * { margin: 0; }
.pamphlet-flow p { text-indent: 1.3em; }
.pamphlet-flow p.pamphlet-split { text-align-last: justify; }
.pamphlet-flow p.pamphlet-cont { text-indent: 0; }
.pamphlet-flow h1 + p, .pamphlet-flow h2 + p, .pamphlet-flow h3 + p,
.pamphlet-flow blockquote + p, .pamphlet-flow ul + p, .pamphlet-flow ol + p { text-indent: 0; }
.pamphlet-flow p.pamphlet-opening::first-letter {
  float: left;
  font-family: "Libre Caslon Display", Georgia, serif;
  font-size: 3.6em;
  line-height: 0.82;
  padding: 0.08em 0.08em 0 0;
  color: var(--rust);
}
.pamphlet-flow h1, .pamphlet-flow h2 {
  font-family: "Libre Caslon Display", Georgia, serif;
  font-weight: 400;
  font-size: 1.25em;
  line-height: 1.2;
  text-align: center;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin: 1.3em 0 0.7em;
}
.pamphlet-flow h1::after, .pamphlet-flow h2::after {
  content: "";
  display: block;
  width: 10mm;
  margin: 0.45em auto 0;
  border-top: 0.6pt solid var(--rust);
}
.pamphlet-flow h3, .pamphlet-flow h4 {
  font-weight: 400;
  font-style: italic;
  font-size: 1.05em;
  text-align: left;
  margin: 1em 0 0.35em;
}
.pamphlet-flow > :first-child { margin-top: 0; }
.pamphlet-flow blockquote {
  margin: 0.9em 0;
  padding: 0.9em 1.1em;
  background: var(--ink);
  color: var(--paper);
  font-style: italic;
  text-align: left;
  hyphens: manual;
}
.pamphlet-flow blockquote p { text-indent: 0; }
.pamphlet-flow blockquote p + p { margin-top: 0.5em; }
.pamphlet-flow ul, .pamphlet-flow ol { margin: 0.5em 0; padding-left: 1.4em; text-align: left; }
.pamphlet-flow li + li { margin-top: 0.2em; }
.pamphlet-flow a { color: inherit; text-decoration: none; }
.pamphlet-flow strong { font-weight: 700; }
.pamphlet-flow hr { border: 0; text-align: center; margin: 0.8em 0; }
.pamphlet-flow hr::before { content: "\\2042"; color: var(--rust); }
.pamphlet-flow pre, .pamphlet-flow code { font-size: 0.85em; white-space: pre-wrap; text-align: left; }
.pamphlet-flow img { max-width: 100%; max-height: 120mm; display: block; margin: 0.8em auto; }

/* Back: the colophon at the foot of an ink page. */
.pamphlet-back {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  padding: 0 16mm 20mm;
  text-align: center;
}
.pamphlet-colophon { margin: 0; font-size: 7.5pt; line-height: 1.7; color: #d9ccb2; }
.pamphlet-colophon-title { font-style: italic; color: var(--paper); }
`;

/** The pamphlet's page: cover, its text as the source, back and layout. */
export function PamphletPrintable(data: PamphletPrintableData): JSX.Element {
  const published = printedDate(data.date);

  return (
    <main
      className="pamphlet"
      lang="en"
      data-pamphlet=""
      data-title={data.title}
      data-min-scale={PAMPHLET_MIN_SCALE}
      data-max-scale={PAMPHLET_MAX_SCALE}
      data-scale-step={PAMPHLET_SCALE_STEP}
    >
      <style dangerouslySetInnerHTML={{ __html: PAMPHLET_CSS }} />
      <section className="pamphlet-page pamphlet-cover">
        <div className="pamphlet-cover-frame">
          <p className="pamphlet-brand">{data.brandLabel ?? ""}</p>
          <div>
            <h1 className="pamphlet-title">{data.title}</h1>
            <hr className="pamphlet-rule" />
            {data.subtitle && (
              <p className="pamphlet-subtitle">{data.subtitle}</p>
            )}
          </div>
          <div>
            {data.author && <p className="pamphlet-byline">By {data.author}</p>}
            {published && <p className="pamphlet-date">{published}</p>}
          </div>
        </div>
      </section>
      <MarkdownContent markdown={data.body} className="pamphlet-source" />
      <section className="pamphlet-page pamphlet-back">
        <p className="pamphlet-colophon">
          <span className="pamphlet-colophon-title">{data.title}</span>
          {data.author && <> · {data.author}</>}
          {published && <> · {published}</>}
          <br />
          {data.brandLabel && <>{data.brandLabel} · </>}Set in Libre Caslon
        </p>
      </section>
      <script dangerouslySetInnerHTML={{ __html: pamphletLayoutScript }} />
    </main>
  );
}
