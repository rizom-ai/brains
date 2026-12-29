import { piecePalette } from "@brains/paperstage-format";
import { PASTE_PAGE_PATH } from "./state";

/** Where a drawn piece is served, in the inks of `stage`. */
export function cutoutUrl(stage: string | undefined, id: string): string {
  return `${PASTE_PAGE_PATH}/cutouts/${piecePalette(stage)}/${id}.svg`;
}
