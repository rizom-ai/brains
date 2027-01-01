import { JobResult, defineJobContract } from "@brains/contracts";
import { stageImageEntity, type imageMetadataSchema } from "@brains/image";
import type {
  EntityDefinition,
  EntityJobDeclaration,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import {
  getUploadImageIdentity,
  isSupportedImageMediaType,
} from "../lib/upload-promotion";

type ImageDefinition = EntityDefinition<"image", typeof imageMetadataSchema>;

export const uploadPromotionJobSchema: z.ZodObject<{
  uploadId: z.ZodString;
  imageId: z.ZodString;
  visibility: typeof contentVisibilitySchema;
  title: z.ZodOptional<z.ZodString>;
}> = z.object({
  uploadId: z.string().min(1),
  imageId: z.string().min(1),
  visibility: contentVisibilitySchema,
  title: z.string().optional(),
});

export type UploadPromotionJobData = z.output<typeof uploadPromotionJobSchema>;

/** Image's own job: an uploaded image promoted to an image entity. */
export const uploadPromotionJobContract: ReturnType<
  typeof defineJobContract<typeof uploadPromotionJobSchema>
> = defineJobContract({
  type: "image:upload-promote",
  input: uploadPromotionJobSchema,
});

export type UploadPromotionJobResult =
  | {
      entityId: string;
      status: "created";
    }
  | {
      success: false;
      error: string;
    };

/**
 * An uploaded image read from the shared upload store and saved over the
 * pending placeholder its create wrote.
 */
export function promoteUploadJob(
  image: () => ImageDefinition,
): EntityJobDeclaration<typeof uploadPromotionJobSchema> {
  return contractJob(uploadPromotionJobContract, {
    handle: async (context): Promise<UploadPromotionJobResult> => {
      const data: UploadPromotionJobData = context.input;
      const { entities, progress } = context;
      const runtime = entityRuntime(context);
      const { imageId } = data;
      const pending = await runtime.assets.getStored(image(), imageId);
      if (
        pending?.metadata.sourceUploadId !== data.uploadId ||
        pending.visibility !== data.visibility ||
        !["pending", "failed"].includes(pending.metadata.status ?? "")
      )
        return JobResult.failure(
          new Error("The image upload has changed or was removed."),
        );
      try {
        await progress.report({
          progress: 10,
          message: "Reading uploaded image",
        });

        const upload = await runtime.uploads.read(data.uploadId);

        if (!isSupportedImageMediaType(upload.record.mediaType)) {
          throw new Error(
            "Only image uploads can be promoted to image entities",
          );
        }
        const { sourceEntityType, sourceEntityId } = pending.metadata;

        const identity = getUploadImageIdentity({
          filename: upload.record.filename,
          ...(data.title !== undefined ? { title: data.title } : {}),
        });

        await progress.report({
          progress: 60,
          message: "Saving uploaded image",
        });

        const staged = await stageImageEntity(
          {
            stageAsset: (source, options) =>
              runtime.assets.stage(source, options),
          },
          { bytes: upload.content },
          {
            title: identity.title,
            status: "draft",
            sourceUploadId: data.uploadId,
            sourceFilename: upload.record.filename,
            sourceMediaType: upload.record.mediaType,
            ...(sourceEntityType && { sourceEntityType }),
            ...(sourceEntityId && { sourceEntityId }),
            attachmentType: "uploaded",
          },
        );
        await runtime.assets.save(
          image(),
          imageId,
          {
            metadata: staged.entity.metadata,
            replace: pending,
          },
          staged.stagedAsset,
        );

        await progress.report({
          progress: 100,
          message: "Uploaded image promoted",
        });

        return { entityId: imageId, status: "created" };
      } catch (error) {
        // Do not re-read and mark a replacement or a concurrent success as
        // failed. The writer checks the original pending revision atomically.
        if (pending.metadata.status === "pending") {
          try {
            await entities.update(image(), pending, {
              metadata: {
                ...pending.metadata,
                status: "failed",
                processingError: getErrorMessage(error),
              },
            });
          } catch (failure) {
            return JobResult.failure(failure);
          }
        }
        return JobResult.failure(error);
      }
    },
  });
}
