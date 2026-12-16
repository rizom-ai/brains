import type { JSX } from "react";
import { MarkdownContent } from "@rizom/brain-ui";
import {
  createTemplate,
  type Template,
} from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import { MAX_PAMPHLET_PAGES } from "../schemas";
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
  pages: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
  brandLabel: z.ZodDefault<z.ZodNullable<z.ZodString>>;
}> = z.object({
  title: z.string().min(1),
  body: z.string(),
  subtitle: z.string().nullable().default(null),
  author: z.string().nullable().default(null),
  date: z.string().nullable().default(null),
  pages: z.number().int().positive().nullable().default(null),
  brandLabel: z.string().nullable().default(null),
});

export type PamphletPrintableData = z.output<typeof pamphletPrintableSchema>;

/** What the provider builds; absent fields print as nothing. */
export type PamphletPrintableInput = z.input<typeof pamphletPrintableSchema>;

/** Type scales the layout may set the text in, largest first. */
export const PAMPHLET_MAX_SCALE = 1.12;
export const PAMPHLET_MIN_SCALE = 0.86;
export const PAMPHLET_SCALE_STEP = 0.02;

/** A pamphlet as A4 pages in the brain's theme, filled exactly. */
export const pamphletPrintableTemplate: Template =
  createTemplate<PamphletPrintableData>({
    name: "printable",
    description:
      "A pamphlet as an A4 PDF in the brain's theme, its text filling exactly its pages",
    schema: pamphletPrintableSchema,
    requiredPermission: "public",
    layout: { formats: { pdf: PamphletPrintable } },
  });

