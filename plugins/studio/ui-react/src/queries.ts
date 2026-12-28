import {
  keepPreviousData,
  type QueryClient,
  type QueryKey,
  type UseQueryOptions,
} from "@tanstack/react-query";
import {
  studioCollectionQuerySchema,
  type StudioCollectionQuery,
} from "../../src/collection-query";
import type {
  StudioApi,
  AgentTarget,
  StudioNavigation,
  StudioWorkspaceData,
  EntityDetail,
  DestinationInput,
  DestinationPreview,
  EntityPage,
  SyncStatus,
  TypeSchema,
} from "./api";

export type DestinationQueryKey = readonly [
  "studio",
  "destination",
  DestinationInput | null,
];
export type NavigationQueryKey = readonly ["studio", "navigation"];
import { studioPrincipalId } from "./ui-utils";
export type StudioWorkspaceQuery = Readonly<
  Record<string, string | number | undefined>
>;
export type WorkspaceQueryKey = readonly [
  "studio",
  "workspace",
  string,
  StudioWorkspaceQuery,
  string?,
];
export type AgentTargetsQueryKey = readonly [
  "studio",
  "agent-targets",
  string,
  string,
];
export type SyncStatusQueryKey = readonly ["studio", "sync-status"];
export type EntitySchemaQueryKey = readonly [
  "studio",
  "schema",
  string,
  string | null,
  string | null,
];
export type EntityListScopeKey = readonly ["studio", "entities", string];
export type EntityListQueryKey = readonly [
  "studio",
  "entities",
  string,
  StudioCollectionQuery,
  string?,
];
export type EntityDetailQueryKey = readonly [
  "studio",
  "entity",
  string,
  string,
];

export const studioKeys = {
  all: (): readonly ["studio"] => ["studio"],
  navigation: (): NavigationQueryKey => ["studio", "navigation"],
  destination: (input: DestinationInput | null): DestinationQueryKey => [
    "studio",
    "destination",
    input,
  ],
  /** Every workspace view, whatever its id or query. */
  workspaces: (): readonly ["studio", "workspace"] => ["studio", "workspace"],
  workspaceScope: (
    workspaceId: string,
  ): readonly ["studio", "workspace", string] => [
    "studio",
    "workspace",
    workspaceId,
  ],
  workspace: (
    workspaceId: string,
    query: StudioWorkspaceQuery = {},
  ): WorkspaceQueryKey => ["studio", "workspace", workspaceId, query],
  agentTargets: (
    entityType: string,
    entityId: string,
  ): AgentTargetsQueryKey => ["studio", "agent-targets", entityType, entityId],
  syncStatus: (): SyncStatusQueryKey => ["studio", "sync-status"],
  /** A type's fields, or one entry's own where its type has them per entry. */
  schema: (
    entityType: string,
    entryId?: string | null,
    principal: string | undefined = studioPrincipalId(),
  ): EntitySchemaQueryKey => [
    "studio",
    "schema",
    entityType,
    entryId ?? null,
    principal ?? null,
  ],
  entityLists: (): readonly ["studio", "entities"] => ["studio", "entities"],
  entities: (entityType: string): EntityListScopeKey => [
    "studio",
    "entities",
    entityType,
  ],
  entityPage: (
    entityType: string,
    query: StudioCollectionQuery,
  ): EntityListQueryKey => ["studio", "entities", entityType, query],
  entity: (entityType: string, entityId: string): EntityDetailQueryKey => [
    "studio",
    "entity",
    entityType,
    entityId,
  ],
};

export function destinationQueryOptions(
  api: StudioApi,
  input: DestinationInput | null,
): UseQueryOptions<
  DestinationPreview,
  Error,
  DestinationPreview,
  DestinationQueryKey
> {
  return {
    queryKey: studioKeys.destination(input),
    queryFn: ({ signal }): Promise<DestinationPreview> => {
      if (!input) throw new Error("No creation destination selected");
      return api.previewDestination(input, signal);
    },
    enabled: input !== null,
    retry: false,
  };
}

