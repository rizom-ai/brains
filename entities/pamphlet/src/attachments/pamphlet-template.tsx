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

/** A pamphlet as A4 pages in the house style, filled exactly. */
export const pamphletPrintableTemplate: Template =
  createTemplate<PamphletPrintableData>({
    name: "printable",
    description:
      "A pamphlet as an A4 PDF in the house style, its text filling exactly its pages",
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

const PAMPHLET_CSS = `
@import url("https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,600&family=Barlow:ital,wght@0,400;0,500;1,400&family=JetBrains+Mono:wght@400&display=swap");
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; background: #f6ecdf; }
.pamphlet {
  --ink: #22203f;
  --body: #4a4660;
  --muted: #8a8496;
  --rust: #b8410c;
  --gold: #d6a346;
  --card: rgba(255, 255, 255, 0.55);
  --card-line: #e7dccd;
  --rule: rgba(34, 32, 63, 0.18);
  --pamphlet-scale: 1;
  color: var(--body);
  font-family: "Barlow", system-ui, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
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
  background:
    radial-gradient(ellipse 70% 45% at 92% 0%, rgba(240, 196, 170, 0.45), transparent 70%),
    linear-gradient(180deg, #f9f1e7 0%, #f5eadb 60%, #f3e5d2 100%);
}
.pamphlet-page:last-of-type { break-after: auto; }
.pamphlet-frame { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.pamphlet-flow { display: flow-root; font-size: calc(10pt * var(--pamphlet-scale)); }
.pamphlet-flow > :first-child { margin-top: 0; }

.pamphlet-head { margin-bottom: 1.1em; }
.pamphlet-masthead { display: flex; justify-content: space-between; align-items: baseline; }
.pamphlet-wordmark {
  font: 600 1.6em/1 "Fraunces", Georgia, serif;
  font-variation-settings: "opsz" 144;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.pamphlet-doclabel, .pamphlet-label, .pamphlet-num, .pamphlet-by, .pamphlet-foot {
  font-family: "JetBrains Mono", monospace;
  font-weight: 400;
  letter-spacing: 0.42em;
  text-transform: uppercase;
}
.pamphlet-doclabel { font-size: 0.66em; color: var(--rust); }
.pamphlet-title {
  margin: 0.3em 0 0;
  font: 600 3.2em/1 "Fraunces", Georgia, serif;
  font-variation-settings: "opsz" 144;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.pamphlet-head .pamphlet-sub {
  margin: 0.1em 0 0;
  font: italic 400 1.3em/1.2 "Fraunces", Georgia, serif;
  color: var(--rust);
}

.pamphlet-block { margin: 0 0 0.95em; }
.pamphlet-label { margin-bottom: 0.7em; font-size: 0.66em; line-height: 1.4; color: var(--rust); }
.pamphlet-flow p { margin: 0; font-size: 0.88em; line-height: 1.45; }
.pamphlet-flow p + p { margin-top: 0.65em; }
.pamphlet-flow p.pamphlet-lede { font-size: 1.02em; color: var(--ink); }
.pamphlet-flow ul, .pamphlet-flow ol { margin: 0.4em 0 0; padding-left: 1.3em; }
.pamphlet-flow li { font-size: 0.88em; line-height: 1.45; }
.pamphlet-flow li::marker { color: var(--rust); }
.pamphlet-flow strong { font-weight: 500; color: var(--ink); }
.pamphlet-flow a { color: inherit; text-decoration: none; }
.pamphlet-flow img { display: block; max-width: 100%; margin: 0.6em 0; }

.pamphlet-cards {
  display: grid;
  grid-template-columns: repeat(var(--cards), minmax(0, 1fr));
  gap: 0.9em;
}
.pamphlet-block > p + .pamphlet-cards { margin-top: 0.8em; }
.pamphlet-card {
  padding: 0.75em 0.95em 0.85em;
  background: var(--card);
  border: 1px solid var(--card-line);
  border-radius: 1.6mm;
}
.pamphlet-num { margin-bottom: 0.8em; font-size: 0.66em; line-height: 1; color: var(--gold); }
.pamphlet-card-title {
  margin-bottom: 0.35em;
  font: 600 1.24em/1.2 "Fraunces", Georgia, serif;
  color: var(--ink);
}
.pamphlet-card p, .pamphlet-card li { font-size: 0.83em; line-height: 1.4; }
.pamphlet-card p + p { margin-top: 0.5em; }
.pamphlet-columns { gap: 1.6em; }
.pamphlet-columns .pamphlet-card { padding: 0; background: none; border: 0; border-radius: 0; }
.pamphlet-columns .pamphlet-card-title {
  margin-bottom: 0.7em;
  font: 400 0.66em/1.4 "JetBrains Mono", monospace;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  color: var(--rust);
}
.pamphlet-columns .pamphlet-card p { font-size: 0.86em; line-height: 1.45; color: var(--ink); }

.pamphlet-flow p.pamphlet-statement {
  margin: 0.3em 0 1em;
  font: italic 400 1.24em/1.35 "Fraunces", Georgia, serif;
  color: var(--ink);
}
.pamphlet-statement em { font-style: inherit; }
.pamphlet-statement strong { font-weight: inherit; color: var(--rust); }

.pamphlet-night {
  padding: 1.25em 1.7em 1.35em;
  background: linear-gradient(135deg, #171a2e 0%, #1d2543 100%);
  border-radius: 1.6mm;
  color: #e4e1ec;
}
.pamphlet-night .pamphlet-label, .pamphlet-night .pamphlet-num { color: var(--gold); }
.pamphlet-night p { font-size: 0.96em; line-height: 1.5; }
.pamphlet-night strong { color: #fbf8ff; }
.pamphlet-night .pamphlet-card {
  padding: 0 0 0 0.85em;
  background: none;
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 0;
}
.pamphlet-night .pamphlet-card-title { font-size: 0.98em; color: #fbf8ff; }
.pamphlet-night .pamphlet-card p { font-size: 0.82em; color: #bdb8c9; }

.pamphlet-quote { margin: 0.95em 0 0; padding-left: 1.1em; border-left: 2px solid var(--rust); }
.pamphlet-block > .pamphlet-quote:first-child, .pamphlet-label + .pamphlet-quote { margin-top: 0; }
.pamphlet-quote p {
  font: italic 400 1.04em/1.42 "Fraunces", Georgia, serif;
  color: var(--ink);
}
.pamphlet-flow .pamphlet-quote p.pamphlet-by {
  margin-top: 0.7em;
  font: 400 0.66em/1.4 "JetBrains Mono", monospace;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--rust);
}

.pamphlet-ptitle {
  margin: 0 0 0.5em;
  font: 600 2em/1 "Fraunces", Georgia, serif;
  font-variation-settings: "opsz" 144;
  letter-spacing: -0.02em;
  color: var(--ink);
}

.pamphlet-foot {
  display: flex;
  justify-content: space-between;
  margin-top: 3mm;
  padding-top: 3.2mm;
  border-top: 1px solid var(--rule);
  font-size: 6.6pt;
  line-height: 1.4;
  letter-spacing: 0.32em;
  color: var(--muted);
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
