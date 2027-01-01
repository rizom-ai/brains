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
import {
  getOrCreateImageEntity,
  type ImageFetcher,
} from "../lib/image-entity-helper";
import { coverImageConversionJobSchema } from "../types";
import type { CoverImageConversionJobData, IFileOperations } from "../types";

const frontmatterRecordSchema = z.record(z.string(), z.unknown());

export interface ImageConversionResult {
  success: boolean;
  imageId?: string;
  skipped?: boolean;
  error?: string;
}

/**
 * Job handler for converting coverImageUrl to coverImageId in markdown files
 *
 * This runs asynchronously so entity imports aren't blocked by image fetching.
 * The handler:
 * 1. Re-reads the file (may have changed since job was queued)
 * 2. Checks if already converted (skip if coverImageId exists)
 * 3. Reuses the image saved from this URL, or fetches it and creates one
 * 4. Re-reads the file again: it may have been saved while the image was fetched
 * 5. Updates that file's frontmatter (coverImageUrl → coverImageId)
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
    const { entityType, entityId } = data;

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
        message: `Getting the image from ${sourceUrl}`,
      });

      // Step 3: The image saved from this URL before, or a new one
      const imageTitle = `Cover image for ${postTitle}`;
      let imageId: string;
      try {
        imageId = await getOrCreateImageEntity(
          {
            entityType,
            entityId,
            id: `${postSlug}-cover`,
            title: imageTitle,
            alt: customAlt ?? imageTitle,
            sourceUrl,
          },
          this.context.entityService,
          this.fetcher,
          this.logger,
        );
      } catch (error) {
        this.logger.error("Failed to get the cover image", {
          sourceUrl,
          error: getErrorMessage(error),
        });
        return JobResult.failure(error);
      }

      // Step 4: Update frontmatter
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
