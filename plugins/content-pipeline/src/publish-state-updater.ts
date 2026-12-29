import { writeOnCurrent } from "@brains/utils/write-on-current";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { PublishResult } from "@brains/contracts";
import { updateFrontmatterField } from "@brains/utils/markdown";
import { FRONTMATTER_BLOCK } from "@brains/utils/markdown-frontmatter";
import type { PipelineContext } from "./lib/pipeline-context";
import { publicationMachine } from "./publication-machine";
import type { PublishAttempt } from "./publish-attempts";

export interface MarkPublishedOptions {
  publishedAt?: string;
  publishResultIdField?: string;
  publishTimestampField?: string;
}

/**
 * Centralizes durable publish state updates.
 *
 * Metadata is always updated. Only a document's existing header is edited;
 * a body can open with a block of fields that belongs to the author.
 */
export async function markEntityPublished(
  context: Pick<PipelineContext, "entityService">,
  entity: BaseEntity,
  result: PublishResult,
  options: MarkPublishedOptions = {},
): Promise<BaseEntity> {
  const publishTimestampField = options.publishTimestampField ?? "publishedAt";
  const existingPublishedAt = entity.metadata[publishTimestampField];
  const publishedAt =
    options.publishedAt ??
    (typeof existingPublishedAt === "string"
      ? existingPublishedAt
      : undefined) ??
    new Date().toISOString();
  const contentForm = context.entityService.getEntityReadForm(
    entity.entityType,
  );
  const asPublished = (current: BaseEntity): BaseEntity => ({
    ...current,
    content:
      contentForm === "body"
        ? current.content
        : updatePublishFrontmatter(
            current.content,
            publishedAt,
            result.id,
            options.publishResultIdField,
            publishTimestampField,
          ),
    metadata: {
      ...current.metadata,
      status: publicationMachine.steps.recordSent.to,
      [publishTimestampField]: publishedAt,
      platformId: result.id,
      ...getPublishResultMetadata(result.id, options.publishResultIdField),
    },
  });

  // The post is out already, so this result is never dropped: over a
  // version that changed while the provider published, the publish fields
  // are set on that version and its text stays.
  const written: { entity: BaseEntity } = {
    entity: asPublished(entity),
  };
  await writeOnCurrent({
    from: entity,
    read: () =>
      context.entityService.getEntity({
        entityType: entity.entityType,
        id: entity.id,
        visibilityScope: internalFullScope("record a completed publish"),
      }),
    change: (current) => {
      written.entity = asPublished(current);
      return written.entity;
    },
    // It records where the post went.
    write: (changed, expectedContentHash) =>
      context.entityService.updateEntity({
        entity: changed,
        options: {
          expectedContentHash,
          contentForm,
          carriesNoReadContent: true,
        },
      }),
  });
  return written.entity;
}

/**
 * Record a publish the provider answered on an attempt that was kept: the
 * entity is marked published with that answer, and nothing is sent.
 */
export async function recordSentPublish(
  context: Pick<PipelineContext, "entityService">,
  entity: BaseEntity,
  attempt: Pick<
    PublishAttempt,
    "publishResultIdField" | "publishTimestampField"
  >,
  result: PublishResult,
): Promise<BaseEntity> {
  return markEntityPublished(context, entity, result, {
    ...(attempt.publishResultIdField
      ? { publishResultIdField: attempt.publishResultIdField }
      : {}),
    ...(attempt.publishTimestampField
      ? { publishTimestampField: attempt.publishTimestampField }
      : {}),
  });
}

export function updatePublishFrontmatter(
  content: string,
  publishedAt: string,
  resultId?: string,
  publishResultIdField?: string,
  publishTimestampField = "publishedAt",
): string {
  if (!FRONTMATTER_BLOCK.test(content)) return content;
  const updated = updateFrontmatterField(
    updateFrontmatterField(
      content,
      "status",
      publicationMachine.steps.recordSent.to,
    ),
    publishTimestampField,
    publishedAt,
  );

  if (!resultId || !publishResultIdField) return updated;
  return updateFrontmatterField(updated, publishResultIdField, resultId);
}

function getPublishResultMetadata(
  resultId: string,
  publishResultIdField: string | undefined,
): Record<string, string> {
  if (!publishResultIdField || publishResultIdField === "platformId") {
    return {};
  }
  return { [publishResultIdField]: resultId };
}
