import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import {
  defineEntity,
  type EntityDefinition,
  type EntityOf,
} from "@brains/sdk/entities";
import type { MediaAttachmentContext } from "@brains/media-page-composer";
import { slugify } from "@brains/utils/string-utils";
import { createPamphletPrintableProvider } from "./attachments/pamphlet-provider";
import {
  PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
  pamphletPrintableTemplate,
} from "./attachments/pamphlet-template";
import { pamphletFromText } from "./create-from-text";
import {
  pamphletFitTemplate,
  pamphletGeneration,
  pamphletLayoutTemplate,
  type CheckFit,
} from "./fit";
import {
  pamphletFrontmatterSchema,
  pamphletMetadataSchema,
  pamphletTextFieldsSchema,
} from "./schemas";

const PAMPHLET_INSTRUCTIONS =
  "A pamphlet is an argument for the public on one to four A4 pages in the brain's own theme. Make one from the user's text, or from a post or note (\"make a pamphlet of my post X\": system_create with source.kind entity); its text is a copy, so the source is never changed. Pass a subtitle (the line under the title), author, date and pages (how many pages it fills) as fields when the user gives them. Its text's marks become the design: ## a section label, ### cards under it, {.dark} after a label a dark block, {.highlight} a highlighted field, {.artwork} a field in the brand's color, {.columns} plain columns, {.name} after a card title the theme's pictogram of that name, a paragraph in italics alone a statement, a quote ending in a \"— Name\" line a quote with its byline, # a new page under a page title. Text without marks of its own, such as a post, is laid out by the brain before it is fitted; text with them keeps the writer's layout. Making it fits its text to exactly its pages, editing the copy shorter or longer where it must; a pamphlet marked failed could not be fitted, and its error says by how many words. Print it with system_generate operation.kind attachment, attachmentType printable.";

/**
 * A pamphlet: an argument printed on A4 pages in the brain's theme, laid out
 * by its own page so its text fills exactly its pages. Its text is its own,
 * so it can be edited to fit without touching what it was made from.
 */
export function createPamphlet(
  checkFit: CheckFit,
): EntityDefinition<"pamphlet", typeof pamphletMetadataSchema> {
  // The context its printable is rendered in, once the type registers: the
  // fitting lays the text out in the same theme, under the same brand.
  const printing: { context: MediaAttachmentContext | undefined } = {
    context: undefined,
  };
  return withFrontmatterSchema(
    defineEntity({
      type: "pamphlet",
      purpose:
        "A pamphlet: an argument for the public, printed on A4 pages in the brain's own theme.",
      instructions: PAMPHLET_INSTRUCTIONS,
      metadata: pamphletMetadataSchema,
      markdown: {
        decode: ({ content, frontmatter }) => {
          const parsed = pamphletFrontmatterSchema.parse(frontmatter);
          return {
            content,
            metadata: { ...parsed, slug: slugify(parsed.title) },
          };
        },
        // The slug is derived from the title, so it is not written back.
        encode: ({ content, metadata }) => ({
          content,
          frontmatter: {
            title: metadata.title,
            ...(metadata.subtitle && { subtitle: metadata.subtitle }),
            ...(metadata.author && { author: metadata.author }),
            ...(metadata.date && { date: metadata.date }),
            ...(metadata.pages && { pages: metadata.pages }),
            ...(metadata.status && { status: metadata.status }),
            ...(metadata.error && { error: metadata.error }),
          },
        }),
      },
      templates: {
        printable: pamphletPrintableTemplate,
        fit: pamphletFitTemplate,
        layout: pamphletLayoutTemplate,
      },
      generation: pamphletGeneration(checkFit, () => printing.context),
      create: {
        fromContent: pamphletFromText,
        fields: pamphletTextFieldsSchema,
      },
      attachments: [
        {
          type: PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
          provider: (
            context,
          ): ReturnType<typeof createPamphletPrintableProvider> => {
            printing.context = context;
            return createPamphletPrintableProvider(context);
          },
        },
      ],
    }),
    pamphletFrontmatterSchema,
  );
}

export type Pamphlet = EntityOf<ReturnType<typeof createPamphlet>>;
