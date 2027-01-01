import { keptHereReason } from "@brains/contracts";
import { entityTypeLabel } from "@brains/utils/string-utils";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { compareIds } from "@brains/utils/sort";
import { z } from "@brains/utils/zod";
import type { ProviderRegistry } from "./provider-registry";
import type { QueueManager } from "./queue-manager";
import type { RetryTracker } from "./retry-tracker";
import type { PipelineContext } from "./lib/pipeline-context";
import { publicationMachine } from "./publication-machine";
import { attemptStateOf, PublishAttempts } from "./publish-attempts";
import {
  missingPublishFields,
  PUBLISH_UNCONFIRMED,
} from "./publish-requirements";
import { publishStatusSchema, type PublishStatus } from "./schemas/publishable";

type PublicationQueueItemSchema = z.ZodObject<{
  entityId: z.ZodString;
  entityType: z.ZodString;
  title: z.ZodString;
  position: z.ZodNumber;
  queuedAt: z.ZodString;
  destination: z.ZodString;
  scheduledFor: z.ZodOptional<z.ZodString>;
  blocked: z.ZodOptional<z.ZodString>;
}>;

export const publicationQueueItemSchema: PublicationQueueItemSchema = z.object({
  entityId: z.string(),
  entityType: z.string(),
  title: z.string(),
  position: z.number().int().positive(),
  queuedAt: z.string(),
  destination: z.string(),
  scheduledFor: z.string().optional(),
  blocked: z.string().optional(),
});

export type PublicationQueueItem = z.output<typeof publicationQueueItemSchema>;

type PublicationJobItemSchema = z.ZodObject<{
  id: z.ZodString;
  label: z.ZodString;
  target: z.ZodString;
  status: z.ZodEnum<{ pending: "pending"; processing: "processing" }>;
}>;

export const publicationJobItemSchema: PublicationJobItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  target: z.string(),
  status: z.enum(["pending", "processing"]),
});

export type PublicationJobItem = z.output<typeof publicationJobItemSchema>;

type PublicationFailureItemSchema = z.ZodObject<{
  entityId: z.ZodString;
  entityType: z.ZodString;
  title: z.ZodString;
  error: z.ZodString;
  retryCount: z.ZodNumber;
  blocked: z.ZodOptional<z.ZodString>;
}>;

export const publicationFailureItemSchema: PublicationFailureItemSchema =
  z.object({
    entityId: z.string(),
    entityType: z.string(),
    title: z.string(),
    error: z.string(),
    retryCount: z.number().int().nonnegative(),
    blocked: z.string().optional(),
  });

export type PublicationFailureItem = z.output<
  typeof publicationFailureItemSchema
>;

type PublicationUnconfirmedItemSchema = z.ZodObject<{
  entityId: z.ZodString;
  entityType: z.ZodString;
  title: z.ZodString;
  reason: z.ZodString;
  destination: z.ZodString;
  marked: z.ZodBoolean;
  blocked: z.ZodOptional<z.ZodString>;
}>;

/** What may already have gone out: a person checks before it is sent again. */
export const publicationUnconfirmedItemSchema: PublicationUnconfirmedItemSchema =
  z.object({
    entityId: z.string(),
    entityType: z.string(),
    title: z.string(),
    reason: z.string(),
    destination: z.string(),
    marked: z
      .boolean()
      .describe("Whether the entry's own status says unconfirmed"),
    blocked: z.string().optional(),
  });

type PublicationDraftItemSchema = z.ZodObject<{
  entityId: z.ZodString;
  entityType: z.ZodString;
  title: z.ZodString;
  updated: z.ZodString;
  missing: z.ZodArray<z.ZodString>;
  blocked: z.ZodOptional<z.ZodString>;
  destination: z.ZodString;
}>;

/** A draft as the board shows it: what it still needs before it can go out. */
export const publicationDraftItemSchema: PublicationDraftItemSchema = z.object({
  entityId: z.string(),
  entityType: z.string(),
  title: z.string(),
  updated: z.string(),
  missing: z.array(z.string()),
  blocked: z.string().optional(),
  destination: z.string(),
});

