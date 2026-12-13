/** @jsxImportSource react */
import type { JSX } from "react";
import {
  ASK_BOX_SCRIPT_PATH,
  AskBox,
  AskQuestions,
  defineSection,
  z,
  type SectionDefinition,
} from "@rizom/site";

/** The brain's Ask copy, from its ask-content record. */
const ASK_CONTENT_SOURCE = "@brains/ask-content:content";
/** The published FAQs, as the faq plugin keeps drafts out of them. */
const FAQ_SOURCE = "@brains/faq:entities";

type AskSchema = z.ZodObject<{
  title: z.ZodNullable<z.ZodString>;
  introduction: z.ZodNullable<z.ZodString>;
  questions: z.ZodArray<z.ZodString>;
  faqHeading: z.ZodNullable<z.ZodString>;
}>;

export const askSchema: AskSchema = z.object({
  title: z.string().nullable(),
  introduction: z.string().nullable(),
  /** Questions a visitor may start from: the copy's suggested topics. */
  questions: z.array(z.string()),
  /** The heading over the FAQs below, there only when some are published. */
  faqHeading: z.string().nullable(),
});

export type AskData = z.output<typeof askSchema>;

const copySchema = z.object({
  title: z.string().optional(),
  introduction: z.string().optional(),
  topics: z.array(z.string()).optional(),
  faqHeading: z.string().optional(),
});
const faqsSchema = z.object({ faqs: z.array(z.unknown()) });

/** The part of a data source's context this source reads: other sources, by id. */
export interface SourceContext {
  dataSources: {
    fetch(id: string, query: unknown, schema: z.ZodType): Promise<unknown>;
  };
}

