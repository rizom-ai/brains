import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import {
  defineEntity,
  type EntityDefinition,
  type EntityOf,
} from "@brains/sdk/entities";
import { slugify } from "@brains/utils/string-utils";
import { createPamphletPrintableProvider } from "./attachments/pamphlet-provider";
import {
  PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
  pamphletPrintableTemplate,
} from "./attachments/pamphlet-template";
import { pamphletFromText } from "./create-from-text";
import { pamphletFitTemplate, pamphletGeneration, type CheckFit } from "./fit";
import {
  pamphletFrontmatterSchema,
  pamphletMetadataSchema,
  pamphletTextFieldsSchema,
} from "./schemas";

const PAMPHLET_INSTRUCTIONS =
  'A pamphlet is a sustained argument for the public, printed as a folded A5 booklet. Make one from the user\'s text, or from a post or note ("make a pamphlet of my post X": system_create with source.kind entity); its text is a copy, so the source is never changed. Pass a subtitle (the long title-page line, such as whom it addresses), author and date as fields when the user gives them. Making it fits its text to a multiple of four pages, editing the copy shorter or longer where it must; a pamphlet marked failed could not be fitted, and its error says by how many words. Print it with system_generate operation.kind attachment, attachmentType printable.';

/**
 * A pamphlet: an argument printed as a folded booklet, laid out by its own
 * page so its text fills a multiple of four pages. Its text is its own, so
 * it can be edited to fit without touching what it was made from.
 */
export function createPamphlet(
  checkFit: CheckFit,
): EntityDefinition<"pamphlet", typeof pamphletMetadataSchema> {
  return withFrontmatterSchema(
    defineEntity({
      type: "pamphlet",
      purpose:
        "A pamphlet: a sustained argument for the public, printed as a folded booklet.",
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
            ...(metadata.status && { status: metadata.status }),
            ...(metadata.error && { error: metadata.error }),
          },
        }),
      },
      templates: {
        printable: pamphletPrintableTemplate,
        fit: pamphletFitTemplate,
      },
      generation: pamphletGeneration(checkFit),
      create: {
        fromContent: pamphletFromText,
        fields: pamphletTextFieldsSchema,
      },
      attachments: [
        {
          type: PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
          provider: (context) => createPamphletPrintableProvider(context),
        },
      ],
    }),
    pamphletFrontmatterSchema,
  );
}

export type Pamphlet = EntityOf<ReturnType<typeof createPamphlet>>;
