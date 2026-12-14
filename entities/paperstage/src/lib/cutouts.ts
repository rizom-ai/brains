import type { EntityReader } from "@brains/sdk/entities";
import { imageShape } from "./image-shape";
import {
  DRAWN_PIECE_ID,
  drawnPieceUrl,
  IMAGE_ID,
  inkedImageUrl,
  isOneInk,
  type PaperstageModel,
} from "@brains/paperstage-format";
import { paperstagePiece } from "../paperstage-piece";

/** The image ids a paperstage's actors name, across every screen and detail. */
export function cutoutIds(model: PaperstageModel): string[] {
  const ids = new Set<string>();
  const screens = model.screens.flatMap((screen) => [
    screen,
    ...screen.details,
  ]);
  for (const screen of screens) {
    for (const face of screen.faces) {
      for (const part of face.parts) {
        if (part.kind === "actor" && IMAGE_ID.test(part.src)) ids.add(part.src);
      }
      for (const { src } of face.changes ?? []) {
        if (src && IMAGE_ID.test(src)) ids.add(src);
      }
    }
  }
  return [...ids];
}

/**
 * Each cut-out the reader can see, keyed by its id. A picture is named as
 * `entity://image/<id>`, which the site build serves as an optimized file in
 * its place, so no picture is inlined in the page. On a one-ink stage every
 * picture comes already in its ink, as the intake plugin serves it, drawn
 * pieces and images alike. A cut-out that is not visible is left out.
 */
export async function readCutouts(
  model: PaperstageModel,
  entities: EntityReader,
  stage?: string | null,
): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const id of cutoutIds(model)) {
    // A piece drawn for a visitor is served by the intake plugin.
    if (DRAWN_PIECE_ID.test(id)) {
      if (await entities.get(paperstagePiece, id))
        images[id] =
          stage && isOneInk(stage)
            ? inkedImageUrl(stage, id)
            : drawnPieceUrl(id);
      continue;
    }
    if (!(await entities.get(imageShape, id))) continue;
    images[id] =
      stage && isOneInk(stage) ? inkedImageUrl(stage, id) : imageReference(id);
  }
  return images;
}

/** How a page's data names an image the site build serves in its place. */
function imageReference(id: string): string {
  return `entity://image/${id}`;
}
