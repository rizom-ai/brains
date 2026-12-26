import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import { toStudioWorkspaceActor } from "./editor-access";
import { entityDisplayTitle } from "./entity-display-title";
import { jsonResponse } from "./editor-response";
import {
  libraryViewMode,
  libraryViewResult,
  type LibraryViewRow,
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
    !workspace ||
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
  if (!mode.success || !views[mode.data] || query.offset !== 0)
    return jsonResponse({ error: "Invalid Library view" }, 400);
  const rows: LibraryViewRow[] = [];
  const seen = new Set<string>();
  // Cap the number of database round trips even for hand-written page sizes.
  const limit = Math.max(10, query.limit);
  let total: number | undefined;
  const incomplete = (): Response =>
    jsonResponse(
      { error: "This selection changed. Refresh to try again." },
      409,
    );
  do {
    const page = await context.entityService.queryEntityHierarchy({
      ...base,
      entityType,
      prefix: query.scope === "collection" ? null : query.prefix,
      includeDescendants: query.scope === "collection" || Boolean(query.q),
      offset: rows.length,
      limit,
    });
    total ??= page.totalEntities;
    if (total > 500)
      return jsonResponse(
        {
          error:
            "Narrow your filters to 500 entries or fewer to use this view.",
        },
        422,
      );
    if (
      page.totalEntities !== total ||
      page.offset !== rows.length ||
      page.entities.length !== Math.min(limit, total - rows.length)
    )
      return incomplete();
    for (const { entity } of page.entities) {
      if (entity.entityType !== entityType || seen.has(entity.id))
        return incomplete();
      seen.add(entity.id);
      const status = entity.metadata[lifecycle.field] ?? lifecycle.initial;
      if (
        !lifecycle.states.some((state) => state.id === status) ||
        typeof status !== "string"
      )
        return incomplete();
      const date = views.calendar
        ? entity.metadata[views.calendar.field]
        : undefined;
      rows.push({
        id: entity.id,
        title: entityDisplayTitle(context, entity) ?? entity.id,
        status,
        ...(date != null && { date: String(date) }),
      });
    }
  } while (rows.length < total);
  if (
    registry?.get(id) !== workspace ||
    !(await workspace.accessHandler(actor))
  )
    return unavailable();
  const result = libraryViewResult.safeParse({ rows });
  return result.success ? jsonResponse(result.data) : incomplete();
}
