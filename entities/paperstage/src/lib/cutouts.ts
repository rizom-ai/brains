import {
  defineEntity,
  z,
  type EntityDefinition,
  type EntityReader,
} from "@brains/sdk/entities";
import { IMAGE_ID, type PaperstageModel } from "@brains/paperstage-format";

/**
 * The image type as a paperstage reads it: by id, for its bytes. The type is the
 * image package's; a paperstage reads it by this shape and never installs it.
 */
export const imageShape: EntityDefinition<
  "image",
  z.ZodObject<Record<string, never>, z.core.$loose>
> = defineEntity({
  type: "image",
  purpose: "An image a paperstage shows as a cut-out.",
  metadata: z.looseObject({}),
  config: { binaryStorage: "asset" },
});

function base64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** The image ids a paperstage's actors name, across every screen and detail. */
export function cutoutIds(model: PaperstageModel, backdrop?: string): string[] {
  const ids = new Set<string>();
  // A backdrop that names an image entity is read like a cut-out.
  if (
    backdrop !== undefined &&
    !["ridges", "none"].includes(backdrop) &&
    IMAGE_ID.test(backdrop)
  )
    ids.add(backdrop);
  const screens = model.screens.flatMap((screen) => [
    screen,
    ...screen.details,
  ]);
  for (const screen of screens) {
    for (const face of screen.faces) {
      for (const part of face.parts) {
        if (part.kind === "actor" && IMAGE_ID.test(part.src)) ids.add(part.src);
      }
    }
  }
  return [...ids];
}

/**
 * Each cut-out the reader can see, as a data URL keyed by its id. A cut-out
 * that is not visible, or holds no bytes yet, is left out and not shown.
 */
export async function readCutouts(
  model: PaperstageModel,
  entities: EntityReader,
  backdrop?: string,
): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const id of cutoutIds(model, backdrop)) {
    const image = await entities.readBytes(imageShape, id);
    if (image)
      images[id] = `data:${image.mediaType};base64,${base64(image.bytes)}`;
  }
  return images;
}