type PublishedItemSchema = z.ZodObject<{
  entityId: z.ZodString;
  entityType: z.ZodString;
  title: z.ZodString;
  publishedAt: z.ZodOptional<z.ZodString>;
  destination: z.ZodString;
}>;

/** What went out, and where. */
export const publishedItemSchema: PublishedItemSchema = z.object({
  entityId: z.string(),
  entityType: z.string(),
  title: z.string(),
  publishedAt: z.string().optional(),
  destination: z.string(),
});

/** How many drafts and published entries the board lists. */
const DRAFT_LIMIT = 20;
const PUBLISHED_LIMIT = 10;

type PublicationPipelineSnapshotSchema = z.ZodObject<{
  summary: z.ZodObject<{
    draft: z.ZodNumber;
    queued: z.ZodNumber;
    generating: z.ZodNumber;
    failed: z.ZodNumber;
    unconfirmed: z.ZodNumber;
    published: z.ZodNumber;
    needsOperator: z.ZodNumber;
  }>;
  drafts: z.ZodArray<PublicationDraftItemSchema>;
  queue: z.ZodArray<PublicationQueueItemSchema>;
  generating: z.ZodArray<PublicationJobItemSchema>;
  failures: z.ZodArray<PublicationFailureItemSchema>;
  unconfirmed: z.ZodArray<PublicationUnconfirmedItemSchema>;
  published: z.ZodArray<PublishedItemSchema>;
  publishableEntityTypes: z.ZodArray<z.ZodString>;
  typeLabels: z.ZodRecord<z.ZodString, z.ZodString>;
}>;

export const publicationPipelineSnapshotSchema: PublicationPipelineSnapshotSchema =
  z.object({
    summary: z.object({
      draft: z.number().int().nonnegative(),
      queued: z.number().int().nonnegative(),
      generating: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
      unconfirmed: z.number().int().nonnegative(),
      published: z.number().int().nonnegative(),
      needsOperator: z.number().int().nonnegative(),
    }),
    drafts: z.array(publicationDraftItemSchema),
    queue: z.array(publicationQueueItemSchema),
    generating: z.array(publicationJobItemSchema),
    failures: z.array(publicationFailureItemSchema),
    unconfirmed: z.array(publicationUnconfirmedItemSchema),
    published: z.array(publishedItemSchema),
    publishableEntityTypes: z.array(z.string()),
    /** What people call each publishable type, as Library names it. */
    typeLabels: z.record(z.string(), z.string()),
  });

export type PublicationPipelineSnapshot = z.output<
  typeof publicationPipelineSnapshotSchema
>;

interface PublicationEntityItem {
  entityId: string;
  entityType: string;
  title: string;
  status: PublishStatus;
  /** Whether its own status is the one above. */
  marked: boolean;
  updated: string;
  publishedAt?: string;
  missing: string[];
  blocked?: string;
  error?: string;
}

const generatingJobDataSchema = z.object({
  sourceEntityType: z.string(),
  sourceEntityId: z.string(),
  attachmentType: z.string().optional(),
});

interface PublicationPipelineSnapshotOptions {
  visibilityScope?: ContentVisibility;
  entityTypes?: string[];
}

function publicationAccessMessage(visibility: ContentVisibility): string {
  const audience = visibility === "restricted" ? "Restricted" : "Shared";
  return `${audience}. Only public entries can be published. Review visibility in Details.`;
}

/**
 * Why an entry may not go out to everyone, when it may not: it is not public,
 * or it was written from what another brain shared with this one alone.
 */
export function publicationRefusal(
  entity: Pick<BaseEntity, "visibility"> & {
    fromBrains?: readonly string[] | undefined;
  },
): string | undefined {
  if (entity.visibility !== "public")
    return publicationAccessMessage(entity.visibility);
  return entity.fromBrains?.length
    ? keptHereReason(entity.fromBrains)
    : undefined;
}

