import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import {
  extractMarkdownImages,
  fetchImageAsBase64,
  isHttpUrl,
  type ExtractedImage,
} from "@brains/image";
import { getErrorMessage } from "@brains/utils/error";
import type { ImageFetcher } from "./frontmatter-image-converter";
import { getOrCreateImageEntity, type ImageEntry } from "./image-entity-helper";

/**
 * Detection info for a single inline image
 */
export interface InlineImageDetection {
  /** The source URL of the image */
  sourceUrl: string;
  /** The alt text from the markdown */
  alt: string;
  /** The original markdown syntax including alt and URL */
  originalMarkdown: string;
  /** The post slug for generating image IDs */
  postSlug: string;
}

/**
 * Result of inline image conversion
 */
export interface InlineConversionResult {
  /** The (potentially modified) content */
  content: string;
  /** Whether any conversion was performed */
  converted: boolean;
  /** Number of images converted */
  convertedCount: number;
  /** What each converted image was written as, and what replaced it */
  replacements: ImageReplacement[];
  /** Why each image that could not be converted failed */
  failures: string[];
}

/** One image in the markdown, and the entity reference that takes its place. */
export interface ImageReplacement {
  from: string;
  to: string;
}

/**
 * Put each reference in place of its image, one occurrence per replacement.
 * An image the content no longer holds is left out, and not counted.
 */
export function applyImageReplacements(
  content: string,
  replacements: readonly ImageReplacement[],
): { content: string; applied: number } {
  return replacements.reduce(
    (result, { from, to }) =>
      result.content.includes(from)
        ? {
            content: result.content.replace(from, () => to),
            applied: result.applied + 1,
          }
        : result,
    { content, applied: 0 },
  );
}

/**
 * Converts inline markdown image URLs to entity:// references
 *
 * When markdown content has `![alt](https://...)`:
 * 1. Detects all HTTP image URLs in the body (not in code blocks)
 * 2. Fetches each image from its URL
 * 3. Creates image entities (or reuses existing by sourceUrl)
 * 4. Replaces URLs with entity://image/{id} references
 */
export class MarkdownImageConverter {
  private entityService: ServiceEntityMirrorClient;
  private fetcher: ImageFetcher;
  private logger: Logger;

  constructor(
    entityService: ServiceEntityMirrorClient,
    logger: Logger,
    fetcher: ImageFetcher = fetchImageAsBase64,
  ) {
    this.entityService = entityService;
    this.fetcher = fetcher;
    this.logger = logger.child("MarkdownImageConverter");
  }

  /**
   * Detect all inline images that need conversion
   * Uses AST parsing via remark for robust detection
   *
   * @param content The markdown content to scan
   * @param postSlug The slug of the post (for generating image IDs)
   * @returns Array of detected images needing conversion
   */
  detectInlineImages(
    content: string,
    postSlug: string,
  ): InlineImageDetection[] {
    const detections: InlineImageDetection[] = [];

    // Use AST-based extraction (automatically excludes code blocks)
    const images = extractMarkdownImages(content);

    for (const image of images) {
      // Skip non-HTTP URLs
      if (!isHttpUrl(image.url)) {
        continue;
      }

      // Skip already converted entity:// references
      if (image.url.startsWith("entity://")) {
        continue;
      }

      // Reconstruct the original markdown for replacement
      const originalMarkdown = this.reconstructMarkdown(image);

      detections.push({
        sourceUrl: image.url,
        alt: image.alt,
        originalMarkdown,
        postSlug,
      });
    }

    return detections;
  }

  /**
   * Reconstruct the original markdown syntax from extracted image
   */
  private reconstructMarkdown(image: ExtractedImage): string {
    if (image.title) {
      return `![${image.alt}](${image.url} "${image.title}")`;
    }
    return `![${image.alt}](${image.url})`;
  }

  /**
   * Convert all inline image URLs to entity references
   *
   * @param content The markdown content to convert
   * @param postSlug The slug of the post (for generating image IDs)
   * @param entry The entry the content is, whose readers read its images
   * @returns Conversion result with updated content
   */
  async convert(
    content: string,
    postSlug: string,
    entry: ImageEntry,
  ): Promise<InlineConversionResult> {
    const detections = this.detectInlineImages(content, postSlug);

    if (detections.length === 0) {
      return {
        content,
        converted: false,
        convertedCount: 0,
        replacements: [],
        failures: [],
      };
    }

    const replacements: ImageReplacement[] = [];
    const failures: string[] = [];
    let imageIndex = 0;

    for (const detection of detections) {
      try {
        const imageId = await this.createImageEntity(
          detection,
          imageIndex++,
          entry,
        );

        // Replace the original markdown with entity reference
        // Preserve the alt text
        replacements.push({
          from: detection.originalMarkdown,
          to: `![${detection.alt}](entity://image/${imageId})`,
        });

        this.logger.debug("Converted inline image", {
          sourceUrl: detection.sourceUrl,
          imageId,
        });
      } catch (error) {
        const message = getErrorMessage(error);
        failures.push(`${detection.sourceUrl}: ${message}`);
        this.logger.warn("Failed to convert inline image", {
          sourceUrl: detection.sourceUrl,
          error: message,
        });
        // Continue with other images - don't fail entire conversion
      }
    }

    const { content: modifiedContent, applied } = applyImageReplacements(
      content,
      replacements,
    );
    return {
      content: modifiedContent,
      converted: applied > 0,
      convertedCount: applied,
      replacements,
      failures,
    };
  }

  private async createImageEntity(
    detection: InlineImageDetection,
    index: number,
    { entityType, entityId }: ImageEntry,
  ): Promise<string> {
    const { sourceUrl, alt, postSlug } = detection;
    return getOrCreateImageEntity(
      {
        entityType,
        entityId,
        id: `${postSlug}-inline-${index}`,
        title: alt || `Inline image ${index + 1} for ${postSlug}`,
        alt: alt || "",
        sourceUrl,
      },
      this.entityService,
      this.fetcher,
      this.logger,
    );
  }
}
