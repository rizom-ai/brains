import {
  internalFullScope,
  type ContentVisibility,
  type ServiceEntityMirrorClient,
} from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { stageImageEntity } from "@brains/image";

/** Function to fetch an image URL and return base64 data URL */
export type ImageFetcher = (url: string) => Promise<string>;

/** The address of the entry whose text names an image. */
export interface ImageEntry {
  entityType: string;
  entityId: string;
}

interface ImageEntityParams extends ImageEntry {
  id: string;
  title: string;
  alt: string;
  sourceUrl: string;
}

/**
 * The image an entry names by URL: one saved from that URL before, or else
 * fetched and saved as the entry's, read by whoever may read the entry.
 * Shared by the cover and the inline conversion.
 */
export async function getOrCreateImageEntity(
  params: ImageEntityParams,
  entityService: ServiceEntityMirrorClient,
  fetcher: ImageFetcher,
  logger: Logger,
): Promise<string> {
  const { sourceUrl, entityType, entityId } = params;
  const entry = await entityService.getEntityRaw({
    entityType,
    id: entityId,
    visibilityScope: internalFullScope(
      "an image fetched for an entry is stored at the entry's own level",
    ),
  });
  if (!entry) throw new Error(`${entityType}/${entityId} no longer exists`);
  const source = { sourceEntityType: entityType, sourceEntityId: entityId };

  // One anyone may read, or this entry's own. Another private entry's image
  // stays out: it would say that entry names the same address.
  const saved = async (filter: {
    metadata: Record<string, string>;
    visibilityScope?: ContentVisibility;
  }): Promise<string | undefined> => {
    const [image] = await entityService.listEntities({
      entityType: "image",
      options: { filter, limit: 1 },
    });
    return image?.id;
  };
  const existing =
    (await saved({ metadata: { sourceUrl } })) ??
    (await saved({
      metadata: { sourceUrl, ...source },
      visibilityScope: internalFullScope(
        "an image fetched for an entry before is found again for it",
      ),
    }));

  if (existing) {
    logger.debug("Reusing existing image entity", {
      sourceUrl,
      imageId: existing,
    });
    // It came from this entry too; one in the library by itself stays so.
    await entityService.addFileOrigin({
      file: { entityType: "image", id: existing },
      entry: { entityType, id: entityId },
    });
    return existing;
  }

  const dataUrl = await fetcher(sourceUrl);
  const { entity, stagedAsset } = await stageImageEntity(
    entityService,
    { dataUrl },
    { title: params.title, alt: params.alt, sourceUrl, ...source },
  );

  // The ID is derived from the post, so another image of it may hold it
  // already: an image added later, or one whose URL changed. That image
  // keeps its ID; this one takes the next free suffix.
  const result = await entityService.createEntity({
    entity: {
      id: params.id,
      ...entity,
      visibility: entry.visibility,
      ...(entry.groups && { groups: entry.groups }),
    },
    stagedAsset,
    options: { deduplicateId: true },
  });

  logger.debug("Created image entity from URL", {
    sourceUrl,
    imageId: result.entityId,
  });

  return result.entityId;
}
