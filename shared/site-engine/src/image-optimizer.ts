import type { Logger } from "@brains/utils/logger";
import type { Dirent } from "fs";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import { join } from "path";
import { getErrorMessage } from "@brains/utils/error";

/** Target widths for responsive variants (ascending) */
const VARIANT_WIDTHS = [480, 960, 1920] as const;

/** The narrowest and widest variant widths. */
const [MIN_WIDTH] = VARIANT_WIDTHS;
const MAX_WIDTH = 1920;

/** WebP quality setting (0-100) */
const WEBP_QUALITY = 80;

/** Default sizes attribute for responsive images */
const DEFAULT_SIZES =
  "(max-width: 640px) 480px, (max-width: 1280px) 960px, 1920px";

/**
 * Responsive image variant info for srcset rewriting
 */
export interface ImageVariants {
  /** Fallback src URL (960w WebP, or largest available) */
  src: string;
  /** Full srcset string, e.g. "/images/abc-480w.webp 480w, ..." */
  srcset: string;
  /** Recommended sizes attribute */
  sizes: string;
  /** Width of the fallback image */
  width: number;
  /** Height of the fallback image */
  height: number;
  /** The largest variant: the source's own width up to 1920w, for a renderer that takes one picture. */
  largest: string;
}

/**
 * Map of original image URL → responsive variant info
 * Key is the original URL (e.g. "/images/test-image.png")
 */
export type VariantsMap = Record<string, ImageVariants>;

/**
 * Optimizes images by converting to WebP and creating responsive size variants.
 *
 * Features:
 * - Converts PNG/JPEG to WebP at configurable quality
 * - Creates 480w, 960w, 1920w variants (skipping upscales)
 * - Filesystem cache: skips processing if output files already exist
 */
export class ImageOptimizer {
  private imagesDir: string;
  private logger: Logger;

  private readonly previousImagesDir: string | undefined;

  constructor(imagesDir: string, logger: Logger, previousImagesDir?: string) {
    this.imagesDir = imagesDir;
    this.previousImagesDir = previousImagesDir;
    this.logger = logger.child("ImageOptimizer");
  }

  /**
   * Optimize a single image buffer, producing WebP variants on disk.
   *
   * @param buffer The raw image data
   * @param originalUrl The original image URL (used as the key in VariantsMap)
   * @returns Variant info for srcset, or null if optimization failed
   */
  async optimize(
    buffer: Buffer,
    originalUrl: string,
  ): Promise<ImageVariants | null> {
    try {
      const hash = createHash("sha256")
        .update(buffer)
        .digest("hex")
        .slice(0, 16);

      const metadata = await new Bun.Image(buffer).metadata();
      if (!metadata.width || !metadata.height) {
        this.logger.warn("Could not determine image dimensions", {
          originalUrl,
        });
        return null;
      }
      const sourceWidth = metadata.width;
      const sourceHeight = metadata.height;

      const variants: { width: number; url: string }[] = [];

      // Never upscaled; a source narrower than the widest also keeps its own
      // width, so the largest variant loses nothing. A source at exactly a
      // target width is that one variant.
      const narrower = VARIANT_WIDTHS.filter((width) => width < sourceWidth);
      // An image narrower than every width is kept as it is.
      const widths =
        sourceWidth < MIN_WIDTH
          ? []
          : [...narrower, Math.min(sourceWidth, MAX_WIDTH)];
      for (const targetWidth of widths) {
        const fileName = `${hash}-${targetWidth}w.webp`;
        const filePath = join(this.imagesDir, fileName);
        const url = `/images/${fileName}`;

        if (await this.reuseVariant(fileName, filePath)) {
          this.logger.debug("Cache hit, skipping optimization", {
            fileName,
          });
          variants.push({ width: targetWidth, url });
          continue;
        }

        await new Bun.Image(buffer)
          .resize(targetWidth, undefined, { withoutEnlargement: true })
          .webp({ quality: WEBP_QUALITY })
          .write(filePath);

        variants.push({ width: targetWidth, url });

        this.logger.debug("Created WebP variant", {
          fileName,
          width: targetWidth,
        });
      }

      if (variants.length === 0) {
        return null;
      }

      // Pick 960w as fallback, or the largest available variant
      const lastVariant = variants[variants.length - 1];
      if (!lastVariant) {
        return null;
      }
      const fallback = variants.find((v) => v.width === 960) ?? lastVariant;

      const fallbackHeight = Math.round(
        sourceHeight * (fallback.width / sourceWidth),
      );

      return {
        src: fallback.url,
        srcset: variants.map((v) => `${v.url} ${v.width}w`).join(", "),
        largest: lastVariant.url,
        sizes: DEFAULT_SIZES,
        width: fallback.width,
        height: fallbackHeight,
      };
    } catch (error) {
      // Optimisation is best-effort. The original image still renders, so a
      // site build should not fail because one source could not be resized.
      this.logger.warn("Image optimization failed, using original", {
        originalUrl,
        error: getErrorMessage(error),
      });
      return null;
    }
  }

  /** Only reuse content-addressed variants requested by this build. */
  private async reuseVariant(
    fileName: string,
    filePath: string,
  ): Promise<boolean> {
    if (await Bun.file(filePath).exists()) return true;
    if (!this.previousImagesDir) return false;
    try {
      await fs.copyFile(join(this.previousImagesDir, fileName), filePath);
      return true;
    } catch {
      // A missing or retired generation is a cache miss.
      return false;
    }
  }

  /**
   * Optimize all image files in the images directory.
   *
   * Scans for PNG/JPEG files, creates WebP variants for each,
   * and returns a map of original URL → variant info.
   *
   * @returns Map of original image URLs to their responsive variants
   */
  async optimizeAll(): Promise<VariantsMap> {
    const variantsMap: VariantsMap = {};

    let entries: Dirent[];
    try {
      entries = await fs.readdir(this.imagesDir, { withFileTypes: true });
    } catch {
      this.logger.debug("Images directory does not exist, nothing to optimize");
      return variantsMap;
    }

    const imageFiles = entries.filter(
      (e) => e.isFile() && /\.(png|jpe?g)$/i.test(e.name),
    );

    if (imageFiles.length === 0) {
      this.logger.debug("No PNG/JPEG images found to optimize");
      return variantsMap;
    }

    this.logger.debug(`Optimizing ${imageFiles.length} images`);

    for (const file of imageFiles) {
      const filePath = join(this.imagesDir, file.name);
      const originalUrl = `/images/${file.name}`;

      try {
        const buffer = await fs.readFile(filePath);
        const variants = await this.optimize(buffer, originalUrl);

        if (variants) {
          variantsMap[originalUrl] = variants;
        }
      } catch (error) {
        this.logger.warn("Failed to optimize image", {
          file: file.name,
          error: getErrorMessage(error),
        });
      }
    }

    this.logger.debug(
      `Optimized ${Object.keys(variantsMap).length}/${imageFiles.length} images`,
    );

    return variantsMap;
  }
}