/** Build the content-pipeline-owned read model for operator surfaces. */
export async function getPublicationPipelineSnapshot(
  context: PipelineContext,
  providerRegistry: ProviderRegistry,
  queueManager: QueueManager,
  retryTracker: RetryTracker,
  options: PublicationPipelineSnapshotOptions = {},
): Promise<PublicationPipelineSnapshot> {
  const publishableEntityTypes = (
    options.entityTypes ?? providerRegistry.getRegisteredTypes()
  ).sort();
  const entitiesByKey = new Map<string, PublicationEntityItem>();
  const summary = {
    draft: 0,
    queued: 0,
    generating: 0,
    failed: 0,
    unconfirmed: 0,
    published: 0,
    needsOperator: 0,
  };

  // What may have gone out is in doubt whatever its entry says: a type may
  // have no status for it, and an edit may have set another.
  const inDoubt = new Set(
    (await new PublishAttempts(context).list())
      .filter((attempt) => attemptStateOf(attempt) === "unconfirmed")
      .map(({ entityType, entityId }) => entityKey(entityType, entityId)),
  );

  for (const entityType of publishableEntityTypes) {
    const requiredFields =
      context.entityService.getEntityTypeConfig(entityType).publish
        ?.requiredFields;
    const entities = await context.entityService.listEntities({
      entityType,
      ...(options.visibilityScope
        ? { options: { filter: { visibilityScope: options.visibilityScope } } }
        : {}),
    });
    for (const entity of entities) {
      const parsedStatus = publishStatusSchema.safeParse(
        entity.metadata["status"],
      );
      if (!parsedStatus.success) continue;

      const key = entityKey(entityType, entity.id);
      const status =
        inDoubt.has(key) && publicationMachine.can(parsedStatus.data, "doubt")
          ? "unconfirmed"
          : parsedStatus.data;
      summary[status] += 1;
      const error = entity.metadata["error"];
      const publishedAt = entity.metadata["publishedAt"];
      const blocked = publicationRefusal(entity);
      entitiesByKey.set(key, {
        entityId: entity.id,
        entityType,
        title: getEntityTitle(entity.id, entity.metadata),
        status,
        marked: status === parsedStatus.data,
        updated: entity.updated,
        missing: missingPublishFields(requiredFields, entity),
        ...(blocked && { blocked }),
        ...(typeof publishedAt === "string" ? { publishedAt } : {}),
        ...(typeof error === "string" ? { error } : {}),
      });
    }
  }

  const queue: PublicationPipelineSnapshot["queue"] = [];
  for (const entityType of publishableEntityTypes) {
    const destination = providerRegistry.get(entityType).name;
    let viewPosition = 0;
    for (const entry of await queueManager.list(entityType)) {
      const entity = entitiesByKey.get(entityKey(entityType, entry.entityId));
      if (!entity) continue;
      // Positions are renumbered to the caller's view: a gap left by a
      // filtered-out entry would reveal that something hidden is queued.
      // Reorder actions translate view slots back to absolute positions.
      viewPosition += 1;
      queue.push({
        entityId: entry.entityId,
        entityType,
        title: entity.title,
        position: viewPosition,
        queuedAt: entry.queuedAt,
        destination,
        ...(entity.blocked && { blocked: entity.blocked }),
        // The time a person chose, kept with its place in the queue.
        ...(entry.publishAt ? { scheduledFor: entry.publishAt } : {}),
      });
    }
  }
  // QueueManager ordering is per publishable type because schedulers consume
  // one destination at a time. Keep each destination contiguous so operator
  // move controls match the executable order they mutate.
  const generating = await getGeneratingItems(
    context,
    // "restricted" scope reads everything — leave those job views unfiltered
    // so still-running work survives its source entity being deleted.
    options.visibilityScope && options.visibilityScope !== "restricted"
      ? entitiesByKey
      : undefined,
  );
  summary.generating = generating.length;

  const failures = Array.from(entitiesByKey.values())
    .filter((entity) => entity.status === "failed")
    .map((entity) => {
      const retry = retryTracker.getRetryInfo(entity.entityId);
      return {
        entityId: entity.entityId,
        entityType: entity.entityType,
        title: entity.title,
        error: entity.error ?? retry?.lastError ?? "Publication failed",
        retryCount: retry?.retryCount ?? 0,
        ...(entity.blocked && { blocked: entity.blocked }),
      };
    })
    .sort(byTitle);
  const unconfirmed = Array.from(entitiesByKey.values())
    .filter((entity) => entity.status === "unconfirmed")
    .map(({ entityId, entityType, title, error, marked, blocked }) => ({
      entityId,
      entityType,
      title,
      reason: error ?? PUBLISH_UNCONFIRMED,
      destination: providerRegistry.get(entityType).name,
      marked,
      ...(blocked && { blocked }),
    }))
    .sort(byTitle);

  summary.needsOperator = summary.draft + summary.failed + summary.unconfirmed;

  const entries = Array.from(entitiesByKey.values());
  const drafts = entries
    .filter((entity) => entity.status === "draft")
    .sort((left, right) => right.updated.localeCompare(left.updated))
    .slice(0, DRAFT_LIMIT)
    .map(({ entityId, entityType, title, updated, missing, blocked }) => ({
      entityId,
      entityType,
      title,
      updated,
      missing,
      destination: providerRegistry.get(entityType).name,
      ...(blocked && { blocked }),
    }));
  const published = entries
    .filter((entity) => entity.status === "published")
    .sort((left, right) =>
      (right.publishedAt ?? right.updated).localeCompare(
        left.publishedAt ?? left.updated,
      ),
    )
    .slice(0, PUBLISHED_LIMIT)
    .map(({ entityId, entityType, title, publishedAt }) => ({
      entityId,
      entityType,
      title,
      ...(publishedAt ? { publishedAt } : {}),
      destination: providerRegistry.get(entityType).name,
    }));

  return publicationPipelineSnapshotSchema.parse({
    summary,
    drafts,
    queue,
    generating,
    failures,
    unconfirmed,
    published,
    publishableEntityTypes,
    typeLabels: Object.fromEntries(
      publishableEntityTypes.map((entityType) => [
        entityType,
        entityTypeLabel(entityType, context.entityDisplay?.[entityType]),
      ]),
    ),
  });
}

