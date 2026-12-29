import {
  drawnPieceUrl,
  type PaperstageShelf,
  paperstageSetMetadataSchema,
  servedPieceUrl,
  setPieces,
} from "@brains/paperstage-format";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** What reading the published sets takes. */
export interface SetReads {
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntity" | "listEntities"
  >;
}

/**
 * A piece a visitor can use: the file the site serves for it, how it goes on
 * a screen, and the shelf it is found on. One on no shelf is served for the
 * talks that use it, and not offered.
 */
export interface ServedPiece {
  id: string;
  alt: string;
  url: string;
  actor: string;
  shelf?: PaperstageShelf;
}

/** A published set, with the pieces of it the site serves. */
export interface ServedSet {
  id: string;
  title: string;
  stages: string[];
  pieces: ServedPiece[];
}

/**
 * The published, public sets of pieces, in title order, each with the pieces
 * the brain has publicly: an image the site build serves because the set
 * names it, or a drawn piece this plugin serves. A set with no such piece is
 * left out.
 */
export async function servedSets(runtime: SetReads): Promise<ServedSet[]> {
  const sets = await runtime.entityReads.listEntities({
    entityType: "paperstage-set",
    options: { limit: 200, filter: { visibilityScope: "public" } },
  });
  const served = await Promise.all(
    sets.map(async (set): Promise<ServedSet | undefined> => {
      const metadata = paperstageSetMetadataSchema.safeParse(set.metadata);
      if (!metadata.success || metadata.data.status !== "published")
        return undefined;
      const pieces = await Promise.all(
        setPieces(set.content).map(
          async ({
            entityType,
            ...piece
          }): Promise<ServedPiece | undefined> => {
            const found = await runtime.entityReads.getEntity({
              entityType,
              id: piece.id,
              visibilityScope: "public",
            });
            if (!found) return undefined;
            return {
              ...piece,
              url:
                entityType === "paperstage-piece"
                  ? drawnPieceUrl(piece.id)
                  : servedPieceUrl(piece.id, found.metadata),
            };
          },
        ),
      );
      const found = pieces.filter((piece) => piece !== undefined);
      return found.length > 0
        ? {
            id: set.id,
            title: metadata.data.title,
            stages: metadata.data.stages,
            pieces: found,
          }
        : undefined;
    }),
  );
  return served
    .filter((set) => set !== undefined)
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Every served piece's URL, by its image id. */
export function servedImages(
  sets: readonly ServedSet[],
): Record<string, string> {
  return Object.fromEntries(
    sets.flatMap((set) => set.pieces.map((piece) => [piece.id, piece.url])),
  );
}
