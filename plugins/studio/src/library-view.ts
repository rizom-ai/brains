import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import { toStudioWorkspaceActor } from "./editor-access";
import { entityDisplayTitle } from "./entity-display-title";
import { jsonResponse } from "./editor-response";
import {
  libraryPageSize,
  libraryViewMode,
  libraryViewResult,
} from "./library-view-contract";
import type { HierarchyQueryBase } from "./container-hierarchy";
import type { StudioCollectionQuery } from "./collection-query";

/** Same folder, scope, ordering and visibility as the native list. Never turn
 * a truncated column or a single page into a complete Board or Calendar. */
export async function readLibraryView(
  context: StudioContext,
  registry: StudioWorkspaceRegistry | undefined,
  access: StudioRequestAccess,
  request: Request,
  entityType: string,
  base: HierarchyQueryBase,
  query: StudioCollectionQuery,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const id = params.get("libraryView") ?? "";
  const workspace = registry?.get(id),
    lifecycle = workspace?.lifecycle,
    views = lifecycle?.libraryViews;
  const actor = toStudioWorkspaceActor(access);
  const unavailable = (): Response =>
    jsonResponse({ error: "View unavailable" }, 404);
  if (
    !workspace?.libraryProvider ||
    !views ||
    lifecycle.entityType !== entityType ||
    request.headers.get("X-Studio-Principal") !== access.principal.userId ||
    !(await workspace.accessHandler(actor))
  )
    return unavailable();
  const offered =
    typeof workspace.entityTypes === "function"
      ? await workspace.entityTypes(actor)
      : workspace.entityTypes;
  if (!offered.includes(entityType)) return unavailable();
  const supported = new Set([
    "type",
    "libraryView",
    "presentation",
    "projectId",
    "place",
    "scope",
    "prefix",
    "q",
    "visibility",
    "status",
    "sort",
    "limit",
    "offset",
  ]);
  for (const key of params.keys())
    if (!supported.has(key) || params.getAll(key).length !== 1)
      return jsonResponse({ error: "Unsupported Library selection" }, 400);
  const mode = libraryViewMode.safeParse(params.get("presentation"));
  if (
    !mode.success ||
    !views[mode.data] ||
    query.offset % libraryPageSize !== 0 ||
    (params.has("limit") && query.limit !== libraryPageSize)
  )
    return jsonResponse({ error: "Invalid Library view" }, 400);
  const offset = query.offset;
  // Validate the provider's projected metadata together with the page below.
  const rows: unknown[] = [];
  let total: number | undefined;
  let started = false;
  const incomplete = (): Response =>
    jsonResponse(
      { error: "This selection changed. Refresh to try again." },
      409,
    );
  await workspace.libraryProvider(
    actor,
    async (type, reach) => {
      if (
        started ||
        type !== entityType ||
        reach.visibilityScope !== base.visibilityScope
      )
        throw new Error("Invalid Library read");
      started = true;
      // Neither a stale provider nor a client-selected scope may add a grant.
      const grants = new Set(
        reach.keptTargets
          ?.filter((t) => t.entityType === type)
          .map((t) => JSON.stringify([t.entityId, t.sharingKey])),
      );
      const page = await context.entityService.queryEntityHierarchy({
        ...base,
        keptTargets: (base.keptTargets ?? []).filter(
          (t) =>
            t.entityType === type &&
            grants.has(JSON.stringify([t.entityId, t.sharingKey])),
        ),
        entityType,
        prefix: query.scope === "collection" ? null : query.prefix,
        includeDescendants: query.scope === "collection" || Boolean(query.q),
        offset,
        limit: libraryPageSize,
      });
      if (page.offset !== offset || page.entities.length > libraryPageSize)
        return;
      for (const { entity } of page.entities) {
        if (entity.entityType !== entityType) return;
        const status = entity.metadata[lifecycle.field] ?? lifecycle.initial;
        if (
          !lifecycle.states.some((state) => state.id === status) ||
          typeof status !== "string"
        )
          return;
        const location = mode.data === "map" ? views.map : undefined;
        const date = views.calendar
          ? entity.metadata[views.calendar.field]
          : undefined;
        rows.push({
          id: entity.id,
          title: entityDisplayTitle(context, entity) ?? entity.id,
          status,
          ...(date != null && { date: String(date) }),
          ...(location && {
            place: entity.metadata[location.place],
            latitude: entity.metadata[location.latitude],
            longitude: entity.metadata[location.longitude],
          }),
        });
      }
      total = page.totalEntities;
    },
    request.signal,
  );
  if (
    registry?.get(id) !== workspace ||
    !(await workspace.accessHandler(actor))
  )
    return unavailable();
  if (total === undefined) return incomplete();
  const end = offset + rows.length;
  const result = libraryViewResult.safeParse({
    rows,
    offset,
    total,
    next: end < total ? end : null,
  });
  return result.success ? jsonResponse(result.data) : incomplete();
}