export function navigationQueryOptions(
  api: StudioApi,
): UseQueryOptions<
  StudioNavigation,
  Error,
  StudioNavigation,
  NavigationQueryKey
> {
  return {
    queryKey: studioKeys.navigation(),
    queryFn: () => api.fetchNavigation(),
  };
}

export function workspaceQueryOptions(
  api: StudioApi,
  workspaceId: string,
  query: StudioWorkspaceQuery = {},
): UseQueryOptions<
  StudioWorkspaceData,
  Error,
  StudioWorkspaceData,
  WorkspaceQueryKey
> {
  if (query["projectScope"] !== undefined) {
    const principal = studioPrincipalId();
    return {
      queryKey: ["studio", "workspace", workspaceId, query, principal ?? ""],
      gcTime: 0,
      retry: false,
      staleTime: 0,
      refetchOnWindowFocus: true,
      queryFn: async ({ signal }): Promise<StudioWorkspaceData> => {
        if (!principal || principal !== studioPrincipalId())
          throw new Error("Project view unavailable");
        const result = await api.fetchWorkspace(workspaceId, query, {
          principal,
          signal,
        });
        if (
          result.project?.id !== query["projectScope"] ||
          result.id !== workspaceId ||
          principal !== studioPrincipalId()
        )
          throw new Error("Project view unavailable");
        return result;
      },
    };
  }
  return {
    queryKey: studioKeys.workspace(workspaceId, query),
    queryFn: () => api.fetchWorkspace(workspaceId, query),
    // Paged/filtered workspaces change query keys in place; keeping the
    // previous page mounted avoids tearing the renderer down per page, and
    // the modest staleTime stops focus/remount refetch spam. Action paths
    // refresh explicitly through invalidateAfterWorkspaceAction.
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    // A workspace whose state changes by itself says how soon to ask again.
    // The interval belongs to the query, so it runs wherever the workspace is
    // drawn and keeps running when an answer brings nothing new. It rests
    // while the tab is hidden; coming back asks at once.
    refetchInterval: ({ state }) => state.data?.data.refreshAfterMs ?? false,
    refetchOnWindowFocus: ({ state }) =>
      state.data?.data.refreshAfterMs ? "always" : false,
  };
}

const boardId = "action-board:board";
const agendaId = "opportunity-agenda:opportunities";

/** A room receipt may change tasks or claims. Refresh the views, never replay the action. */
export async function invalidateProjectPickup(
  client: QueryClient,
): Promise<void> {
  await Promise.all([
    invalidateAfterWorkspaceAction(client, boardId),
    client.invalidateQueries({
      queryKey: studioKeys.workspaceScope("conversation-memory:memory"),
    }),
  ]);
}

/** An action receipt and its live notification can arrive in either order.
 * Combine only requests waiting to start. Once a read starts a later change
 * always triggers another read, even while the first one is in flight. */
const pendingReads = new WeakMap<QueryClient, Map<string, Promise<void>>>();
export function refreshSoon(
  client: QueryClient,
  queryKey: QueryKey,
): Promise<void> {
  const pending = pendingReads.get(client) ?? new Map<string, Promise<void>>();
  pendingReads.set(client, pending);
  const key = JSON.stringify(queryKey);
  const waiting = pending.get(key);
  if (waiting) return waiting;
  const read = new Promise<void>((resolve) => {
    setTimeout(() => {
      pending.delete(key);
      resolve(client.invalidateQueries({ queryKey }));
    }, 50);
  });
  pending.set(key, read);
  return read;
}

