import { COMMENT_ENTITY_TYPE } from "@brains/contracts";
import {
  defineEntity,
  type EntityDefinition,
  type EntityOf,
} from "@brains/sdk/entities";
import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import { commentFieldsSchema } from "./schema";

/**
 * A thread of comments on a passage of an entry. Its frontmatter names the
 * entry, the passage by its words, who opened it and whether it is resolved;
 * its body is the remarks.
 *
 * Only the comments service writes one, for the person who comments and
 * after checking that they can read the entry. It is never public, and it
 * stays out of search, embeddings and projections: it is talk about content,
 * not content.
 */
export const comment: EntityDefinition<
  typeof COMMENT_ENTITY_TYPE,
  typeof commentFieldsSchema
> = withFrontmatterSchema(
  defineEntity({
    type: COMMENT_ENTITY_TYPE,
    classification: "system",
    purpose:
      "A thread of comments by people of the brain on a passage of an entry: the passage, what was said about it, and whether it is resolved.",
    metadata: commentFieldsSchema,
    markdown: {
      decode: ({ content, frontmatter }) => ({
        content,
        metadata: commentFieldsSchema.parse(frontmatter),
      }),
      encode: ({ content, metadata }) => ({ content, frontmatter: metadata }),
    },
    config: {
      actionPolicy: {
        create: "never",
        update: "never",
        delete: "never",
        extract: "never",
        publish: "never",
      },
      embeddable: false,
      fullTextSearchable: false,
      includeInBroadSearch: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
      quotesEntry: { typeField: "targetType", idField: "targetId" },
    },
    validatePersist: ({ visibility }) => {
      if (visibility === "public") {
        throw new Error("A comment thread is never public");
      }
    },
  }),
  commentFieldsSchema,
);

export type Comment = EntityOf<typeof comment>;
