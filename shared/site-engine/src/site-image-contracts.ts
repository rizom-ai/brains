import type { ImageRenderer } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** Pre-resolved image ready for rendering in static site output. */
export const resolvedSiteImageSchema: z.ZodObject<{
  src: z.ZodString;
  srcset: z.ZodOptional<z.ZodString>;
  sizes: z.ZodOptional<z.ZodString>;
  original: z.ZodOptional<z.ZodString>;
  largest: z.ZodOptional<z.ZodString>;
  width: z.ZodNumber;
  height: z.ZodNumber;
  alt: z.ZodOptional<z.ZodString>;
}> = z.object({
  src: z.string(),
  srcset: z.string().optional(),
  sizes: z.string().optional(),
  /**
   * The file as stored, when `src` is an optimized variant: social previews
   * take it, since their crawlers read only JPEG, PNG or GIF reliably.
   */
  original: z.string().optional(),
  /**
   * The largest optimized variant, when `src` is one: for a renderer that
   * takes one picture at full display quality rather than a srcset.
   */
  largest: z.string().optional(),
  width: z.number(),
  height: z.number(),
  /** The image's own alt text, when it describes the image. */
  alt: z.string().optional(),
});

export type ResolvedSiteImage = z.output<typeof resolvedSiteImageSchema>;

export type SiteImageMap = Record<string, ResolvedSiteImage>;

/** Minimal image lookup contract used while enriching site content. */
export interface SiteImageLookup {
  get(imageId: string): ResolvedSiteImage | undefined;
  /**
   * Prepare an image a page names as the page is prepared, when the build did
   * not know it beforehand; the prepared image, or none when it cannot be.
   */
  resolve?(
    imageId: string,
    signal: AbortSignal,
  ): Promise<ResolvedSiteImage | undefined>;
}

/** Minimal renderer contract used by static renderers for markdown images. */
export interface SiteImageRendererService {
  createImageRenderer(): ImageRenderer;
}

/** Combined contract for build-time image services passed to renderers. */
export type SiteImageBuildService = SiteImageLookup & SiteImageRendererService;
