import type { EntityMarkdownCodec } from "@brains/sdk/entities";
import { storedFormCodec } from "@brains/sdk/internal/entity-runtime";
import { formatEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";
import { referenceMetadataSchema } from "../schemas/reference";
import { brainOfSource } from "./source-brain";

// Legacy: also reads the source fields written before one address; removed with reference-source-fields (docs/legacy-code-inventory.json).

/** The header releases before one address wrote: the source in three fields. */
const previousHeaderSchema = referenceMetadataSchema
  .omit({ address: true })
  .extend({
    sourceEntityType: z.string(),
    sourceEntityId: z.string(),
    sourceBrain: z.string().optional(),
  });

/**
 * A header in either form, with its source as one address. The three
 * fields a release before one address wrote are read here alone, so a
 * stored reference is moved to the address when the brain starts.
 */
function currentHeader(
  frontmatter: Record<string, unknown>,
): Record<string, unknown> {
  if (frontmatter["address"] !== undefined) return frontmatter;
  const previous = previousHeaderSchema.safeParse(frontmatter);
  if (!previous.success) return frontmatter;
  const { sourceEntityType, sourceEntityId, sourceBrain, ...rest } =
    previous.data;
  return {
    ...rest,
    address: formatEntryAddress({
      brain: brainOfSource(sourceBrain, rest.url),
      type: sourceEntityType,
      id: sourceEntityId,
    }),
  };
}

/**
 * A reference's header is its metadata, and it has no body. It reads a
 * file whose source is in the three fields of before, and writes the one
 * address in their place.
 */
export const referenceMarkdown: EntityMarkdownCodec<
  typeof referenceMetadataSchema
> = storedFormCodec<typeof referenceMetadataSchema>({
  decode: ({ frontmatter }) => ({
    content: "",
    metadata: referenceMetadataSchema.parse(currentHeader(frontmatter)),
  }),
  encode: ({ metadata }) => ({ content: "", frontmatter: metadata }),
  header: referenceMetadataSchema,
  oldHeader: previousHeaderSchema,
  places: [["address", "sourceEntityType", "sourceEntityId", "sourceBrain"]],
});
