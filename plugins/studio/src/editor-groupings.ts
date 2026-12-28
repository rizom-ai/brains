import {
  decodeEntityIdPath,
  GROUPING_PAGE_LIMIT,
  GROUPING_MAX_PAGE_LIMIT,
  groupingSearchSchema,
  groupingSortSchema,
  groupingValueSchema,
} from "@brains/sdk/internal/entity-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import { getTypeCapabilities } from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { splitEntityContent } from "./editor-content";
import { entityDisplayTitle } from "./entity-display-title";
import { jsonResponse } from "./editor-response";
import type {
  GroupingDefinitionsFrontmatter,
  StudioGrouping,
} from "./grouping-definitions-contract";
import { ownView } from "./group-notes";
import { isGroupingContributorType } from "./studio-context";
import { studioGroupingUsageQuerySchema } from "./grouping-query";
import type { StudioContext } from "./studio-context";

const querySchema = studioGroupingUsageQuerySchema.extend({
  type: z.string().min(1).max(100).optional(),
  value: groupingValueSchema.optional(),
  q: groupingSearchSchema.default(""),
  sort: groupingSortSchema.default("updated-desc"),
  offset: z.coerce
    .number()
    .int()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .default(0),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(GROUPING_MAX_PAGE_LIMIT)
    .default(GROUPING_PAGE_LIMIT),
});

/** Descriptors cannot disclose contributing types the caller cannot read. */
export function studioGroupDescriptors(
  definitions: GroupingDefinitionsFrontmatter["groupings"],
  admitted: ReadonlySet<string>,
): StudioGrouping[] {
  return Object.entries(definitions)
    .map(([key, definition]) => ({
      key,
      field: key,
      label: definition.label,
      types: [...admitted].filter(
        (type) => !definition.excludeTypes?.includes(type),
      ),
      rules: {
        multiple: definition.multiple,
        ...(definition.values && { values: definition.values }),
      },
    }))
    .filter((grouping) => grouping.types.length > 0);
}

export function groupingsInitializing(): Response {
  const response = jsonResponse(
    { code: "groupings_initializing", error: "Collections are initializing" },
    503,
  );
  response.headers.set("Retry-After", "1");
  return response;
}

export async function handleGroupingRead(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  mode: "catalog" | "members" | "usage",
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const query = querySchema.safeParse({
    ...Object.fromEntries(params),
    values: params.getAll("value"),
  });
  if (!query.success || (mode === "members" && query.data.value === undefined))
    return jsonResponse({ error: "Invalid grouping query" }, 400);
  await context.entities.ensureGroupingsCurrent();
  const descriptor = await admittedGroupDescriptor(
    context,
    access,
    query.data.grouping,
    getDefinitions,
  );
  if (!descriptor) return jsonResponse({ error: "Unknown grouping" }, 404);
  if (!(await context.entityService.ensureGroupingsReady()))
    return groupingsInitializing();
  const input = {
    grouping: descriptor.key,
    entityTypes: descriptor.types.filter(
      (type) => !query.data.type || query.data.type === type,
    ),
    ...(await ownView(context, access)),
    signal: request.signal,
  };
  if (mode === "usage") {
    return jsonResponse(
      await context.entityService.queryGroupingUsage({
        ...input,
        values: query.data.values,
      }),
    );
  }
  const pagination = { offset: query.data.offset, limit: query.data.limit };
  if (mode === "catalog") {
    return jsonResponse({
      grouping: descriptor,
      ...(await context.entityService.queryGroupingCatalog({
        ...input,
        ...pagination,
      })),
    });
  }
  const page = await context.entityService.queryGroupingMembers({
    ...input,
    ...pagination,
    source: true,
    value: query.data.value ?? "",
    q: query.data.q,
    sort: query.data.sort,
  });
  return jsonResponse({
    grouping: descriptor,
    total: page.total,
    entities: page.entities.map((entity) => groupMemberRow(context, entity)),
  });
}

/** One member as a group page and a collection list it. */
export function groupMemberRow(
  context: StudioContext,
  entity: BaseEntity,
): {
  id: string;
  entityType: string;
  path: ReturnType<typeof decodeEntityIdPath>;
  frontmatter: Record<string, unknown>;
  displayTitle: ReturnType<typeof entityDisplayTitle>;
  updated: string;
} {
  return {
    id: entity.id,
    entityType: entity.entityType,
    path: decodeEntityIdPath(entity.id),
    frontmatter: {
      ...splitEntityContent(entity.entityType, entity.content, context)
        .frontmatter,
      // A header lists only the owners with an account; the record has all.
      ...(Array.isArray(entity.metadata["assignedTo"]) && {
        assignedTo: entity.metadata["assignedTo"],
      }),
      visibility: entity.visibility,
    },
    displayTitle: entityDisplayTitle(context, entity),
    updated: entity.updated,
  };
}

/**
 * A grouping as this caller may read it: only the contributing types they
 * can read, so a descriptor never discloses the others. None when the
 * grouping is unknown or none of its types is readable.
 */
export async function admittedGroupDescriptor(
  context: StudioContext,
  access: StudioRequestAccess,
  key: string,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
): Promise<StudioGrouping | undefined> {
  const definitions = getDefinitions?.().groupings ?? {};
  const grouping = Object.hasOwn(definitions, key)
    ? definitions[key]
    : undefined;
  if (!grouping) return undefined;
  const admitted = new Set<string>();
  for (const type of context.entityService.getEntityTypes()) {
    if (
      isGroupingContributorType(context, type) &&
      !grouping.excludeTypes?.includes(type) &&
      (await getTypeCapabilities(context, type, access))
    )
      admitted.add(type);
  }
  return studioGroupDescriptors({ [key]: grouping }, admitted)[0];
}
