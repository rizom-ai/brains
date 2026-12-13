import {
  defineDataSource,
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { paperstage } from "./paperstage";
import { paperstagePiece } from "./paperstage-piece";
import { paperstageSet } from "./paperstage-set";
import { readCutouts } from "./lib/cutouts";
import { drawingsIn, inStageFamily } from "./lib/family-drawings";
import {
  embedAddresses,
  isOneInk,
  parsePaperstage,
} from "@brains/paperstage-format";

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
          paper: entry.metadata.paper ?? null,
        },
      }),
      list: (items) => ({ paperstage: [...items] }),
      detail: async ({ item, entities }) => {
        const model = parsePaperstage(item.content);
        // The stage it states, or none: the site's theme then has the say.
        const stage = item.metadata.stage ?? null;
        return {
          title: item.metadata.title,
          model,
          // A one-ink stage inks its pictures; any other shows each in its
          // family, where it has a drawing in it.
          images: isOneInk(stage)
            ? await readCutouts(model, entities, stage)
            : await inStageFamily(
                await readCutouts(model, entities, stage),
                drawingsIn(entities),
                stage,
              ),
          // Its pictures come already in a one-ink stage's ink.
          inked: isOneInk(stage),
          stage,
          // The paper it names, or none: it then plays on its stage's own.
          paper: item.metadata.paper ?? null,
          author: item.metadata.author ?? null,
          id: item.id,
          // Published, other sites may play it: as a frame, or from its markdown.
          embed:
            item.metadata.status === "published"
              ? embedAddresses(item.metadata.slug)
              : null,
          // The entry as the site builder knows it, which it gives the
          // address of the site's list of paperstages: the page offers that,
          // and home, as ways out for a reader in an app with no back button.
          entry: {
            id: item.id,
            entityType: item.entityType,
            content: "",
            metadata: { slug: item.metadata.slug },
          },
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

export {
  paperstageDrawnPiecesPackage,
  drawnPiecesWorkspace,
} from "./drawn-pieces";