/** The masthead's line: who it is from, and the month it is dated. */
function docLabel(author: string | null, date: string | null): string {
  const parsed = date ? new Date(date) : null;
  const month =
    parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString("en-GB", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : date;
  return [author, month].filter(Boolean).join(" · ");
}

/**
 * The house style's layout in the brain's own theme: every color and face
 * is a role the theme defines (docs/theming-guide.md), with plain fallbacks,
 * and the theme's stylesheet brings the fonts. A Rizom brain prints in the
 * Rizom brand, any other brain in its own.
 */
const PAMPHLET_CSS = `
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; }
.pamphlet {
  --pamphlet-bg: var(--color-bg, #faf8f3);
  --pamphlet-card: var(--color-bg-card, #ffffff);
  --pamphlet-text: var(--color-text, #2b2b2e);
  --pamphlet-heading: var(--color-heading, var(--pamphlet-text));
  --pamphlet-muted: var(--color-text-muted, #6b6b70);
  --pamphlet-accent: var(--color-accent-text, var(--color-accent, #b52f16));
  --pamphlet-rule: var(--color-rule, rgba(0, 0, 0, 0.16));
  --pamphlet-border: var(--color-border, var(--pamphlet-rule));
  --pamphlet-dark: var(--color-bg-dark, #20231f);
  --pamphlet-on-dark: var(--color-text-on-dark, #f5f3eb);
  --pamphlet-accent-on-dark: var(--color-accent-bright, #ff896d);
  --pamphlet-highlight: var(--color-highlight, color-mix(in srgb, var(--pamphlet-accent) 24%, var(--pamphlet-bg)));
  --pamphlet-on-highlight: var(--color-on-highlight, var(--pamphlet-text));
  --pamphlet-artwork: var(--color-artwork, var(--color-accent, #b52f16));
  --pamphlet-on-artwork: var(--color-on-artwork, var(--color-on-accent, #ffffff));
  --pamphlet-display: var(--font-display, var(--font-heading, Georgia, serif));
  --pamphlet-body: var(--font-body, var(--font-sans, system-ui, sans-serif));
  --pamphlet-label: var(--font-label, var(--font-mono, ui-monospace, monospace));
  --pamphlet-scale: 1;
  color: var(--pamphlet-text);
  font-family: var(--pamphlet-body);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  counter-reset: pamphlet-section;
}
.pamphlet * { box-sizing: border-box; }
.pamphlet p, .pamphlet li { text-wrap: pretty; }
.pamphlet-sources { display: none; }

.pamphlet-page {
  width: 210mm;
  height: 297mm;
  padding: 11mm 14mm 9mm;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  break-after: page;
  background: var(--pamphlet-bg);
}
.pamphlet-page:last-of-type { break-after: auto; }
.pamphlet-frame { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.pamphlet-flow { display: flow-root; font-size: calc(10pt * var(--pamphlet-scale)); }
.pamphlet-flow > :first-child { margin-top: 0; }

.pamphlet-head { margin-bottom: 1.1em; }
.pamphlet-head-art { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 1.6em; }
.pamphlet-head-art > :not(.pamphlet-joint) { grid-column: 1; }
.pamphlet-joint { grid-column: 2; grid-row: 1 / span 3; align-self: end; }
.pamphlet-joint img { display: block; width: 5.6em; height: 5.6em; margin: 0; }
.pamphlet-wordmark-img { display: block; height: 1.15em; width: auto; margin: 0; }
.pamphlet-masthead { display: flex; justify-content: space-between; align-items: baseline; }
.pamphlet-wordmark {
  font: 600 1.5em/1 var(--pamphlet-display);
  letter-spacing: -0.02em;
  color: var(--pamphlet-heading);
}
.pamphlet-doclabel, .pamphlet-label, .pamphlet-num, .pamphlet-by, .pamphlet-foot {
  font-family: var(--pamphlet-label);
  font-weight: 400;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
.pamphlet-doclabel { font-size: 0.7em; color: var(--pamphlet-accent); }
.pamphlet-title {
  margin: 0.3em 0 0;
  font: 600 3.2em/1 var(--pamphlet-display);
  letter-spacing: -0.023em;
  color: var(--pamphlet-heading);
}
.pamphlet-head .pamphlet-sub {
  margin: 0.15em 0 0;
  font: 500 1.3em/1.2 var(--pamphlet-display);
  color: var(--pamphlet-accent);
}

.pamphlet-block { margin: 0 0 0.95em; }
/* A page shares the space left at its foot between its blocks: the layout sets how much. */
.pamphlet-flow > .pamphlet-block:not(:last-child) { margin-bottom: calc(0.95em + var(--pamphlet-spread, 0px)); }
/* A labelled section opens on a rule, numbered as the brand numbers them. */
.pamphlet-block:not(.pamphlet-night):not(.pamphlet-highlight-field):not(.pamphlet-artwork-field) > .pamphlet-label:first-child {
  padding-top: 0.7em;
  border-top: 1px solid var(--pamphlet-rule);
}
.pamphlet-block:not(.pamphlet-highlight-field):not(.pamphlet-artwork-field) > .pamphlet-label:first-child { counter-increment: pamphlet-section; }
.pamphlet-block:not(.pamphlet-highlight-field):not(.pamphlet-artwork-field) > .pamphlet-label:first-child::before {
  content: counter(pamphlet-section, decimal-leading-zero) " / ";
}
.pamphlet-label { margin-bottom: 0.7em; font-size: 0.7em; line-height: 1.4; color: var(--pamphlet-accent); }
.pamphlet-flow p { margin: 0; font-size: 0.9em; line-height: 1.5; }
.pamphlet-flow p + p { margin-top: 0.65em; }
.pamphlet-flow p.pamphlet-lede { font-size: 1.04em; color: var(--pamphlet-heading); }
.pamphlet-flow ul, .pamphlet-flow ol { margin: 0.4em 0 0; padding-left: 1.3em; }
.pamphlet-flow li { font-size: 0.9em; line-height: 1.5; }
.pamphlet-flow li::marker { color: var(--pamphlet-accent); }
.pamphlet-flow strong { font-weight: 600; color: var(--pamphlet-heading); }
.pamphlet-flow a { color: inherit; text-decoration: underline; }
.pamphlet-flow img { display: block; max-width: 100%; margin: 0.6em 0; }

.pamphlet-cards {
  display: grid;
  grid-template-columns: repeat(var(--cards), minmax(0, 1fr));
  gap: 0.9em;
}
.pamphlet-block > p + .pamphlet-cards { margin-top: 0.8em; }
/* Cards stand apart by space alone: their section already opens on a rule, and a pictogram or number marks where each begins. */
.pamphlet-card { padding: 0.4em 0 0; }
.pamphlet-glyph { display: block; width: 1.6em; height: 1.6em; margin: 0 0 0.55em; }
.pamphlet-num { margin-bottom: 0.8em; font-size: 0.7em; line-height: 1; color: var(--pamphlet-accent); }
.pamphlet-card-title {
  margin-bottom: 0.35em;
  font: 600 1.2em/1.2 var(--pamphlet-display);
  letter-spacing: -0.01em;
  color: var(--pamphlet-heading);
}
.pamphlet-card p, .pamphlet-card li { font-size: 0.84em; line-height: 1.45; }
.pamphlet-card p + p { margin-top: 0.5em; }
.pamphlet-columns { gap: 1.6em; }
.pamphlet-columns .pamphlet-card { padding: 0; }
.pamphlet-columns .pamphlet-card-title {
  margin-bottom: 0.7em;
  font: 400 0.7em/1.4 var(--pamphlet-label);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--pamphlet-accent);
}
.pamphlet-columns .pamphlet-card p { font-size: 0.88em; line-height: 1.5; }

.pamphlet-flow p.pamphlet-statement {
  margin: 0.3em 0 1em;
  font: 500 1.24em/1.3 var(--pamphlet-display);
  letter-spacing: -0.01em;
  color: var(--pamphlet-heading);
}
.pamphlet-statement em { font-style: inherit; }
.pamphlet-statement strong { font-weight: inherit; color: var(--pamphlet-accent); }

.pamphlet-night {
  padding: 1.25em 1.7em 1.35em;
  background: var(--pamphlet-dark);
  border-radius: 3px;
  color: var(--pamphlet-on-dark);
}
.pamphlet-night .pamphlet-label, .pamphlet-night .pamphlet-num { color: var(--pamphlet-accent-on-dark); }
.pamphlet-night p { font-size: 0.96em; line-height: 1.5; }
.pamphlet-night strong, .pamphlet-night .pamphlet-card-title { color: var(--pamphlet-on-dark); }
.pamphlet-night .pamphlet-card {
  padding: 0 0 0 0.85em;
  border: 0;
  border-left: 1px solid color-mix(in srgb, var(--pamphlet-on-dark) 22%, transparent);
}
.pamphlet-night .pamphlet-card-title { font-size: 1em; }
.pamphlet-night .pamphlet-card p {
  font-size: 0.84em;
  color: color-mix(in srgb, var(--pamphlet-on-dark) 78%, var(--pamphlet-dark));
}

/* What deserves a second look, and a field of the brand's graphic color. */
.pamphlet-highlight-field, .pamphlet-artwork-field { padding: 1.25em 1.7em 1.35em; border-radius: 3px; }
.pamphlet-highlight-field { background: var(--pamphlet-highlight); color: var(--pamphlet-on-highlight); }
.pamphlet-artwork-field { background: var(--pamphlet-artwork); color: var(--pamphlet-on-artwork); }
.pamphlet-highlight-field > .pamphlet-label, .pamphlet-artwork-field > .pamphlet-label {
  margin-bottom: 0.4em;
  font: 600 1.9em/1.02 var(--pamphlet-display);
  letter-spacing: -0.023em;
  text-transform: none;
  color: inherit;
}
.pamphlet-highlight-field p, .pamphlet-artwork-field p, .pamphlet-highlight-field strong, .pamphlet-artwork-field strong { color: inherit; }
.pamphlet-highlight-field p, .pamphlet-artwork-field p { font-size: 0.98em; }
.pamphlet-highlight-field .pamphlet-quote, .pamphlet-artwork-field .pamphlet-quote { border-left-color: currentColor; }
.pamphlet-flow .pamphlet-highlight-field .pamphlet-quote p.pamphlet-by,
.pamphlet-flow .pamphlet-artwork-field .pamphlet-quote p.pamphlet-by { color: inherit; }

.pamphlet-quote { margin: 0.95em 0 0; padding-left: 1.1em; border-left: 2px solid var(--pamphlet-accent); }
.pamphlet-block > .pamphlet-quote:first-child, .pamphlet-label + .pamphlet-quote { margin-top: 0; }
.pamphlet-quote p {
  font: 500 1.04em/1.42 var(--pamphlet-display);
  color: var(--pamphlet-heading);
}
.pamphlet-flow .pamphlet-quote p.pamphlet-by {
  margin-top: 0.7em;
  font: 400 0.7em/1.4 var(--pamphlet-label);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--pamphlet-accent);
}

.pamphlet-ptitle {
  margin: 0 0 0.5em;
  font: 600 2em/1 var(--pamphlet-display);
  letter-spacing: -0.023em;
  color: var(--pamphlet-heading);
}

.pamphlet-foot {
  display: flex;
  justify-content: space-between;
  margin-top: 3mm;
  padding-top: 3.2mm;
  border-top: 1px solid var(--pamphlet-rule);
  font-size: 6.8pt;
  line-height: 1.4;
  color: var(--pamphlet-muted);
}
`;

/** The pamphlet's page: its head and text as sources, laid out by its script. */
export function PamphletPrintable(data: PamphletPrintableData): JSX.Element {
  return (
    <main
      className="pamphlet"
      lang="en"
      data-pamphlet=""
      data-title={data.title}
      data-pages={data.pages ?? undefined}
      data-max-pages={MAX_PAMPHLET_PAGES}
      data-min-scale={PAMPHLET_MIN_SCALE}
      data-max-scale={PAMPHLET_MAX_SCALE}
      data-scale-step={PAMPHLET_SCALE_STEP}
    >
      <style dangerouslySetInnerHTML={{ __html: PAMPHLET_CSS }} />
      <div className="pamphlet-sources">
        <header className="pamphlet-head">
          <div className="pamphlet-masthead">
            <span className="pamphlet-wordmark">{data.brandLabel ?? ""}</span>
            <span className="pamphlet-doclabel">
              {docLabel(data.author, data.date)}
            </span>
          </div>
          <h1 className="pamphlet-title">{data.title}</h1>
          {data.subtitle && <p className="pamphlet-sub">{data.subtitle}</p>}
        </header>
        <MarkdownContent markdown={data.body} className="pamphlet-source" />
      </div>
      <script dangerouslySetInnerHTML={{ __html: pamphletLayoutScript }} />
    </main>
  );
}
