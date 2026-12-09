import {
  defineDataSource,
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { paperstage } from "./paperstage";
import { paperstagePiece } from "./paperstage-piece";
import { paperstageSet } from "./paperstage-set";
import { readCutouts } from "./lib/cutouts";
import { parsePaperstage } from "@brains/paperstage-format";

/**
 * Paperstage: one entity, a presentation in layers, read by its list and detail
 * templates through one data source. The detail page parses the outline;
 * the list reads only the frontmatter.
 */
export const paperstagePackage: EntityPackageDefinition<
  readonly [typeof paperstage],
  readonly []
> = defineEntityPackage({
  id: "paperstage",
  entities: [paperstage],
  dataSources: [
    defineDataSource({
      id: "entities",
      name: "Paperstage",
      description: "Paperstages for their list and their pages",
      entity: paperstage,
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
      list: (items) => ({ paperstage: [...items] }),
      detail: async ({ item, entities }) => {
        const model = parsePaperstage(item.content);
        // The stage it states, or none: the site's theme then has the say.
        const stage = item.metadata.stage ?? null;
        // The paperstage's own backdrop, or none: the template then takes the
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

export default paperstagePackage;

export { paperstage } from "./paperstage";
export { paperstageSet } from "./paperstage-set";

/**
 * Sets of pieces visitors can put on their paperstages: a package of its
 * own, installed with the paperstage package.
 */
export const paperstageSetPackage: EntityPackageDefinition<
  readonly [typeof paperstageSet],
  readonly []
> = defineEntityPackage({
  id: "paperstage-set",
  entities: [paperstageSet],
});

export { paperstagePiece } from "./paperstage-piece";

/**
 * Pieces the brain draws for visitors: a package of its own, installed with
 * the paperstage package, whose draw job other packages queue by contract.
 */
export const paperstagePiecePackage: EntityPackageDefinition<
  readonly [typeof paperstagePiece],
  readonly []
> = defineEntityPackage({
  id: "paperstage-piece",
  entities: [paperstagePiece],
});
