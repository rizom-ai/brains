import type {
  EntityJobHandleContext,
  EntityDefinition,
} from "@brains/sdk/entities";
import {
  generationMachine,
  generationState,
  type EntityRuntimeAssets,
} from "@brains/sdk/internal/entity-runtime";
import type {
  imageMetadataSchema,
  ImageMetadata,
  StagedImageEntity,
} from "@brains/image";

type ImageDefinition = EntityDefinition<"image", typeof imageMetadataSchema>;
type ImageEntities = EntityJobHandleContext<unknown>["entities"];

/**
 * Save what a job made: over its pending placeholder when there is one,
 * else as a new image, as the entity plugin class's handlers saved it.
 */
export async function saveProcessedImage(
  entities: ImageEntities,
  image: ImageDefinition,
  id: string,
  made: { readonly content: string; readonly metadata: ImageMetadata },
): Promise<void> {
  const existing = await entities.get(image, id);
  if (existing) {
    await entities.update(image, existing, {
      content: made.content,
      metadata: made.metadata,
    });
    return;
  }
  await entities.create(image, {
    id,
    content: made.content,
    metadata: made.metadata,
  });
}

/** What an image is made from: the entry it is for, and as what. */
type ImageOrigin = Pick<
  ImageMetadata,
  "attachmentType" | "sourceEntityType" | "sourceEntityId"
>;

function sameOrigin(one: ImageOrigin, other: ImageOrigin): boolean {
  return (
    one.attachmentType === other.attachmentType &&
    one.sourceEntityType === other.sourceEntityType &&
    one.sourceEntityId === other.sourceEntityId
  );
}

/**
 * Whether an image to be made from `origin` may take the place of the stored
 * one that has its id: that one was to be made too and nothing came of it yet,
 * or it was made from the same entry. Any other only has the same name, such
 * as a photo somebody saved or is uploading.
 */
export function fillsImage(
  stored: { readonly metadata: Readonly<Record<string, unknown>> },
  origin: ImageOrigin,
): boolean {
  const { metadata } = stored;
  return (
    (generationState(stored) !== "filled" &&
      metadata["attachmentType"] !== "uploaded") ||
    (origin.sourceEntityId !== undefined && sameOrigin(metadata, origin))
  );
}

/**
 * Save staged image bytes, published with the record: over the image `id`
 * names when they may take its place, else as a new one, under the next free
 * id when that one is taken. An image `allocated` to the job by the route
 * that queued it is also filled by a repeated run.
 */
export async function saveStagedImage(
  assets: EntityRuntimeAssets,
  image: ImageDefinition,
  id: string,
  staged: StagedImageEntity,
  allocated: boolean,
): Promise<string> {
  const { metadata } = staged.entity;
  const stored = await assets.getStored(image, id);
  const replace =
    stored &&
    (fillsImage(stored, metadata) ||
      (allocated && sameOrigin(stored.metadata, metadata)))
      ? { replace: stored }
      : { deduplicate: true };
  const { entityId } = await assets.save(
    image,
    id,
    { metadata, ...replace },
    staged.stagedAsset,
  );
  return entityId;
}

/**
 * Mark a pending image failed, keeping it so the failure can be seen and
 * retried; one that is not there, or that has its bytes, is left alone. It
 * is read as stored, so no bytes are loaded and none are written back.
 */
export async function failPendingImage(
  entities: ImageEntities,
  assets: EntityRuntimeAssets,
  image: ImageDefinition,
  id: string,
  error: string,
): Promise<void> {
  const existing = await assets.getStored(image, id);
  if (!existing) return;
  const state = generationState(existing);
  const step = state === "failed" ? "failAgain" : "fail";
  if (!generationMachine.can(state, step)) return;
  await entities.update(image, existing, {
    metadata: {
      ...existing.metadata,
      status: "failed",
      processingError: error,
    },
  });
}
