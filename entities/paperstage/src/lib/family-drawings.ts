import type { EntityReader } from "@brains/sdk/entities";
import {
  familyDrawingId,
  familyDrawingUrl,
  pictureFamily,
} from "@brains/paperstage-format";
import { paperstagePiece } from "../paperstage-piece";

/** Whether the reader sees a drawn piece or drawing by its id. */
export function drawingsIn(
  entities: EntityReader,
): (id: string) => Promise<boolean> {
  return async (id) => (await entities.get(paperstagePiece, id)) !== null;
}

/**
 * The pictures a stage shows in its own family: each of `images` that has
 * a drawing in the stage's family is served as that drawing; the rest stay
 * as they are. A one-ink stage, and no stage, show cut paper.
 */
export async function inStageFamily(
  images: Readonly<Record<string, string>>,
  exists: (id: string) => Promise<boolean>,
  stage: string | null | undefined,
): Promise<Record<string, string>> {
  const family = pictureFamily(stage);
  const resolved = await Promise.all(
    Object.entries(images).map(async ([id, url]): Promise<[string, string]> => {
      const drawing = familyDrawingId(id, family);
      return [id, (await exists(drawing)) ? familyDrawingUrl(drawing) : url];
    }),
  );
  return Object.fromEntries(resolved);
}
