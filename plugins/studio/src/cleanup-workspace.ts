import { documentMetadataSchema, retirableRender } from "@brains/document";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  assetRefSchema,
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  hasPermission,
  type StudioWorkspaceRegistration,
} from "@brains/sdk/internal/service-runtime";
import {
  STUDIO_CLEANUP_WORKSPACE_ID,
  CLEANUP_PAGE_SIZE,
  type CleanupCopy,
  type CleanupPage,
  type CleanupUses,
} from "./cleanup-contract";
import { originalRefinement, canRetryRefine } from "./cleanup-retry";
import { updatedDraft, type DraftVersion } from "./cleanup-draft";
import { entityTypeLabels } from "./config";
import { storedFormat } from "./document-file";
import { canPerformEntityAction } from "./editor-access";
import type { StudioRequestAccess } from "./editor-contracts";
import { entityDisplayTitle } from "./entity-display-title";
import type { ArtifactReview, StudioContext } from "./studio-context";

export { STUDIO_CLEANUP_WORKSPACE_ID };

/** Like Home, Studio draws this built-in workspace from its scoped route. */
export function createStudioCleanupWorkspace(): StudioWorkspaceRegistration {
  return {
    id: STUDIO_CLEANUP_WORKSPACE_ID,
    pluginId: "studio",
    label: "Cleanup",
    description: "What can go, and what stays.",
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: 950,
    permission: "admin",
    section: "library",
    entityTypes: [],
    accessHandler: (actor) => hasPermission(actor.userPermissionLevel, "admin"),
    dataProvider: async () => ({ view: { title: "Cleanup", blocks: [] } }),
  };
}

export interface Candidate {
  entityType: string;
  id: string;
  replacementId?: string;
}

/** Group only completed versions. A fixed file or an upload cannot stand in
 * for the file we're promising to keep. */
function renderKey(entity: BaseEntity, newer: boolean): string | undefined {
  const parsed = documentMetadataSchema.safeParse(entity.metadata);
  if (
    !parsed.success ||
    entity.entityType !== "document" ||
    entity.frozen ||
    !storedFormat(entity)
  )
    return undefined;
  const m = parsed.data;
  if (
    !m.sourceEntityId ||
    !m.sourceEntityType ||
    !m.attachmentType ||
    m.attachmentType === "uploaded" ||
    m.origin !== "rendered" ||
    !m.dedupKey ||
    m.status !== "draft" ||
    m.superseded ||
    m.sourceUploadId ||
    (newer ? !m.versionedRender : !retirableRender(entity.id, m))
  )
    return undefined;
  return JSON.stringify([
    entity.visibility,
    m.sourceEntityType,
    m.sourceEntityId,
    m.attachmentType,
    m.mimeType,
  ]);
}

function file(entity: BaseEntity): CleanupCopy["older"] {
  const m = documentMetadataSchema.parse(entity.metadata);
  return {
    id: entity.id,
    title: m.title?.trim() ? m.title.trim() : m.filename,
    created: entity.created,
    format: storedFormat(entity)?.toUpperCase() ?? "File",
    ...(m.pageCount && { pages: m.pageCount }),
  };
}

/** Collect candidates at the reader's visibility only. The store, not this
 * list or a failed status, decides whether a candidate can be offered. */
async function* candidates(
  context: StudioContext,
  access: StudioRequestAccess,
  signal: AbortSignal,
): AsyncGenerator<Candidate> {
  for (const entityType of context.entityService.getEntityTypes()) {
    if (!(await canPerformEntityAction(context, entityType, "delete", access)))
      continue;
    signal.throwIfAborted();
    const filter = {
      visibilityScope: access.visibilityScope,
      ...(entityType !== "document" && { metadata: { status: "failed" } }),
    };
    const total = await context.entityService.countEntities({
      entityType,
      options: { filter },
    });
    const latest = new Map<string, string>();
    // Bound memory use when many PDFs are stored inline.
    const seen = new Set<string>();
    for (let offset = 0; offset < total; offset += CLEANUP_PAGE_SIZE) {
      const entries = await context.entityService.listEntities({
        entityType,
        options: {
          limit: CLEANUP_PAGE_SIZE,
          offset,
          source: true,
          signal,
          sortFields: [{ field: "created", direction: "desc" }],
          filter,
        },
      });
      // A normal list can silently omit unreadable rows. Never call that a clean page.
      if (entries.length !== Math.min(CLEANUP_PAGE_SIZE, total - offset))
        throw new Error("Incomplete cleanup scan");
      for (const entity of entries) {
        const id = entity.id;
        if (seen.has(id))
          throw new Error("Library changed during cleanup scan");
        seen.add(id);
        if (entity.frozen || entity.metadata["superseded"]) continue;
        if (entity.metadata["status"] === "failed") {
          yield { entityType, id };
          continue;
        }
        if (entityType !== "document") continue;
        const key = renderKey(entity, false);
        const replacementId = key && latest.get(key);
        if (replacementId) yield { entityType, id, replacementId };
        const current = renderKey(entity, true);
        if (current && !latest.has(current)) latest.set(current, id);
      }
    }
  }
}

