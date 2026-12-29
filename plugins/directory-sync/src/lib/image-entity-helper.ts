import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { stageImageEntity } from "@brains/image";

/** Function to fetch an image URL and return base64 data URL */
export type ImageFetcher = (url: string) => Promise<string>;

interface ImageEntityParams {
  id: string;
  title: string;
  alt: string;
  sourceUrl: string;
}

/**
 * Find an existing image entity by sourceUrl, or fetch + create a new one.
 * Shared by FrontmatterImageConverter and MarkdownImageConverter.
 */
export async function getOrCreateImageEntity(
  params: ImageEntityParams,
  entityService: ServiceEntityMirrorClient,
  fetcher: ImageFetcher,
  logger: Logger,
): Promise<string> {
  const { sourceUrl } = params;

  // Check for existing image with this sourceUrl (deduplication)
  const existing = await entityService.listEntities({
    entityType: "image",
    options: {
      filter: { metadata: { sourceUrl } },
      limit: 1,
    },
  });

  if (existing[0]) {
    logger.debug("Reusing existing image entity", {
      sourceUrl,
      imageId: existing[0].id,
    });
    return existing[0].id;
  }

  const dataUrl = await fetcher(sourceUrl);
  const { entity, stagedAsset } = await stageImageEntity(
    entityService,
    { dataUrl },
    { title: params.title, alt: params.alt, sourceUrl },
  );

  // The ID is derived from the post, so another image of it may hold it
  // already: an image added later, or one whose URL changed. That image
  // keeps its ID; this one takes the next free suffix.
  const result = await entityService.createEntity({
    entity: { id: params.id, ...entity },
    stagedAsset,
    options: { deduplicateId: true },
  });

  logger.debug("Created image entity from URL", {
    sourceUrl,
    imageId: result.entityId,
  });

  return result.entityId;
}
