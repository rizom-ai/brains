import type { DirectorySyncCore } from "../lib/sync-context";
import { readFile } from "fs/promises";
import { writeFileAtomic } from "../lib/atomic-write";
import type { Logger } from "@brains/utils/logger";
import { reportProgress } from "../lib/report-progress";
import type { ProgressReporter } from "@brains/utils/progress";
import { fetchImageAsBase64 } from "@brains/image";
import { getErrorMessage } from "@brains/utils/error";
import { parseMarkdown, generateMarkdown } from "@brains/utils/markdown";
import { PROGRESS_STEPS, JobResult } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { stageImageEntity } from "@brains/image";
import { coverImageConversionJobSchema } from "../types";
import type { CoverImageConversionJobData, IFileOperations } from "../types";

const frontmatterRecordSchema = z.record(z.string(), z.unknown());

export interface ImageConversionResult {
  success: boolean;
  imageId?: string;
  skipped?: boolean;
  error?: string;
}

/** Function to fetch an image URL and return base64 data URL */
export type ImageFetcher = (url: string) => Promise<string>;

/**
 * Job handler for converting coverImageUrl to coverImageId in markdown files
 *
 * This runs asynchronously so entity imports aren't blocked by image fetching.
 * The handler:
 * 1. Re-reads the file (may have changed since job was queued)
 * 2. Checks if already converted (skip if coverImageId exists)
 * 3. Checks for existing image by sourceUrl (deduplication)
 * 4. Fetches image from URL
 * 5. Creates image entity
 * 6. Re-reads the file again: it may have been saved while the image was fetched
 * 7. Updates that file's frontmatter (coverImageUrl → coverImageId)
 */
export class CoverImageConversionJobHandler {
  /** The data the queue hands this job, as its schema parses it. */
  readonly schema: typeof coverImageConversionJobSchema =
    coverImageConversionJobSchema;
  private readonly logger: Logger;
  private readonly context: DirectorySyncCore;
  private readonly files: Pick<IFileOperations, "refuseLinks">;
  private readonly fetcher: ImageFetcher;

  constructor(
    context: DirectorySyncCore,
    logger: Logger,
    files: Pick<IFileOperations, "refuseLinks">,
    fetcher: ImageFetcher = fetchImageAsBase64,
  ) {
    this.logger = logger;
    this.context = context;
    this.files = files;
    this.fetcher = fetcher;
  }

  async process(
    data: CoverImageConversionJobData,
    jobId: string,
    progressReporter: ProgressReporter,
  ): Promise<ImageConversionResult> {
    const { filePath, sourceUrl, postTitle, postSlug, customAlt } = data;

    this.logger.debug("Starting image conversion job", {
      jobId,
      filePath,
      sourceUrl,
      postSlug,
    });

    try {
      await reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.INIT,
        message: `Reading file: ${filePath}`,
      });

      // Step 1: Re-read the file (may have changed since job was queued)
      let fileContent: string;
      try {
        await this.files.refuseLinks(filePath);
        fileContent = await readFile(filePath, "utf-8");
      } catch (error) {
        this.logger.error("Failed to read file", {
          filePath,
          error: getErrorMessage(error),
        });
        return JobResult.failure(error);
      }

      // Step 2: Parse and check if already converted
      let parsed;
      try {
        parsed = parseMarkdown(fileContent);
      } catch (error) {
        this.logger.warn("Failed to parse markdown", {
          filePath,
          error: getErrorMessage(error),
        });
        return JobResult.failure(error);
      }

      const frontmatterParsed = frontmatterRecordSchema.safeParse(
        parsed.frontmatter,
      );
      const frontmatter = frontmatterParsed.success
        ? frontmatterParsed.data
        : {};

