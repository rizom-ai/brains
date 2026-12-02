// A published site bundles its declarations; this entry carries no runtime.
import {
  defineDataSource,
  type DataSourceDefinition,
} from "@brains/sdk/internal/site-runtime";
import { z } from "@rizom/site";
import { writingSchema } from "./writing";

const LIMIT = 100;
const postList = z.object({ posts: writingSchema.shape.posts });
const deckList = z.object({ decks: writingSchema.shape.decks });
const referenceList = z.object({
  references: writingSchema.shape.references,
});

/**
 * The Writing archive's data: every essay and presentation, and the members'
 * writing, read through the blog's, the decks' and the references' own
 * datasources so drafts and withdrawn pieces stay out of production the way
 * their own lists keep them out, and so this site carries none of the
 * plugins.
 */
export const writingDataSource: DataSourceDefinition = defineDataSource({
  id: "writing",
  name: "Rizom Writing DataSource",
  description:
    "The essays and presentations, and the members' writing, for the Writing archive",
  fetch: async (_query, _entities, context) => {
    const [postData, deckData, referenceData] = await Promise.all([
      context.dataSources.fetch(
        "@brains/blog:entities",
        { entityType: "post", query: { limit: LIMIT } },
        postList,
      ),
      context.dataSources.fetch(
        "@brains/decks:entities",
        { entityType: "deck", query: { limit: LIMIT } },
        deckList,
      ),
      context.dataSources.fetch(
        "@brains/reference:entities",
        { entityType: "reference", query: { limit: LIMIT } },
        referenceList,
      ),
    ]);
    return {
      posts: (postData ?? postList.parse({})).posts,
      decks: (deckData ?? deckList.parse({})).decks,
      references: (referenceData ?? referenceList.parse({})).references,
    };
  },
});
