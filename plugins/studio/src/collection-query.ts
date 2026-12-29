import { z } from "@brains/utils/zod";
import { STUDIO_ENTITY_PAGE_LIMIT } from "./editor-contracts";

export const studioCollectionQuerySchema: z.ZodObject<{
  place: z.ZodOptional<z.ZodString>;
  projectId: z.ZodOptional<z.ZodString>;
  prefix: z.ZodDefault<z.ZodNullable<z.ZodTuple<[z.ZodString], z.ZodString>>>;
  scope: z.ZodDefault<
    z.ZodEnum<{ folder: "folder"; collection: "collection" }>
  >;
  q: z.ZodDefault<z.ZodString>;
  visibility: z.ZodDefault<
    z.ZodEnum<{
      all: "all";
      public: "public";
      shared: "shared";
      restricted: "restricted";
    }>
  >;
  status: z.ZodDefault<z.ZodString>;
  sort: z.ZodDefault<
    z.ZodEnum<{
      "updated-desc": "updated-desc";
      "updated-asc": "updated-asc";
      "created-desc": "created-desc";
      "created-asc": "created-asc";
    }>
  >;
  offset: z.ZodDefault<z.ZodCoercedNumber>;
  limit: z.ZodDefault<z.ZodCoercedNumber>;
}> = z.object({
  place: z.string().trim().min(1).max(240).optional(),
  projectId: z.string().max(80).optional(),
  prefix: z.tuple([z.string()], z.string()).nullable().default(null),
  scope: z.enum(["folder", "collection"]).default("folder"),
  q: z.string().trim().max(200).default(""),
  visibility: z.enum(["all", "public", "shared", "restricted"]).default("all"),
  status: z.string().trim().max(100).default(""),
  sort: z
    .enum(["updated-desc", "updated-asc", "created-desc", "created-asc"])
    .default("updated-desc"),
  offset: z.coerce
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .default(0),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(STUDIO_ENTITY_PAGE_LIMIT),
});

export function hierarchyParams(
  entityType: string,
  query: StudioCollectionQuery,
): URLSearchParams {
  const page = studioCollectionQuerySchema.parse(query);
  const params = new URLSearchParams({
    type: entityType,
    offset: String(page.offset),
    limit: String(page.limit),
  });
  if (page.prefix) params.set("prefix", JSON.stringify(page.prefix));
  if (page.place) params.set("place", page.place);
  if (page.projectId !== undefined) params.set("projectId", page.projectId);
  if (page.scope !== "folder") params.set("scope", page.scope);
  if (page.q) params.set("q", page.q);
  if (page.visibility !== "all") params.set("visibility", page.visibility);
  if (page.status) params.set("status", page.status);
  if (page.sort !== "updated-desc") params.set("sort", page.sort);
  return params;
}
export function studioCollectionQueryFromParams(
  params: URLSearchParams,
): unknown {
  const rawPrefix = params.get("prefix");
  let prefix: unknown = null;
  if (rawPrefix !== null) {
    try {
      prefix = JSON.parse(rawPrefix);
    } catch {
      prefix = rawPrefix;
    } // Preserve invalid input for the transport schema to reject.
  }
  return {
    ...(params.has("place") && { place: params.get("place") }),
    ...(params.has("projectId") && { projectId: params.get("projectId") }),
    prefix,
    scope: params.get("scope") ?? undefined,
    q: params.get("q") ?? undefined,
    visibility: params.get("visibility") ?? undefined,
    status: params.get("status") ?? undefined,
    sort: params.get("sort") ?? undefined,
    offset: params.get("offset") ?? undefined,
    limit: params.get("limit") ?? undefined,
  };
}

export type StudioCollectionQuery = z.output<
  typeof studioCollectionQuerySchema
>;
