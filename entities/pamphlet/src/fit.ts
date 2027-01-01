import type {
  EntityGenerationContext,
  EntityGenerationDeclaration,
  EntityGenerationResult,
} from "@brains/sdk/entities";
import {
  createMediaContentHelpers,
  type MediaAttachmentContext,
} from "@brains/media-page-composer";
import { createTemplate } from "@brains/sdk/internal/presentation";
import { slugify } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { PamphletPrintableInput } from "./attachments/pamphlet-template";
import type { pamphletMetadataSchema } from "./schemas";

/** Edits the fitting may make before it gives up and keeps the text. */
export const MAX_FIT_EDITS = 3;

type WordChangeSchema = z.ZodObject<{
  words: z.ZodNumber;
  pages: z.ZodNumber;
}>;

const wordChangeSchema: WordChangeSchema = z.object({
  words: z.number().int().positive(),
  pages: z.number().int().positive(),
});

/** What the pamphlet's page says when its text does not fill its pages. */
export const fitRefusalDetailsSchema: z.ZodObject<{
  cut: z.ZodNullable<WordChangeSchema>;
  add: z.ZodNullable<WordChangeSchema>;
}> = z.object({
  cut: wordChangeSchema.nullable(),
  add: wordChangeSchema.nullable(),
});

type WordChange = z.output<WordChangeSchema>;

/** Whether a pamphlet's text fills its pages, and what would make it. */
export type FitCheck =
  | { readonly fits: true }
  | {
      readonly fits: false;
      readonly reason: string;
      readonly cut: WordChange | null;
      readonly add: WordChange | null;
    };

/** The page a pamphlet prints on: the brain's theme stylesheet. */
export interface PamphletPage {
  readonly themeCSS: string;
}

/** Lay a pamphlet out as it prints and report whether it fits. */
export type CheckFit = (
  pamphlet: PamphletPrintableInput,
  page: PamphletPage,
) => Promise<FitCheck>;

/** The context the pamphlet's printable renders in, once it registered. */
export type PrintingContext = () => MediaAttachmentContext | undefined;

export const pamphletFitJobSchema: z.ZodObject<{
  title: z.ZodString;
  content: z.ZodString;
  subtitle: z.ZodOptional<z.ZodString>;
  author: z.ZodOptional<z.ZodString>;
  date: z.ZodOptional<z.ZodString>;
  pages: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  subtitle: z.string().optional(),
  author: z.string().optional(),
  date: z.string().optional(),
  pages: z.number().int().positive().optional(),
});

type PamphletFitInput = z.output<typeof pamphletFitJobSchema>;

type FittedTextSchema = z.ZodObject<{ content: z.ZodString }>;

const fittedTextSchema: FittedTextSchema = z.object({
  content: z.string().min(1).describe("The whole pamphlet text, as markdown"),
});

/** The AI's edit of a pamphlet's text to a length its pages need. */
export const pamphletFitTemplate: ReturnType<
  typeof createTemplate<z.output<typeof fittedTextSchema>>
> = createTemplate<z.output<typeof fittedTextSchema>>({
  name: "fit",
  description: "Edit a pamphlet's text to the length its pages need",
  schema: fittedTextSchema,
  dataSourceId: "shell:ai-content",
  requiredPermission: "public",
  basePrompt: `You edit a pamphlet so its text fills its pages exactly. You are told how many words to cut or add.
Keep its argument, its structure and headings, and the writer's voice and wording wherever you can.
Keep its marks as they are: ## section labels and any {.dark}, {.highlight}, {.artwork} or {.columns} after them, any {.name} after a card title, ### card titles, a paragraph in italics alone, a quote and its closing "— Name" line, and # page titles.
Keep every # page title, ## label and ### card title word for word: cut and add only in the paragraphs.
To cut, remove repetition, asides and the weakest passages before anything the argument rests on.
To add, develop the argument the text already makes; do not introduce new claims or facts.
Return the whole edited text as markdown, without a title heading.`,
});

/** The AI's layout of plain text, such as a post, as a pamphlet. */
export const pamphletLayoutTemplate: ReturnType<
  typeof createTemplate<z.output<typeof fittedTextSchema>>
> = createTemplate<z.output<typeof fittedTextSchema>>({
  name: "layout",
  description: "Lay out plain text as a pamphlet by adding its marks",
  schema: fittedTextSchema,
  dataSourceId: "shell:ai-content",
  requiredPermission: "public",
  basePrompt: `You lay out a text as a pamphlet: an argument for the public on A4 pages. Its marks become the design.
Keep every word of the text and its order. Only add marks, change headings into marks, and break it into sections and cards where its argument already divides.
The marks:
- "## Label" opens a section; labels are short.
- "### Title" under a label makes cards: use them for two to five parallel points, steps or claims. A run of paragraphs each opened by a short bold or italic lead, such as "**Hubs.**", is such a set: make each a card titled with its lead, without the emphasis or the stop.
- "{.dark}" after a label makes a dark block, for the mission or the commitments the argument ends on.
- "{.highlight}" after a label sets one section the reader should not miss as a highlighted field, its label as a headline. Use it at most once.
- "{.artwork}" after a label sets a short closing or calling section on a field of the brand's color. Use it at most once.
- "{.columns}" after a label sets its cards as plain columns.
- A paragraph in italics alone is a large statement. Set at most two of the text's own paragraphs this way, each a full sentence that sums up the argument, where it stands. Never make a lead, a title or a fragment a statement, and never copy a sentence out of a paragraph into one: every word appears once.
- A card's code title, such as A1, is written bare, without a stop.
- A quote ending in a "— Name" line is a quote with its byline.
- "# Title" starts a new page under a page title, only for a long text with a second part.
Use some of the marks, not all: a pamphlet is clear, not busy.
Return the whole text as markdown, without a title heading.`,
});

