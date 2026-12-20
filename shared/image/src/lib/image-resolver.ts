import type {
  ICoreEntityService,
  BaseEntity,
  EntityContentForm,
} from "@brains/sdk/internal/entity-runtime";
import { updateFrontmatterField } from "@brains/utils/markdown";
import { FRONTMATTER_BLOCK } from "@brains/utils/markdown-frontmatter";
import { fromYaml } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";
import { imageSchema, type ResolvedImage } from "../schemas/image";
import { imageDataUrl } from "./image-bytes";

const frontmatterRecordSchema = z.record(z.string(), z.unknown());

/**
 * Resolve an image entity by ID and return display-ready data
 *
 * @param imageId - The image entity ID to resolve
 * @param entityService - Entity service for fetching the image
 * @returns ResolvedImage with url, alt, title, width, height - or null if not found
 */
export async function resolveImage(
  imageId: string,
  entityService: ICoreEntityService,
): Promise<ResolvedImage | undefined> {
  const image = await entityService.getEntity(
    { entityType: "image", id: imageId },
    imageSchema,
  );

  if (!image) {
    return undefined;
  }

  // A pending or failed image has no bytes, so nothing to render yet.
  const { width, height } = image.metadata;
  if (width === undefined || height === undefined) return undefined;

  // Inline rendering needs a data URL; an asset is encoded here explicitly.
  const url = await imageDataUrl(entityService, image);
  if (!url) return undefined;

  return {
    url,
    alt: image.metadata.alt ?? "",
    title: image.metadata.title ?? "",
    width,
    height,
  };
}

/**
 * Extract coverImageId from entity content frontmatter
 *
 * This works for any entity type that stores coverImageId in YAML frontmatter.
 * No adapter-specific implementation needed.
 *
 * @param entity - The entity to extract coverImageId from
 * @returns The coverImageId string, or undefined if not found
 */
function extractFrontmatterStringField(
  entity: { content: string },
  field: string,
): string | undefined {
  // Group 1 is the inner YAML, so only that slice is parsed, not the body.
  const match = FRONTMATTER_BLOCK.exec(entity.content);
  if (!match?.[1]) return undefined;
  try {
    const parsed = frontmatterRecordSchema.safeParse(fromYaml(match[1]));
    if (parsed.success) {
      const value = parsed.data[field];
      return typeof value === "string" ? value : undefined;
    }
  } catch {
    // fromYaml raises on a malformed frontmatter block. There is no field
    // to read out of one, which is the same answer as a missing field.
    return undefined;
  }
  return undefined;
}

export function extractCoverImageId(entity: {
  content: string;
}): string | undefined {
  return extractFrontmatterStringField(entity, "coverImageId");
}

export function extractOgImageId(entity: {
  content: string;
}): string | undefined {
  return extractFrontmatterStringField(entity, "ogImageId");
}

type ImageTarget = Pick<BaseEntity, "content" | "metadata">;

/** A body has no header to edit, even if its opening text looks like one. */
function setImageId<T extends ImageTarget>(
  entity: T,
  key: "coverImageId" | "ogImageId",
  imageId: string | null,
  form: EntityContentForm,
): T {
  if (form === "document")
    return {
      ...entity,
      content: updateFrontmatterField(entity.content, key, imageId),
    };
  const metadata = { ...entity.metadata };
  if (imageId === null) delete metadata[key];
  else metadata[key] = imageId;
  return { ...entity, metadata };
}

export function setCoverImageId<T extends ImageTarget>(
  entity: T,
  imageId: string | null,
  form: EntityContentForm,
): T {
  return setImageId(entity, "coverImageId", imageId, form);
}

export function setOgImageId<T extends ImageTarget>(
  entity: T,
  imageId: string | null,
  form: EntityContentForm,
): T {
  return setImageId(entity, "ogImageId", imageId, form);
}

/**
 * Resolve cover image for any entity with coverImageId in frontmatter
 *
 * This utility provides a unified way to resolve cover images for any entity type.
 * It extracts coverImageId from the entity's YAML frontmatter and resolves it.
 * No adapter-specific implementation needed.
 *
 * @param entity - The entity to resolve cover image for
 * @param entityService - Entity service for fetching the image
 * @returns ResolvedImage with url, alt, title, width, height - or undefined if not found
 */
export async function resolveEntityCoverImage(
  entity: BaseEntity,
  entityService: ICoreEntityService,
): Promise<ResolvedImage | undefined> {
  const coverImageId = extractCoverImageId(entity);
  if (!coverImageId) {
    return undefined;
  }

  return resolveImage(coverImageId, entityService);
}