type UsedCopy = Extract<ArtifactReview, { kind: "used" }>;
export type ReviewTarget =
  | { kind: "replace"; draft: DraftVersion }
  | { kind: "uses"; after: UsedCopy["uses"][number] };
export type IssueTicket = (
  candidate: Candidate,
  review: ArtifactReview,
  target?: ReviewTarget,
) => string;

export async function inspectCandidate(
  context: StudioContext,
  access: StudioRequestAccess,
  candidate: Candidate,
  usesAfter?: UsedCopy["uses"][number],
): Promise<ArtifactReview | null> {
  const review = await context.reviewArtifact({
    ...candidate,
    ...(usesAfter && { usesAfter }),
    visibilityScope: access.visibilityScope,
  });
  if (!review || review.kind === "failed") return review;
  const { entity, replacement } = review;
  const key = renderKey(entity, false);
  if (
    !key ||
    key !== renderKey(replacement.entity, true) ||
    !(Date.parse(entity.created) < Date.parse(replacement.entity.created))
  )
    return null;
  const ref = assetRefSchema.safeParse(replacement.entity.content);
  if (
    ref.success &&
    !(await context.entityService.statAsset(ref.data))?.sizeBytes
  )
    throw new Error("Replacement file unavailable");
  return review;
}

export async function cleanupUses(
  context: StudioContext,
  access: StudioRequestAccess,
  candidate: Candidate,
  review: UsedCopy,
  issue: IssueTicket,
): Promise<CleanupUses> {
  const uses: CleanupUses["uses"] = [];
  for (const address of review.uses) {
    if (!context.entityService.getEntityTypes().includes(address.entityType))
      continue;
    const request = {
      ...address,
      visibilityScope: access.visibilityScope,
      source: true,
    };
    const snapshot =
      address.entityType === "social-post"
        ? await context.getEntityWriteSnapshot(request)
        : null;
    const source =
      snapshot?.entity ?? (await context.entityService.getEntityRaw(request));
    if (!source) continue;
    const replaceTicket =
      snapshot && (await updatedDraft(context, access, source, review))
        ? issue(candidate, review, {
            kind: "replace",
            draft: {
              id: source.id,
              created: source.created,
              revision: snapshot.revision,
            },
          })
        : undefined;
    uses.push({
      ...address,
      title: entityDisplayTitle(context, source) ?? source.id,
      ...(replaceTicket && { replaceTicket }),
    });
  }
  return {
    file: file(review.entity),
    uses,
    ...(uses.some((use) => use.replaceTicket) && {
      newer: file(review.replacement.entity),
    }),
    ...(review.nextAfter && {
      moreTicket: issue(candidate, review, {
        kind: "uses",
        after: review.nextAfter,
      }),
    }),
  };
}

export async function cleanupPage(
  context: StudioContext,
  access: StudioRequestAccess,
  offset: number,
  signal: AbortSignal,
  issue: IssueTicket,
): Promise<CleanupPage> {
  const page: CleanupPage = {
    copies: [],
    attempts: [],
    protected: [],
    more: false,
  };
  let seen = 0;
  let jobs: Awaited<ReturnType<StudioContext["recentRefinements"]>> | undefined;
  for await (const candidate of candidates(context, access, signal)) {
    signal.throwIfAborted();
    const review = await inspectCandidate(context, access, candidate);
    if (!review || seen++ < offset) continue;
    if (seen > offset + CLEANUP_PAGE_SIZE) {
      page.more = true;
      break;
    }
    const { entity } = review;
    if (review.kind === "used") {
      page.protected.push(
        await cleanupUses(context, access, candidate, review, issue),
      );
    } else if (review.kind === "failed") {
      if (entity.entityType === "refined-note")
        jobs ??= await context.recentRefinements();
      const input = jobs && originalRefinement(review, access, jobs);
      page.attempts.push({
        ...(input &&
          (await canRetryRefine(context, access, input)) && {
            retryable: true,
          }),
        ticket: issue(candidate, review),
        type: entityTypeLabels(entity.entityType).label,
        title: entityDisplayTitle(context, entity) ?? entity.id,
        failedAt: review.failedAt,
      });
    } else
      page.copies.push({
        ticket: issue(candidate, review),
        older: file(entity),
        newer: file(review.replacement.entity),
      });
  }
  return page;
}