      // Skip if already has coverImageId
      if (frontmatter["coverImageId"]) {
        this.logger.debug("File already has coverImageId, skipping", {
          filePath,
        });
        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.COMPLETE,
          message: "Already converted",
        });
        return { success: true, skipped: true };
      }

      await reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.FETCH,
        message: "Checking for existing image",
      });

      // Step 3: Check for existing image with this sourceUrl (deduplication)
      const existing = await this.context.entityService.listEntities({
        entityType: "image",
        options: {
          filter: { metadata: { sourceUrl } },
          limit: 1,
        },
      });

      let imageId: string;

      if (existing[0]) {
        // Reuse existing image
        imageId = existing[0].id;
        this.logger.debug("Reusing existing image entity", {
          sourceUrl,
          imageId,
        });
        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.EXTRACT,
          message: `Reusing existing image: ${imageId}`,
        });
      } else {
        // Step 4: Fetch image from URL
        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.PROCESS,
          message: `Fetching image from ${sourceUrl}`,
        });

        let dataUrl: string;
        try {
          dataUrl = await this.fetcher(sourceUrl);
        } catch (error) {
          this.logger.error("Failed to fetch image", {
            sourceUrl,
            error: getErrorMessage(error),
          });
          return JobResult.failure(error);
        }

        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.GENERATE,
          message: "Creating image entity",
        });

        // Step 5: Stage the fetched bytes and create the image entity
        const coverId = `${postSlug}-cover`;
        const imageTitle = `Cover image for ${postTitle}`;
        let staged: Awaited<ReturnType<typeof stageImageEntity>>;
        try {
          staged = await stageImageEntity(
            this.context.entityService,
            { dataUrl },
            { title: imageTitle, alt: customAlt ?? imageTitle, sourceUrl },
          );
        } catch (error) {
          this.logger.error("Fetched image cannot be stored", {
            sourceUrl,
            error: getErrorMessage(error),
          });
          return JobResult.failure(error);
        }

        // An earlier cover of this post may hold the ID, when the cover's
        // URL changed: that image keeps it, this one takes the next suffix.
        const created = await this.context.entityService.createEntity({
          entity: { id: coverId, ...staged.entity },
          stagedAsset: staged.stagedAsset,
          options: { deduplicateId: true },
        });
        imageId = created.entityId;

        this.logger.debug("Created image entity", { imageId, sourceUrl });

        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.EXTRACT,
          message: `Created image: ${imageId}`,
        });
      }

      // Step 6: Update frontmatter
      await reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.SAVE,
        message: "Updating file",
      });

      // The fetch took time, and the file may have been saved since. The
      // image goes into the file as it is now, never the text read before
      // the fetch; a file that no longer names this URL as its cover is
      // left as it is. What remains is the time the write itself takes,
      // from this read to the rename that puts the new file in place.
      let converted: boolean;
      try {
        await this.files.refuseLinks(filePath);
        const current = parseMarkdown(await readFile(filePath, "utf-8"));
        const currentParsed = frontmatterRecordSchema.safeParse(
          current.frontmatter,
        );
        const currentFrontmatter = currentParsed.success
          ? currentParsed.data
          : {};
        converted =
          currentFrontmatter["coverImageUrl"] === sourceUrl &&
          !currentFrontmatter["coverImageId"];
        if (converted) {
          const newFrontmatter = { ...currentFrontmatter };
          delete newFrontmatter["coverImageUrl"];
          delete newFrontmatter["coverImageAlt"];
          newFrontmatter["coverImageId"] = imageId;
          await writeFileAtomic(
            filePath,
            generateMarkdown(newFrontmatter, current.content),
          );
        }
      } catch (error) {
        this.logger.error("Failed to write file", {
          filePath,
          error: getErrorMessage(error),
        });
        return JobResult.failure(error);
      }

      if (!converted) {
        this.logger.debug("File no longer names this cover URL, skipping", {
          filePath,
          sourceUrl,
        });
        await reportProgress(progressReporter, {
          progress: PROGRESS_STEPS.COMPLETE,
          message: "Cover image changed while converting",
        });
        return { success: true, skipped: true };
      }

      await reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.COMPLETE,
        message: "Conversion complete",
      });

      this.logger.info("Image conversion complete", {
        filePath,
        imageId,
        sourceUrl,
      });

      return { success: true, imageId };
    } catch (error) {
      this.logger.error("Image conversion job failed", {
        jobId,
        filePath,
        error: getErrorMessage(error),
      });
      return JobResult.failure(error);
    }
  }

  public summarizeDataForLog(
    data: CoverImageConversionJobData,
  ): Record<string, unknown> {
    return {
      filePath: data.filePath,
      sourceUrl: data.sourceUrl,
      postSlug: data.postSlug,
    };
  }
}
