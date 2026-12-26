import { STUDIO_ENTITY_PAGE_LIMIT } from "../../src/editor-contracts";
import {
  studioCollectionQuerySchema,
  studioCollectionQueryFromParams,
  type StudioCollectionQuery,
} from "../../src/collection-query";

/** Invalid links fall back to defaults; offsets identify complete pages. */
export function collectionQuery(rawSearch: string): StudioCollectionQuery {
  const params = new URLSearchParams(rawSearch);
  const parsed = studioCollectionQuerySchema.safeParse(
    studioCollectionQueryFromParams(params),
  );
  // Keep a rejected scope explicit. An empty projectId is never a global read.
  if (
    params.has("projectId") &&
    (!parsed.success ||
      params.getAll("scope").length !== 1 ||
      params.getAll("projectId").length !== 1 ||
      parsed.data.scope !== "collection" ||
      parsed.data.prefix !== null ||
      !/^work-[a-f0-9]{64}$/.test(parsed.data.projectId ?? ""))
  )
    return studioCollectionQuerySchema.parse({
      scope: "collection",
      projectId: "",
    });
  const query = parsed.success
    ? parsed.data
    : studioCollectionQuerySchema.parse({});
  return {
    ...query,
    offset: Math.floor(query.offset / query.limit) * query.limit,
  };
}

export function collectionSearch(query: StudioCollectionQuery): string {
  const params = new URLSearchParams();
  if (query.projectId !== undefined) params.set("projectId", query.projectId);
  if (query.prefix) params.set("prefix", JSON.stringify(query.prefix));
  if (query.scope !== "folder") params.set("scope", query.scope);
  if (query.offset > 0) params.set("offset", String(query.offset));
  if (query.limit !== STUDIO_ENTITY_PAGE_LIMIT)
    params.set("limit", String(query.limit));
  if (query.q) params.set("q", query.q);
  if (query.visibility !== "all") params.set("visibility", query.visibility);
  if (query.status) params.set("status", query.status);
  if (query.place) params.set("place", query.place);
  if (query.sort !== "updated-desc") params.set("sort", query.sort);
  const search = params.toString();
  return search ? `?${search}` : "";
}
