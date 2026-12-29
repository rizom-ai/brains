import type { EntityMarkdownCodec } from "@brains/sdk/entities";
import { storedFormCodec } from "@brains/sdk/internal/entity-runtime";
import { formatEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";
import { sharedCopyMetadataSchema } from "../schemas/shared-copy";

// Legacy: also reads the source fields written before one address; removed with shared-copy-source-fields (docs/legacy-code-inventory.json).

/** The header releases before one address wrote: the source in three fields. */
const previousHeaderSchema = sharedCopyMetadataSchema
  .omit({ address: true })
  .extend({
    sourceBrain: z.string(),
    sourceEntityType: z.string(),
    sourceEntityId: z.string(),
  });

/**
 * A header in either form, with its source as one address. The three
 * fields a release before one address wrote are read here alone, so a
 * stored copy is moved to the address when the brain starts. The peer was
 * named by its domain already.
 */
function currentHeader(
  frontmatter: Record<string, unknown>,
): Record<string, unknown> {
  if (frontmatter["address"] !== undefined) return frontmatter;
  const previous = previousHeaderSchema.safeParse(frontmatter);
  if (!previous.success) return frontmatter;
  const { sourceBrain, sourceEntityType, sourceEntityId, ...rest } =
    previous.data;
  return {
    ...rest,
    address: formatEntryAddress({
      brain: sourceBrain.trim().toLowerCase(),
      type: sourceEntityType,
      id: sourceEntityId,
    }),
  };
}

/**
 * A copy's header is its metadata, and its body is the owner's text. It
 * reads a copy whose source is in the three fields of before, and writes
 * the one address in their place.
 */
export const sharedCopyMarkdown: EntityMarkdownCodec<
  typeof sharedCopyMetadataSchema
> = storedFormCodec<typeof sharedCopyMetadataSchema>({
  decode: ({ content, frontmatter }) => ({
    content,
    metadata: sharedCopyMetadataSchema.parse(currentHeader(frontmatter)),
  }),
  encode: ({ content, metadata }) => ({ content, frontmatter: metadata }),
  header: sharedCopyMetadataSchema,
  oldHeader: previousHeaderSchema,
  places: [["address", "sourceBrain", "sourceEntityType", "sourceEntityId"]],
});
