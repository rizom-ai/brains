import {
  defineDataSource,
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { storyfold } from "./storyfold";
import { readCutouts } from "./lib/cutouts";
import { parseStoryfold } from "@brains/storyfold-format";

/**
 * Storyfold: one entity, a presentation in layers, read by its list and detail
 * templates through one data source. The detail page parses the outline;
 * the list reads only the frontmatter.
 */
export const storyfoldPackage: EntityPackageDefinition<
  readonly [typeof storyfold],
  readonly []
> = defineEntityPackage({
  id: "storyfold",
  entities: [storyfold],
  dataSources: [
    defineDataSource({
      id: "entities",
      name: "Storyfold",
      description: "Storyfold for their list and their pages",
      entity: storyfold,
      defaultSort: [
        { field: "publishedAt", direction: "desc", nullsLast: true },
      ],
      // JSON with nulls for what a file leaves out, and the entity fields
      // the site builder links by.
      transform: (entry) => ({
        id: entry.id,
        entityType: entry.entityType,
        created: entry.created,
        updated: entry.updated,
        content: entry.content,
        metadata: {
          title: entry.metadata.title,
          slug: entry.metadata.slug,
          status: entry.metadata.status,
          description: entry.metadata.description ?? null,
          publishedAt: entry.metadata.publishedAt ?? null,
          event: entry.metadata.event ?? null,
          author: entry.metadata.author ?? null,
          stage: entry.metadata.stage ?? null,
          backdrop: entry.metadata.backdrop ?? null,
        },
      }),
      list: (items) => ({ storyfold: [...items] }),
      detail: async ({ item, entities }) => {
        const model = parseStoryfold(item.content);
        // The stage it states, or none: the site's theme then has the say.
        const stage = item.metadata.stage ?? null;
        // The storyfold's own backdrop, or none: the template then takes the
        // stage's (ridges, or the rizom night's none).
        const backdrop = item.metadata.backdrop ?? null;
        return {
          title: item.metadata.title,
          model,
          images: await readCutouts(model, entities, backdrop ?? undefined),
          stage,
          backdrop,
          author: item.metadata.author ?? null,
          id: item.id,
        };
      },
    }),
  ],
});

export default storyfoldPackage;

export { storyfold } from "./storyfold";
