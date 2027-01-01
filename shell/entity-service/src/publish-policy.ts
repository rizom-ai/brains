import { getErrorMessage } from "@brains/utils/error";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { canWriteVisibility, type ContentVisibility } from "@brains/contracts";
import type { EntityTypeConfig } from "./types";

interface EntityTypeConfigProvider {
  getEntityTypeConfig(entityType: string): EntityTypeConfig;
}

/**
 * Who reads an entry of this type when nothing says so: who the type fixes,
 * who it starts at, and otherwise everyone.
 */
export function startingVisibility(
  entityType: string,
  entityRegistry: EntityTypeConfigProvider,
): ContentVisibility {
  const { fixedVisibility, defaultVisibility } =
    entityRegistry.getEntityTypeConfig(entityType);
  return fixedVisibility ?? defaultVisibility ?? "public";
}

/**
 * Who reads a new entry its writer named no visibility for. Only an Admin
 * writes what only Admins read, so from anyone else an entry that starts
 * there is shared: the narrowest they may give it.
 */
export function startingVisibilityFrom(
  level: Parameters<typeof canWriteVisibility>[0],
  entityType: string,
  entityRegistry: EntityTypeConfigProvider,
): ContentVisibility {
  const starts = startingVisibility(entityType, entityRegistry);
  return starts === "restricted" && !canWriteVisibility(level, starts)
    ? "shared"
    : starts;
}

/**
 * Whether a write makes an entity public that was not: one that is not there
 * yet, or is on a narrower level. That is publishing it, whatever its status.
 * A type that fixes its own visibility leaves its writer nothing to choose.
 */
export function makesPublic(
  entityType: string,
  before: { readonly visibility?: unknown } | undefined,
  after: { readonly visibility?: unknown },
  entityRegistry: EntityTypeConfigProvider,
): boolean {
  const isPublic = (state: { readonly visibility?: unknown }): boolean =>
    (state.visibility ?? startingVisibility(entityType, entityRegistry)) ===
    "public";
  return (
    isPublic(after) &&
    !(before && isPublic(before)) &&
    entityRegistry.getEntityTypeConfig(entityType).fixedVisibility === undefined
  );
}

/**
 * What someone is told whose write would make an entity public without the
 * right to publish it: what an Admin does instead. `refusal` is the action
 * policy's own, which stands where nobody may publish the type.
 */
export function makingPublicRefusal(
  entityType: string,
  refusal: unknown,
): string {
  return refusal instanceof Error &&
    refusal.name === "EntityActionPermissionError"
    ? `Making \`${entityType}\` entries public takes the right to publish them. Save it as shared, or ask an Admin to set its visibility to public.`
    : getErrorMessage(refusal, "Publishing is not allowed");
}

export type PublishBoundaryState =
  "boundary" | "within-publish-set" | "non-publish";

/**
 * Classify whether an entity update enters or remains in a configured publish
 * status. Callers use this shared boundary to choose update vs publish policy.
 */
export function getPublishBoundaryState(
  entityType: string,
  oldStatus: unknown,
  newStatus: unknown,
  entityRegistry: EntityTypeConfigProvider,
): PublishBoundaryState {
  const publishStatuses =
    entityRegistry.getEntityTypeConfig(entityType).publish?.publishStatuses;
  if (!publishStatuses?.length || typeof newStatus !== "string") {
    return "non-publish";
  }

  const oldIsPublish =
    typeof oldStatus === "string" && publishStatuses.includes(oldStatus);
  const newIsPublish = publishStatuses.includes(newStatus);
  if (!newIsPublish) return "non-publish";
  return oldIsPublish ? "within-publish-set" : "boundary";
}

/** An action a write to an existing entity may need permission for. */
export type EntityWriteAction = "update" | "publish";

/** What of an entity a write states: its document, its fields and who reads it. */
export interface WrittenEntityState {
  readonly content: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly visibility?: unknown;
}

const STATUS_FIELD = "status";

/** A record's fields other than its status, in an order that does not depend on the file's. */
function fieldsBesideStatus(fields: Readonly<Record<string, unknown>>): string {
  return JSON.stringify(
    Object.entries(fields)
      .filter(([key]) => key !== STATUS_FIELD)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

/** A document's header and body; one with a header that does not read is all body. */
function documentParts(content: string): {
  header: Readonly<Record<string, unknown>>;
  body: string;
} {
  try {
    const parsed = parseMarkdown(content);
    return { header: parsed.frontmatter, body: parsed.content.trim() };
  } catch {
    // Compared as it is written: a change to it is still a change.
    return { header: {}, body: content.trim() };
  }
}

/**
 * Whether a write changes anything of an entity besides its status: its
 * body, another field of its header or its metadata, or who may read it.
 */
export function changesBesideStatus(
  before: WrittenEntityState,
  after: WrittenEntityState,
): boolean {
  if (before.visibility !== after.visibility) return true;
  if (
    fieldsBesideStatus(before.metadata) !== fieldsBesideStatus(after.metadata)
  )
    return true;
  const was = documentParts(before.content);
  const is = documentParts(after.content);
  return (
    was.body !== is.body ||
    fieldsBesideStatus(was.header) !== fieldsBesideStatus(is.header)
  );
}

/**
 * What a write to an existing entity needs permission for. A write that
 * leaves the entity outside its publish statuses is an update. One that
 * publishes it, or writes it while published, is a publish, and an update as
 * well when it changes anything besides the status: permission to publish is
 * not permission to edit, so a type nobody may update is published as it
 * stands. One that makes it public is a publish as well as an update.
 */
export function requiredUpdateActions(
  entityType: string,
  before: WrittenEntityState,
  after: WrittenEntityState,
  entityRegistry: EntityTypeConfigProvider,
): EntityWriteAction[] {
  const boundary = getPublishBoundaryState(
    entityType,
    before.metadata[STATUS_FIELD],
    after.metadata[STATUS_FIELD],
    entityRegistry,
  );
  return updateActionsAt(
    boundary,
    () => changesBesideStatus(before, after),
    makesPublic(entityType, before, after, entityRegistry),
  );
}

/**
 * The actions a write needs at its publish boundary, for a caller that knows
 * the write only as an operation: whether it changes anything besides the
 * status is asked only where it matters, and whether it makes the entity
 * public is a publish at any status.
 */
export function updateActionsAt(
  boundary: PublishBoundaryState,
  changesBeside: () => boolean,
  toPublic: boolean,
): EntityWriteAction[] {
  if (toPublic) return ["update", "publish"];
  if (boundary === "non-publish") return ["update"];
  return changesBeside() ? ["publish", "update"] : ["publish"];
}