/** Text its writer already laid out: with modifiers, cards or page titles. */
function isLaidOut(content: string): boolean {
  return /\{\s*\.[\w-]+[^}]*\}\s*$|^###\s|^#\s/m.test(content);
}

/** The pictograms the brain's theme draws, by name. */
function drawnPictograms(themeCSS: string): string[] {
  const names = Array.from(
    themeCSS.matchAll(/--brand-glyph-([\w-]+)\s*:/g),
    (match) => match[1] ?? "",
  ).filter((name) => name.length > 0);
  return Array.from(new Set(names));
}

function layoutPrompt(content: string, pictograms: string[]): string {
  const offer =
    pictograms.length > 0
      ? `The brain draws these pictograms: ${pictograms.map((name) => `{.${name}}`).join(", ")}. In a set of cards that are things or actors (not codes or plain columns) end each card title with the one that fits it best, as "### Hubs {.team}"; give a set pictograms for all its cards or for none. Use only these names.`
      : "This brain draws no pictograms: mark no card with one.";
  return `${offer}\n\nLay out this text:\n\n${content}`;
}

/** The smaller of the edits that would make the text fit. */
function smallerEdit(
  check: Extract<FitCheck, { fits: false }>,
): { change: "shorter" | "longer"; words: number } | null {
  const options = [
    check.cut ? { change: "shorter" as const, words: check.cut.words } : null,
    check.add ? { change: "longer" as const, words: check.add.words } : null,
  ].filter((option) => option !== null);
  return options.reduce<(typeof options)[number] | null>(
    (best, option) => (!best || option.words < best.words ? option : best),
    null,
  );
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word.length > 0).length;
}

/**
 * Fit the text: lay it out, and while it does not fill its pages have the
 * AI make the smaller edit the layout names, up to MAX_FIT_EDITS times.
 */
async function fitText(
  context: EntityGenerationContext<PamphletFitInput>,
  fit: { checkFit: CheckFit; printing: PrintingContext },
  content: string,
  edits: number,
): Promise<
  { fitted: true; content: string } | { fitted: false; reason: string }
> {
  const { input } = context;
  const media = fit.printing();
  const check = await fit.checkFit(
    {
      title: input.title,
      body: content,
      subtitle: input.subtitle ?? null,
      author: input.author ?? null,
      date: input.date ?? null,
      pages: input.pages ?? null,
      brandLabel: media
        ? (createMediaContentHelpers(media).brandLabel ?? null)
        : null,
    },
    { themeCSS: media?.themeCSS ?? "" },
  );
  if (check.fits) return { fitted: true, content };
  const edit = smallerEdit(check);
  if (!edit || edits >= MAX_FIT_EDITS) {
    return { fitted: false, reason: check.reason };
  }
  await context.progress.report({
    progress: Math.round(((edits + 1) / (MAX_FIT_EDITS + 1)) * 100),
    message: `Making the text about ${edit.words} words ${edit.change} to fit`,
  });
  const words = wordCount(content);
  const target =
    edit.change === "shorter" ? words - edit.words : words + edit.words;
  const edited = await context.ai.generate(
    {
      template: "fit",
      prompt: `Make this pamphlet about ${edit.words} words ${edit.change}: it has ${words} words now, so aim for about ${target}.\n\n${content}`,
    },
    fittedTextSchema,
  );
  return fitText(context, fit, edited.content, edits + 1);
}

/**
 * The pamphlet's `pamphlet:generation`: its text fitted to its pages,
 * edited by the AI to the length the layout asks for. Text that cannot be
 * fitted is kept as written, the pamphlet marked failed with the reason.
 */
export function pamphletGeneration(
  checkFit: CheckFit,
  printing: PrintingContext,
): EntityGenerationDeclaration<
  typeof pamphletFitJobSchema,
  typeof pamphletMetadataSchema
> {
  return {
    input: pamphletFitJobSchema,
    generate: async (
      context,
    ): Promise<EntityGenerationResult<typeof pamphletMetadataSchema>> => {
      const { input } = context;
      const laidOut = isLaidOut(input.content)
        ? input.content
        : (
            await context.ai.generate(
              {
                template: "layout",
                prompt: layoutPrompt(
                  input.content,
                  drawnPictograms(printing()?.themeCSS ?? ""),
                ),
              },
              fittedTextSchema,
            )
          ).content;
      const result = await fitText(context, { checkFit, printing }, laidOut, 0);
      if (!result.fitted) return { success: false, error: result.reason };
      const slug = slugify(input.title);
      return {
        success: true,
        id: slug,
        body: result.content,
        ...(result.content === input.content && { bodyWrittenBy: "person" }),
        metadata: {
          title: input.title,
          slug,
          ...(input.subtitle && { subtitle: input.subtitle }),
          ...(input.author && { author: input.author }),
          ...(input.date && { date: input.date }),
          ...(input.pages && { pages: input.pages }),
          status: "ready",
        },
      };
    },
  };
}
