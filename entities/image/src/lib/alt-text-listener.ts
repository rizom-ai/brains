import type { ActorRef } from "@brains/contracts";
import { imageMetadataSchema, type ImageMetadata } from "@brains/image";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  writeOnCurrent,
  type WriteOnCurrentOptions,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";
import { endsHanging, withoutDanglingEnd } from "../jobs/describe-image";
import { altTextAction } from "./alt-text-policy";

/** What the alt-text listener reads, writes and queues through. */
export interface AltTextDeps {
  /** Whether the brain has a model that reads images. */
  readonly canDescribe: () => boolean;
  /** An image as stored, at every visibility, without its bytes. */
  readonly readStored: (id: string) => Promise<BaseEntity | null>;
  /** The public images, as stored. */
  readonly listPublic: () => Promise<BaseEntity[]>;
  /** Write an image over the version that was read, or be refused. */
  readonly update: WriteOnCurrentOptions<BaseEntity>["write"];
  readonly enqueueDescribe: (imageId: string) => Promise<unknown>;
}

/** An entity change, as the entity events carry it. */
export interface ImageChangeEvent {
  readonly entityType: string;
  readonly entityId: string;
  readonly entity?: BaseEntity | undefined;
  readonly previousMetadata?: Record<string, unknown> | undefined;
  /** Who made the change; a service's write is never the owner's edit. */
  readonly actor?: ActorRef | undefined;
}

const metadataOf = (value: unknown): Partial<ImageMetadata> | undefined => {
  const parsed = imageMetadataSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

/** Whether alt text the brain wrote was cut on a word that leaves it hanging. */
const isCutShort = (
  metadata: Partial<ImageMetadata> | undefined,
): metadata is Partial<ImageMetadata> & { alt: string } =>
  metadata?.altSource === "generated" &&
  metadata.alt !== undefined &&
  endsHanging(metadata.alt);

/** Change the record as stored now, its bytes left as they are. */
function changeStored(
  deps: AltTextDeps,
  id: string,
  change: (metadata: BaseEntity["metadata"]) => Partial<ImageMetadata> | null,
): Promise<WriteOnCurrentOutcome> {
  return writeOnCurrent<BaseEntity>({
    read: () => deps.readStored(id),
    change: (image) => {
      const changed = change(image.metadata);
      return changed
        ? { ...image, metadata: { ...image.metadata, ...changed } }
        : undefined;
    },
    write: deps.update,
  });
}

/**
 * Queue a description for a public image whose alt text is a stand-in, or
 * mark alt text someone rewrote as the owner's, so no description replaces it.
 */
export async function handleImageChange(
  deps: AltTextDeps,
  change: ImageChangeEvent,
): Promise<void> {
  if (change.entityType !== "image" || !change.entity) return;
  const metadata = metadataOf(change.entity.metadata);
  if (!metadata) return;
  const action = altTextAction({
    visibility: change.entity.visibility,
    metadata,
    previousMetadata: change.previousMetadata
      ? { ...change.previousMetadata }
      : undefined,
  });
  if (action === "describe" && deps.canDescribe()) {
    await deps.enqueueDescribe(change.entityId);
  }
  if (action === "mark-owner" && change.actor?.kind !== "service") {
    // The alt text stored now must still be the edit's.
    await changeStored(deps, change.entityId, (stored) =>
      stored["alt"] === metadata.alt ? { altSource: "owner" } : null,
    );
  }
}

/**
 * Queue a description for every public image whose alt text is a stand-in,
 * and trim generated alt text an earlier release cut on a word that leaves
 * it hanging ("…towns, and").
 */
export async function queueUndescribedImages(deps: AltTextDeps): Promise<void> {
  const images = await deps.listPublic();
  for (const image of images) {
    const metadata = metadataOf(image.metadata);
    if (!metadata) continue;
    if (isCutShort(metadata)) {
      await changeStored(deps, image.id, (stored) => {
        const now = metadataOf(stored);
        return isCutShort(now) ? { alt: withoutDanglingEnd(now.alt) } : null;
      });
    } else if (
      deps.canDescribe() &&
      altTextAction({ visibility: image.visibility, metadata }) === "describe"
    ) {
      await deps.enqueueDescribe(image.id);
    }
  }
}
