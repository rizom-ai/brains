import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { discussionMetadataSchema, DISCUSSION_ENTITY_TYPE } from "./schema";

/**
 * A discussion: a thread on another site that links to one of the brain's
 * domains, kept so the Anchor sees it in the Inbox and knows when new
 * comments arrive. Its fields are its metadata and it has no body: the
 * comments are read from the thread's source when the thread is opened,
 * never stored. Written only by the discussions service from what sources
 * observe; restricted, and kept out of search, embeddings and projections.
 */
export const discussionEntity: EntityDefinition<
  "discussion",
  typeof discussionMetadataSchema
> = defineEntity({
  type: DISCUSSION_ENTITY_TYPE,
  purpose:
    "A thread on another site, such as Hacker News, that links to one of the brain's domains: where it is, its title, points and comment count, and what the owner has seen of it. Restricted attention data for the owner; never the comments themselves.",
  classification: "system",
  metadata: discussionMetadataSchema,
  // Fields and nothing under them: stored as a YAML file.
  hasBody: false,
  config: {
    storage: "yaml",
    // Written only from what a source observed and what the owner marked.
    actionPolicy: {
      create: "never",
      update: "never",
      extract: "never",
      publish: "never",
    },
    embeddable: false,
    fullTextSearchable: false,
    projectionSource: false,
    projectionSourceRole: "excluded",
  },
  validatePersist: ({ visibility }) => {
    if (visibility !== "restricted") {
      throw new Error("Discussions must have restricted visibility");
    }
  },
});
