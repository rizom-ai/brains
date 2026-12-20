import { ImageBuildService } from "@brains/site-engine";
import {
  collectAllImageIds,
  collectFallbackImageIds,
} from "./content-enrichment";
import type { BuildPipelineContext } from "./build-pipeline-context";

export interface PrepareSiteImagesOptions {
  pipelineContext: BuildPipelineContext;
  /** The routes being built, whose fallback copy may name images too. */
  routes: Parameters<typeof collectFallbackImageIds>[0];
  imagesDir: string;
  publishedOnly: boolean;
  previousImagesDir?: string;
  signal: AbortSignal;
}

export async function prepareSiteImages(
  options: PrepareSiteImagesOptions,
): Promise<ImageBuildService> {
  options.signal.throwIfAborted();
  const imageBuildService = new ImageBuildService(
    options.pipelineContext.services.entityService,
    options.pipelineContext.logger,
    options.imagesDir,
    options.previousImagesDir,
  );

  const imageIds = [
    ...new Set([
      ...(await collectAllImageIds(
        options.pipelineContext.services.entityService,
        options.pipelineContext.logger,
        options.publishedOnly,
      )),
      ...collectFallbackImageIds(options.routes),
    ]),
  ];
  options.signal.throwIfAborted();

  if (imageIds.length > 0) {
    await imageBuildService.resolveAll(imageIds, options.signal);
  }
  options.signal.throwIfAborted();

  return imageBuildService;
}