/** Another source's answer, or nothing where the brain does not have it. */
async function read<S extends z.ZodType>(
  context: SourceContext,
  id: string,
  query: unknown,
  schema: S,
): Promise<z.output<S> | null> {
  try {
    const parsed = schema.safeParse(
      await context.dataSources.fetch(id, query, schema),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    // A brain without the plugin has no such source; the page goes without.
    return null;
  }
}

/**
 * The Ask page's words: the brain's Ask copy, which the box itself also
 * reads, and whether any FAQ is published to head. Words the brain has not
 * written stay out; the page supplies none of its own.
 */
/** A site data source, as `defineDataSource` would declare it, needing no brain here. */
export interface AskDataSource {
  readonly kind: "rizom-data-source";
  readonly id: string;
  readonly name: string;
  readonly description: string;
  fetch(
    query: unknown,
    entities: unknown,
    context: SourceContext,
  ): Promise<AskData>;
}

export const askDataSource: AskDataSource = Object.freeze({
  kind: "rizom-data-source" as const,
  id: "ask",
  name: "Paperstage Ask",
  description:
    "The Ask copy (title, introduction, questions to start from) and whether FAQs are published",
  fetch: async (
    _query: unknown,
    _entities: unknown,
    context: SourceContext,
  ): Promise<AskData> => {
    const [copy, faqs] = await Promise.all([
      read(context, ASK_CONTENT_SOURCE, {}, copySchema),
      read(context, FAQ_SOURCE, { query: { limit: 1 } }, faqsSchema),
    ]);
    return {
      title: copy?.title ?? null,
      introduction: copy?.introduction ?? null,
      questions: copy?.topics ?? [],
      faqHeading:
        faqs && faqs.faqs.length > 0 ? (copy?.faqHeading ?? null) : null,
    };
  },
});

/**
 * The box on a sheet of paper, the questions to start from pinned beside it
 * as cut tags. The questions wait until the box is live: with asking
 * switched off they could not fill it.
 */
export function AskSection({
  title,
  introduction,
  questions,
  faqHeading,
}: AskData): JSX.Element {
  return (
    <section className="ps-ask">
      <div className="ps-ask__sheet">
        {title && <h1 className="ps-ask__title">{title}</h1>}
        {introduction && <p className="ps-ask__intro">{introduction}</p>}
        <AskBox prefix="ps-ask" placeholder="Ask about paperstage …" />
        <AskQuestions prefix="ps-ask" questions={questions} />
        <script src={ASK_BOX_SCRIPT_PATH} defer />
      </div>
      {faqHeading && <h2 className="ps-ask__asked">{faqHeading}</h2>}
    </section>
  );
}

export const askSection: SectionDefinition = defineSection(
  askSchema,
  AskSection,
  {
    title: "Ask",
    description:
      "The Ask box with the brain's Ask copy and questions to start from",
    dataSource: "ask",
  },
);

/** The Ask page's styles: paper on the theme's tokens. */
export const askCSS = `
.ps-ask { padding: clamp(2rem, 6vw, 4.5rem) 0 1rem; }
.ps-ask__sheet { position: relative; max-width: 44rem; margin: 0 auto; padding: clamp(1.5rem, 4vw, 2.75rem); background: var(--color-bg-subtle, var(--color-bg)); border: 1px solid color-mix(in srgb, var(--color-text) 14%, transparent); border-radius: 14px; }
.ps-ask__title { font-family: var(--font-heading); font-size: clamp(2rem, 5vw, 3.2rem); line-height: 1.05; margin: 0 0 0.75rem; color: var(--color-heading); }
.ps-ask__intro { font-size: 1.1rem; line-height: 1.5; margin: 0 0 1.5rem; color: var(--color-text-muted); max-width: 36rem; }
.ps-ask__ask { --ask-radius: 10px; }
.ps-ask__composer { display: flex; gap: 0.5rem; align-items: flex-end; border: 1px solid color-mix(in srgb, var(--color-text) 24%, transparent); border-radius: 10px; background: var(--color-bg); padding: 0.4rem 0.4rem 0.4rem 0.85rem; }
.ps-ask__composer:focus-within { border-color: var(--color-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 16%, transparent); }
.ps-ask__composer textarea { flex: 1; border: 0; background: transparent; color: inherit; font: inherit; font-size: 1rem; resize: none; padding: 0.35rem 0; outline: none; }
.ps-ask__send { display: grid; place-items: center; width: 2.4rem; height: 2.4rem; border: 0; border-radius: 8px; background: var(--color-accent); color: var(--color-bg); cursor: pointer; }
.ps-ask__send svg { width: 1.2rem; height: 1.2rem; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.ps-ask__send:disabled { opacity: 0.45; cursor: default; }
.ps-ask__ask-status { margin: 0 0 0.5rem; font-family: var(--font-sans); font-size: 0.85rem; color: var(--color-text-muted); }
.ps-ask__ask-status:empty { display: none; }
.ps-ask__questions { list-style: none; display: flex; flex-wrap: wrap; gap: 0.6rem; margin: 1.25rem 0 0; padding: 0; }
.ps-ask__questions button { font: inherit; font-size: 0.95rem; text-align: left; color: var(--color-text); background: var(--color-bg); border: 1px solid color-mix(in srgb, var(--color-text) 24%, transparent); border-radius: 10px; padding: 0.45rem 0.8rem; cursor: pointer; transition: border-color 120ms ease, box-shadow 120ms ease; }
.ps-ask__questions button:hover, .ps-ask__questions button:focus-visible { border-color: var(--color-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 16%, transparent); outline: none; }
/* The questions fill the box, so they wait until it is live. */
.ps-ask__sheet:not(:has([data-ask-ready])) .ps-ask__questions { display: none; }
.ps-ask__asked { max-width: 44rem; margin: clamp(2.5rem, 6vw, 4rem) auto 0; font-family: var(--font-heading); font-size: 1.6rem; color: var(--color-heading); }
.paperstage-main .faq-section { max-width: 44rem; margin: 0 auto; }
.faq-section details { border-top: 1px solid var(--color-rule-strong); padding: 1rem 0; }
.faq-section summary { cursor: pointer; font-weight: 600; }
@media (prefers-reduced-motion: reduce) { .ps-ask__questions button { transition: none; } }
@media (pointer: coarse) { .ps-ask__send { width: 2.75rem; height: 2.75rem; } .ps-ask__questions button { min-height: 2.75rem; } }
`;
