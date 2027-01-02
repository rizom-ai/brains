import {
  writeOnCurrent,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { PublishResult } from "@brains/contracts";
import { updateFrontmatterField } from "@brains/utils/markdown";
import { FRONTMATTER_BLOCK } from "@brains/utils/markdown-frontmatter";
import type { PipelineContext } from "./lib/pipeline-context";
import {
  nextPublicationStatus,
  publicationMachine,
  type PublicationStep,
} from "./publication-machine";
import type { PublishAttempt } from "./publish-attempts";

export interface MarkPublishedOptions {
  publishedAt?: string;
  publishResultIdField?: string;
  publishTimestampField?: string;
}

export interface StepPublicationOptions {
  /** Why it stands where the step leaves it; without one, none is kept. */
  error?: string | undefined;
  /** Whether the step is still wanted on the version it would be made on. */
  wanted?: ((current: BaseEntity) => boolean) | undefined;
}

/**
 * Take a publication step on an entity's current version: an edit made since
 * it was read keeps its text. One whose status no longer allows the step is
 * left as it is, and the outcome says so.
 */
export async function stepPublication(
  context: Pick<PipelineContext, "entityService">,
  entity: BaseEntity,
  step: PublicationStep,
  { error, wanted }: StepPublicationOptions = {},
): Promise<WriteOnCurrentOutcome> {
  const contentForm = context.entityService.getEntityReadForm(
    entity.entityType,
  );
  return writeOnCurrent({
    from: entity,
    read: () =>
      context.entityService.getEntityRaw({
        entityType: entity.entityType,
        id: entity.id,
        visibilityScope: internalFullScope("publication status bookkeeping"),
      }),
    change: (current) => {
      const status = nextPublicationStatus(current.metadata, step);
      if (!status || wanted?.(current) === false) return undefined;
      const metadata: Record<string, unknown> = {
        ...current.metadata,
        status,
      };
      if (error) metadata["error"] = error;
      else delete metadata["error"];
      const content =
        contentForm === "document" && FRONTMATTER_BLOCK.test(current.content)
          ? updateFrontmatterField(current.content, "status", status)
          : current.content;
      return { ...current, metadata, content };
    },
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
}

/**
 * Say of an entry that it may already have gone out, and how so. A type may
 * have no such status: its entry then stands as failed, for the same reason.
 * Whether the entry now says unconfirmed.
 */
export async function markEntityUnconfirmed(
  context: Pick<PipelineContext, "entityService">,
  entity: BaseEntity,
  error: string,
): Promise<boolean> {
  const { status, error: told } = entity.metadata;
  if (status === publicationMachine.steps.doubt.to) return true;
  try {
    const outcome = await stepPublication(context, entity, "doubt", { error });
    return outcome === "written";
  } catch (refusal) {
    if (status === publicationMachine.steps.fail.to && told === error)
      return false;
    const outcome = await stepPublication(context, entity, "fail", { error });
    if (outcome !== "written") throw refusal;
    return false;
  }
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
  const asPublished = ({
    metadata: { error: _error, ...metadata },
    ...current
  }: BaseEntity): BaseEntity => ({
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
      ...metadata,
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
      context.entityService.getEntityRaw({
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