export async function invalidateAfterWorkspaceAction(
  queryClient: QueryClient,
  workspaceId: string,
): Promise<void> {
  // The agenda and the projects also show the Board cards, those still
  // available to take among them.
  const lifecycle = queryClient
    .getQueryData<StudioNavigation>(studioKeys.navigation())
    ?.workspaces.find((w) => w.id === workspaceId)?.lifecycle;
  const onBoard = workspaceId === boardId;
  const affected = onBoard ? [boardId, agendaId] : [workspaceId];
  await Promise.all([
    ...(lifecycle?.entityType
      ? [refreshSoon(queryClient, studioKeys.entities(lifecycle.entityType))]
      : []),
    ...affected.map((id) =>
      refreshSoon(queryClient, studioKeys.workspaceScope(id)),
    ),
    ...(onBoard
      ? [
          queryClient.invalidateQueries({
            queryKey: ["studio", "project-home"],
          }),
        ]
      : []),
    // Rail badges ride the navigation payload, so any workspace action can
    // stale them.
    refreshSoon(queryClient, studioKeys.navigation()),
  ]);
}

export async function invalidateAfterUpload(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: studioKeys.entities("image") }),
    queryClient.invalidateQueries({
      queryKey: studioKeys.entities("document"),
    }),
    queryClient.invalidateQueries({ queryKey: studioKeys.navigation() }),
    queryClient.invalidateQueries({ queryKey: studioKeys.syncStatus() }),
  ]);
}

export function agentTargetsQueryOptions(
  api: StudioApi,
  entityType: string,
  entityId: string,
): UseQueryOptions<AgentTarget[], Error, AgentTarget[], AgentTargetsQueryKey> {
  return {
    queryKey: studioKeys.agentTargets(entityType, entityId),
    queryFn: () => api.fetchAgentTargets(entityType, entityId),
  };
}

export function syncStatusQueryOptions(
  api: StudioApi,
): UseQueryOptions<SyncStatus, Error, SyncStatus, SyncStatusQueryKey> {
  return {
    queryKey: studioKeys.syncStatus(),
    queryFn: () => api.fetchSyncStatus(),
  };
}

export function entitySchemaQueryOptions(
  api: StudioApi,
  entityType: string,
  entryId?: string | null,
): UseQueryOptions<TypeSchema, Error, TypeSchema, EntitySchemaQueryKey> {
  const principal = studioPrincipalId();
  return {
    queryKey: studioKeys.schema(entityType, entryId, principal),
    queryFn: () => api.fetchSchema(entityType, entryId, principal),
    // Collection switching explicitly refreshes schemas. Its mounted observer
    // must share that request rather than immediately issuing another.
    staleTime: Number.POSITIVE_INFINITY,
  };
}

export function entityListQueryOptions(
  api: StudioApi,
  entityType: string,
  query: StudioCollectionQuery = studioCollectionQuerySchema.parse({}),
): UseQueryOptions<EntityPage, Error, EntityPage, EntityListQueryKey> {
  const normalized = studioCollectionQuerySchema.parse(query);
  const key = studioKeys.entityPage(entityType, normalized);
  if (normalized.projectId !== undefined) {
    const principal = studioPrincipalId();
    return {
      queryKey: [
        ...studioKeys.entities(entityType),
        normalized,
        principal ?? "",
      ],
      queryFn: ({ signal }): Promise<EntityPage> => {
        if (!principal || principal !== studioPrincipalId())
          throw Error("Project unavailable");
        return api.fetchEntities(entityType, normalized, { principal, signal });
      },
      gcTime: 0,
      staleTime: 0,
      retry: false,
      refetchOnWindowFocus: true,
    };
  }
  return {
    queryKey: key,
    queryFn: () => api.fetchEntities(entityType, normalized),
  };
}

export function entityDetailQueryOptions(
  api: StudioApi,
  entityType: string,
  entityId: string,
): UseQueryOptions<EntityDetail, Error, EntityDetail, EntityDetailQueryKey> {
  const principal = studioPrincipalId();
  return {
    queryKey: studioKeys.entity(entityType, entityId),
    queryFn: () => api.fetchEntity(entityType, entityId, principal),
    // Opening/reloading is explicit. Mounting the observer after an explicit
    // load must not trigger a duplicate request or replace a dirty draft.
    staleTime: Number.POSITIVE_INFINITY,
  };
}
