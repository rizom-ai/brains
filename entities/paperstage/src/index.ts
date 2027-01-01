import { z } from "@brains/sdk/entities";
import {
  defineDataSource,
  defineEntityPackage,
  type EntityPackageDefinition,
  type EntityReader,
} from "@brains/sdk/entities";
import { paperstage } from "./paperstage";
import { paperstagePiece } from "./paperstage-piece";
import { paperstageSet } from "./paperstage-set";
import { readCutouts } from "./lib/cutouts";
import { drawingsIn, inStageFamily } from "./lib/family-drawings";
import {
  embedAddresses,
  isOneInk,
  paperstageAction,
  paperstageActionSchema,
  parsePaperstage,
  type PaperstageAction,
} from "@brains/paperstage-format";

/** A paperstage as its page reads it: stored, or as the list source gives it. */
interface PageSource {
  readonly id: string;
  readonly entityType: string;
  readonly content: string;
  readonly metadata: {
    readonly title: string;
    readonly slug: string;
    readonly status: string;
    readonly stage?: string | null | undefined;
    readonly paper?: string | null | undefined;
    readonly author?: string | null | undefined;
    readonly actionLabel?: string | null | undefined;
    readonly actionHref?: string | null | undefined;
  };
}

/** What a paperstage's page is drawn from: its outline parsed, its pictures read. */
/** A paperstage's page, as its templates take it. */
interface PaperstagePage {
  readonly title: string;
  readonly model: ReturnType<typeof parsePaperstage>;
  readonly images: Record<string, string>;
  readonly inked: boolean;
  readonly stage: string | null;
  readonly paper: string | null;
  readonly author: string | null;
  readonly action: PaperstageAction | null;
  readonly id: string;
  readonly embed: ReturnType<typeof embedAddresses> | null;
  readonly entry: {
    readonly id: string;
    readonly entityType: string;
    readonly content: string;
    readonly metadata: { readonly slug: string };
  };
}

async function pageOf(
  item: PageSource,
  entities: EntityReader,
): Promise<PaperstagePage> {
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
    // What its page keeps in the player's bar, if it names something.
    action: paperstageAction(item.metadata),
    // What the player calls it when it asks the brain about it. Not the
    // record's id: in a visitor's that is the key of its private link.
    id: item.metadata.slug,
    // Published, other sites may play it: as a frame, or from its markdown.
    embed:
      item.metadata.status === "published"
        ? embedAddresses(item.metadata.slug)
        : null,
    // The entry as the site builder knows it, which it gives the address of
    // the site's list of paperstages: the page offers that, and home, as ways
    // out for a reader in an app with no back button.
    entry: {
      id: item.id,
      entityType: item.entityType,
      content: "",
      metadata: { slug: item.metadata.slug },
    },
  };
}

/** The home section's query: the ways out its site names, if any. */
const homeQuerySchema = z.object({
  query: z
    .object({ links: z.array(paperstageActionSchema).optional() })
    .optional(),
});

/** How many paperstages the home page looks through for the one marked home. */
const HOME_SEARCH = 500;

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
          featured: entry.metadata.featured ?? false,
          home: entry.metadata.home ?? false,
          author: entry.metadata.author ?? null,
          stage: entry.metadata.stage ?? null,
          paper: entry.metadata.paper ?? null,
          actionLabel: entry.metadata.actionLabel ?? null,
          actionHref: entry.metadata.actionHref ?? null,
        },
      }),
      // Featured examples lead; their existing publication order stays intact.
      // The home page's paperstage is the home page, not one more in the list.
      list: (items) => ({
        paperstage: items
          .filter((item) => !item.metadata.home)
          .sort(
            (a, b) => Number(b.metadata.featured) - Number(a.metadata.featured),
          ),
      }),
      detail: async ({ item, entities }) => pageOf(item, entities),
    }),
    // The home page's paperstage: the published one its frontmatter marks
    // `home: true`, so a brain picks its home page in its content.
    defineDataSource({
      id: "home",
      name: "Paperstage home",
      description: "The published paperstage marked as the home page's",
      fetch: async (query, entities) => {
        const all = await entities.list(paperstage, { limit: HOME_SEARCH });
        const home = all.find(
          (item) =>
            item.metadata.home === true && item.metadata.status === "published",
        );
        if (!home)
          throw new Error(
            "No published paperstage is marked home: true, so the home page has none to play",
          );
        const page = await pageOf(home, entities);
        // The ways out its site names, under the player's ⋯.
        const links = homeQuerySchema.safeParse(query).data?.query?.links;
        return links ? { ...page, links } : page;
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
