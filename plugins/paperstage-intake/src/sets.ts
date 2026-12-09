import {
  paperstageSetMetadataSchema,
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

/** A piece a visitor can use: the file the site serves for it, and how it goes on a screen. */
export interface ServedPiece {
  id: string;
  alt: string;
  url: string;
  actor: string;
}

/** A published set, with the pieces of it the site serves. */
export interface ServedSet {
  id: string;
  title: string;
  stages: string[];
  pieces: ServedPiece[];
}

/** Where the site build writes an image a published entity names. */
function servedUrl(id: string, metadata: Record<string, unknown>): string {
  const format = metadata["format"];
  return `/images/${id}.${typeof format === "string" && /^[a-z0-9]+$/.test(format) ? format : "png"}`;
}

/**
 * The published, public sets of pieces, in title order, each with the pieces
 * whose image the brain has publicly: the site build serves exactly those,
 * because the set names them. A set with no such piece is left out.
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
          async (piece): Promise<ServedPiece | undefined> => {
            const image = await runtime.entityReads.getEntity({
              entityType: "image",
              id: piece.id,
              visibilityScope: "public",
            });
            return image
              ? { ...piece, url: servedUrl(piece.id, image.metadata) }
              : undefined;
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
