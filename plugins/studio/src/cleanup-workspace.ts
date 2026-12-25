import { documentMetadataSchema, documentOrigin } from "@brains/document";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  hasPermission,
  type RuntimeOperatorLinkTarget,
  type RuntimeStudioWorkspaceData,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/sdk/internal/service-runtime";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { truncateText } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { StudioContext } from "./studio-context";

export const STUDIO_CLEANUP_WORKSPACE_ID = "studio:cleanup";

const reasons = {
  earlier: "Earlier render",
  failed: "Failed stub",
  superseded: "Superseded",
};
const querySchema = z.object({
  reason: z
    .enum(["earlier", "failed", "superseded"])
    .optional()
    .catch(undefined),
  offset: z.coerce.number().int().nonnegative().catch(0),
});
const PAGE_SIZE = 50;

interface Candidate {
  entity: BaseEntity;
  reason: keyof typeof reasons;
  newer?: BaseEntity;
}

// A failed publication still has a body. Only recognize the placeholders
// written by the current generators, never every record with status failed.
const stubTypes = new Set([
  "note",
  "refined-note",
  "post",
  "social-post",
  "newsletter",
  "case-study",
  "deck",
  "image",
]);

function isPlaceholder(entity: BaseEntity): boolean {
  if (entity.entityType === "document" || entity.entityType === "image")
    return entity.content === "";
  const body = markdownBody(entity.content, { trim: true });
  return entity.entityType === "deck"
    ? body === `# ${entity.metadata["title"]}\n\n---`
    : body === "";
}

/** Newest first by creation, not by the last edit to a file's description. */
function documentCandidates(documents: BaseEntity[]): Candidate[] {
  const newest = new Map<string, BaseEntity>();
  const candidates: Candidate[] = [];
  for (const entity of documents) {
    const parsed = documentMetadataSchema.safeParse(entity.metadata);
    if (!parsed.success) continue;
    const metadata = parsed.data;
    if (metadata.status === "failed") {
      if (isPlaceholder(entity)) candidates.push({ entity, reason: "failed" });
      continue;
    }
    const { sourceEntityType, sourceEntityId, attachmentType } = metadata;
    if (
      metadata.status === "pending" ||
      !entity.content ||
      documentOrigin(metadata) !== "rendered" ||
      !sourceEntityType ||
      !sourceEntityId ||
      !attachmentType
    )
      continue;
    const key = JSON.stringify([
      sourceEntityType,
      sourceEntityId,
      attachmentType,
    ]);
    const newer = newest.get(key);
    if (!newer) newest.set(key, entity);
    else if (Date.parse(newer.created) > Date.parse(entity.created))
      candidates.push({ entity, reason: "earlier", newer });
  }
  return candidates;
}

// Operator entity links have a shorter id bound than stored paths. A long
// path is still worth listing; never truncate a link to a different entry.
function entryLink({
  entityType,
  id,
}: BaseEntity): RuntimeOperatorLinkTarget | undefined {
  return id.length <= 120 ? { kind: "entity", entityType, id } : undefined;
}

async function loadCandidates(
  service: StudioContext["entityService"],
  actor: StudioWorkspaceActor,
  reason: Candidate["reason"] | undefined,
  signal?: AbortSignal,
): Promise<Candidate[]> {
  const candidates: Candidate[] = [];
  for (const entityType of service.getEntityTypes()) {
    const memory = entityType === "decision" || entityType === "insight";
    const documents = entityType === "document";
    if (!documents && !memory && !stubTypes.has(entityType)) continue;
    if (
      (!reason || reason === "superseded") &&
      (documents || entityType === "note" || entityType === "refined-note")
    ) {
      const history = await service.listEntities({
        entityType,
        options: {
          ...(signal && { signal }),
          sortFields: [{ field: "created", direction: "desc" }],
          filter: {
            visibilityScope: actor.visibilityScope,
            metadata: { superseded: true },
          },
        },
      });
      for (const entity of history)
        candidates.push({ entity, reason: "superseded" });
    }
    const status = memory ? "superseded" : "failed";
    const compareRenders = documents && (!reason || reason === "earlier");
    if (reason && reason !== status && !compareRenders) continue;
    const entries = await service.listEntities({
      entityType,
      options: {
        ...(signal && { signal }),
        sortFields: [{ field: "created", direction: "desc" }],
        filter: {
          visibilityScope: actor.visibilityScope,
          ...(!compareRenders && { metadata: { status } }),
        },
      },
    });
    if (compareRenders) {
      for (const item of documentCandidates(
        entries.filter((e) => !e.metadata["superseded"]),
      )) {
        if (!reason || item.reason === reason) candidates.push(item);
      }
    } else {
      for (const entity of entries) {
        if (memory || (!entity.metadata["superseded"] && isPlaceholder(entity)))
          candidates.push({ entity, reason: status });
      }
    }
  }
  return candidates.sort(
    (a, b) => Date.parse(b.entity.created) - Date.parse(a.entity.created),
  );
}

/** An inventory, not a deletion queue: even an earlier file may be in use. */
export function createStudioCleanupWorkspace(
  context: StudioContext,
): StudioWorkspaceRegistration {
  const { entityService, shapes } = context;
  return {
    id: STUDIO_CLEANUP_WORKSPACE_ID,
    pluginId: "studio",
    label: "Cleanup",
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: 950,
    permission: "admin",
    section: "brain",
    entityTypes: [],
    accessHandler: (actor) => hasPermission(actor.userPermissionLevel, "admin"),
    dataProvider: async (
      actor,
      rawQuery,
      signal,
    ): Promise<RuntimeStudioWorkspaceData> => {
      const { reason, offset } = querySchema.parse(rawQuery ?? {});
      const matching = await loadCandidates(
        entityService,
        actor,
        reason,
        signal,
      );
      const items = matching
        .slice(offset, offset + PAGE_SIZE)
        .map(({ entity, reason, newer }, index) => {
          const target = newer && entryLink(newer);
          return {
            id: `entry-${offset + index}`,
            title: truncateText(shapes.displayTitle(entity) ?? entity.id, 497),
            metadata: [
              reasons[reason],
              truncateText(`${entity.entityType}/${entity.id}`, 497),
              entity.created.slice(0, 10),
            ],
            link: entryLink(entity),
            ...(target && { links: [{ label: "Newer render", target }] }),
          };
        });
      return {
        view: {
          title: "Cleanup",
          description:
            "Review only. Earlier renders may still be in use. Nothing is removed here.",
          blocks: [
            {
              type: "query",
              id: "cleanup-filter",
              controls: [
                {
                  key: "reason",
                  label: "Reason",
                  allLabel: "All reasons",
                  value: reason,
                  options: Object.entries(reasons).map(([value, label]) => ({
                    value,
                    label,
                  })),
                },
              ],
              ...(matching.length > PAGE_SIZE || offset > 0
                ? {
                    pagination: {
                      offset,
                      limit: PAGE_SIZE,
                      total: matching.length,
                    },
                  }
                : {}),
            },
            {
              type: "list",
              id: "cleanup-entries",
              empty: "No matching entries to review.",
              items,
            },
          ],
        },
      };
    },
  };
}