async function getGeneratingItems(
  context: PipelineContext,
  visibleEntities: ReadonlyMap<string, PublicationEntityItem> | undefined,
): Promise<PublicationJobItem[]> {
  const generating: PublicationJobItem[] = [];

  for (const job of await context.jobs.getActiveJobs()) {
    if (job.source !== "content-pipeline") continue;
    if (job.status !== "pending" && job.status !== "processing") continue;

    let payload: unknown;
    try {
      payload = JSON.parse(job.data);
    } catch {
      continue;
    }
    const parsed = generatingJobDataSchema.safeParse(payload);
    if (!parsed.success) continue;
    if (
      visibleEntities &&
      !visibleEntities.has(
        entityKey(parsed.data.sourceEntityType, parsed.data.sourceEntityId),
      )
    ) {
      continue;
    }

    generating.push({
      id: job.id,
      label: parsed.data.attachmentType ?? job.type,
      target: `${parsed.data.sourceEntityType}/${parsed.data.sourceEntityId}`,
      status: job.status,
    });
  }

  return generating;
}

function byTitle(
  left: Pick<PublicationEntityItem, "title" | "entityId" | "entityType">,
  right: Pick<PublicationEntityItem, "title" | "entityId" | "entityType">,
): number {
  return (
    left.title.localeCompare(right.title) ||
    compareIds(left.entityId, right.entityId) ||
    compareIds(left.entityType, right.entityType)
  );
}

function entityKey(entityType: string, entityId: string): string {
  return `${entityType}\0${entityId}`;
}

/**
 * Whether a metadata status is one of the pipeline's publication statuses —
 * the same predicate the snapshot uses to admit queue rows, shared so view
 * consumers (e.g. reorder translation) filter identically.
 */
export function hasPublicationStatus(status: unknown): boolean {
  return publishStatusSchema.safeParse(status).success;
}

function getEntityTitle(
  entityId: string,
  metadata: Record<string, unknown>,
): string {
  for (const key of ["title", "subject", "slug"]) {
    const value = metadata[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return entityId;
}
