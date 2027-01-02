import {
  JobResult,
  PROGRESS_STEPS,
  imageRenderSourceJobContract,
  type ImageRenderSourceJobInput,
} from "@brains/contracts";
import { stageImageEntity, imageMetadataSchema } from "@brains/image";
import type {
  EntityDefinition,
  EntityJobDeclaration,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
  type EntityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { failPendingImage, saveStagedImage } from "../lib/processed-image";

type ImageDefinition = EntityDefinition<"image", typeof imageMetadataSchema>;

interface SourceImageRenderResult {
  success: boolean;
  imageId?: string;
  reused?: boolean;
  error?: string;
}

/**
 * An image already rendered from the same source attachment, read public as
 * the entity plugin class read it: a pending or failed one is not reused.
 */
async function findImageByDedupKey(
  runtime: EntityRuntime,
  dedupKey: string,
): Promise<{ readonly id: string } | undefined> {
  const images = await runtime.anyEntities.listEntities({
    entityType: "image",
    // Only identity and status are read: stored references, no bytes.
    options: { filter: { metadata: { dedupKey } } },
  });
  return images.find((image) => {
    const { status } = imageMetadataSchema.parse(image.metadata);
    return status !== "pending" && status !== "failed";
  });
}

/** Point the target's cover or OG image at the rendered image. */
async function updateTarget(
  runtime: EntityRuntime,
  data: ImageRenderSourceJobInput,
  imageId: string,
): Promise<void> {
  if (!data.targetEntityType || !data.targetEntityId) return;
  const targetEntity = await runtime.anyEntities.find(
    data.targetEntityType,
    data.targetEntityId,
  );
  if (!targetEntity) {
    throw new Error(
      `Target entity not found: ${data.targetEntityType}/${data.targetEntityId}`,
    );
  }
  await runtime.linkInto(imageId, {
    entityType: data.targetEntityType,
    entityId: targetEntity.id,
    field: data.targetImageField ?? "coverImageId",
  });
}

/**
 * An image rendered from another entity's attachment, such as its OG
 * preview, queued by image's own routes and by content-pipeline through
 * `image:image-render-source`. A render already made from the same source
 * is reused unless the job asks to replace it.
 */
export function renderSourceImageJob(
  image: () => ImageDefinition,
): EntityJobDeclaration<typeof imageRenderSourceJobContract.input> {
  return contractJob(imageRenderSourceJobContract, {
    handle: async (context): Promise<SourceImageRenderResult> => {
      const data: ImageRenderSourceJobInput = context.input;
      const { entities, progress } = context;
      const runtime = entityRuntime(context);
      runtime.logger.debug("Starting source image render job", {
        sourceEntityType: data.sourceEntityType,
        sourceEntityId: data.sourceEntityId,
        attachmentType: data.attachmentType,
        imageId: data.imageId,
      });

      try {
        if (data.replace !== true && data.dedupKey) {
          const existing = await findImageByDedupKey(runtime, data.dedupKey);
          if (existing) {
            await updateTarget(runtime, data, existing.id);
            await progress.report({
              progress: PROGRESS_STEPS.COMPLETE,
              message: "Reusing existing generated image",
            });
            return { success: true, imageId: existing.id, reused: true };
          }
        }

        await progress.report({
          progress: PROGRESS_STEPS.PROCESS,
          message: "Rendering source image",
        });

        const attachment = await runtime.attachments.resolve({
          sourceEntityType: data.sourceEntityType,
          sourceEntityId: data.sourceEntityId,
          attachmentType: data.attachmentType,
        });
        if (!attachment) {
          throw new Error(
            `No attachment provider found for ${data.sourceEntityType}/${data.attachmentType}`,
          );
        }
        if (attachment.type !== "image") {
          throw new Error(
            `Attachment provider returned ${attachment.type}; expected image`,
          );
        }

        await progress.report({
          progress: PROGRESS_STEPS.GENERATE,
          message: "Creating image entity",
        });

        // The format comes from the rendered bytes themselves.
        const staged = await stageImageEntity(
          {
            stageAsset: (source, options) =>
              runtime.assets.stage(source, options),
          },
          { bytes: attachment.data },
          {
            title: data.imageId,
            status: "draft",
            sourceEntityType: data.sourceEntityType,
            sourceEntityId: data.sourceEntityId,
            attachmentType: data.attachmentType,
            ...(data.dedupKey && { dedupKey: data.dedupKey }),
          },
        );
        const imageId = await saveStagedImage(
          runtime.assets,
          image(),
          data.imageId,
          staged,
          true,
        );

        await updateTarget(runtime, data, imageId);

        await progress.report({
          progress: PROGRESS_STEPS.COMPLETE,
          message: "Image render complete",
        });

        return { success: true, imageId, reused: false };
      } catch (error) {
        runtime.logger.error("Source image render job failed", {
          error: getErrorMessage(error),
        });
        // Once saved, the image is good whatever a later step ran into.
        await failPendingImage(
          entities,
          runtime.assets,
          image(),
          data.imageId,
          getErrorMessage(error),
        );
        return JobResult.failure(error);
      }
    },
  });
}
