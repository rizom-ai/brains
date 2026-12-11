import {
  defineEntity,
  z,
  type EntityDefinition,
  type EntityReader,
} from "@brains/sdk/entities";
import {
  DRAWN_PIECE_ID,
  drawnPieceUrl,
  IMAGE_ID,
  inkedImage,
  inkedImageUrl,
  isOneInk,
  paperstageSetMetadataSchema,
  servedPieceUrl,
  setPieces,
  type PaperstageModel,
} from "@brains/paperstage-format";
import { paperstagePiece } from "../paperstage-piece";
import { paperstageSet } from "../paperstage-set";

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
    }
  }
  return [...ids];
}

/** The pieces published sets name: the site build serves each as a file. */
async function servedPieceIds(entities: EntityReader): Promise<Set<string>> {
  const sets = await entities.list(paperstageSet).catch(() => []);
  return new Set(
    sets.flatMap((set) => {
      const metadata = paperstageSetMetadataSchema.safeParse(set.metadata);
      return metadata.success && metadata.data.status === "published"
        ? setPieces(set.content).map((piece) => piece.id)
        : [];
    }),
  );
}

/**
 * Each cut-out the reader can see, keyed by its id: a piece a published set
 * names by the file the site serves for it, any other as a data URL. A
 * cut-out that is not visible, or holds no bytes yet, is left out and not
 * shown. On a one-ink stage every picture comes already in its ink: a drawn
 * piece from the intake plugin, any other inked here as a data URL.
 */
export async function readCutouts(
  model: PaperstageModel,
  entities: EntityReader,
  stage?: string | null,
): Promise<Record<string, string>> {
  const served = await servedPieceIds(entities);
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
    if (stage && isOneInk(stage)) {
      const image = await entities.readBytes(imageShape, id);
      // A picture that cannot be read as one is shown as it is.
      if (image)
        images[id] = await inkedImage(image.bytes, stage).then(
          (inked) => `data:image/webp;base64,${base64(inked)}`,
          () => `data:${image.mediaType};base64,${base64(image.bytes)}`,
        );
      continue;
    }
    if (served.has(id)) {
      const image = await entities.get(imageShape, id);
      if (image) images[id] = servedPieceUrl(id, image.metadata);
      continue;
    }
    const image = await entities.readBytes(imageShape, id);
    if (image)
      images[id] = `data:${image.mediaType};base64,${base64(image.bytes)}`;
  }
  return images;
}
