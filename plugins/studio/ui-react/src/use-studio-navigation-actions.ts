import { isRecord } from "@brains/utils/is-record";
import type { RuntimeOperatorLaunchIntent } from "@brains/sdk/internal/service-runtime";
import type { EntityIdPath } from "@brains/sdk/internal/entity-runtime";
import { useCallback } from "react";
import {
  studioCollectionPath,
  studioCreatePath,
  studioEntityPath,
  studioWorkspacePath,
} from "../../src/studio-paths";
import {
  createStudioCreatePrefillState,
  inboxSource,
} from "../../src/create-prefill-contract";
import { stageInboxNote } from "./create-prefill";
import type { StudioCollectionQuery } from "../../src/collection-query";
import {
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_CONNECTIONS_ID,
} from "../../src/account-workspace";
import {
  STUDIO_CHAT_WORKSPACE_ID,
  STUDIO_CHAT_WORKSPACE_RENDERER,
  studioChatWorkspacePath,
} from "../../src/chat-workspace";
import { type FieldAssistState } from "./entity-fields";
import { type SaveState } from "./editor-workflow";
import {
  createStudioChatHandoffState,
  createStudioChatQuestionState,
} from "../../src/chat-handoff-contract";
import { type StudioWorkspaceQuery } from "./queries";
import {
  isSamePath,
  initialWorkspaceUrlQuery,
  navigateInboxQuery,
  replaceWorkspaceUrlQuery,
  workspaceUrlHref,
  workspaceUrlSearch,
} from "./workspace-url-query";

import { collectionSearch } from "./collection-url-query";

import type { WorkspaceQueryState } from "./use-studio-data";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { RouterHistory } from "@tanstack/react-router";
import type {
  StudioTypeCapabilities,
  StudioWorkspaceInfo,
  TypeSchema,
} from "./api";

/** Opens a workspace, at the part of it the query names. */
export type SelectWorkspace = (
  workspaceId: string,
  query?: StudioWorkspaceQuery,
) => void;

export interface PendingOpenState {
  pathname: string;
  save: SaveState;
}

/** Asks for the editor where an entry has a page of its own. */
export const IN_EDITOR = "in=editor";

export interface StudioNavigationActionsInput {
  history: RouterHistory;
  studioBasePath: string;
  routeSearch: string;
  entityType: string | null;
  /** The type whose collection lists the active type's entries. */
  collectionType: string | null;
  entityCollectionQuery: StudioCollectionQuery;
  groupReturnPath: string | undefined;
  workspaces: StudioWorkspaceInfo[];
  schema: TypeSchema | null;
  activeCapabilities: StudioTypeCapabilities | undefined;
  /** The opener consumes this when the pushed route mounts its document. */
  pendingOpenState: RefObject<PendingOpenState | null>;
  setFieldAssistState: Dispatch<SetStateAction<FieldAssistState>>;
  setWorkspaceQueries: Dispatch<
    SetStateAction<Record<string, WorkspaceQueryState>>
  >;
}

export interface StudioNavigationActions {
  openWorkspaceEntity: (entityType: string, id: string) => void;
  captureInboxAsNote: (
    title: string,
    summary: string | undefined,
    entityType: string,
    entityId: string,
  ) => void;
  discussInboxInChat: (sourceId: string, itemId: string, label: string) => void;
  openWorkspaceLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
  selectEntityType: (entityType: string) => void;
  changeEntityPage: (offset: number) => void;
  selectWorkspace: SelectWorkspace;
  selectFolder: (prefix: EntityIdPath | null) => void;
  /** Open a new entry, filled from the starter named, if any. */
  startCreate: (starter?: string) => void;
  backToList: () => void;
  changeWorkspaceQuery: (
    workspaceId: string,
    query: StudioWorkspaceQuery,
    canonicalUrlQuery?: StudioWorkspaceQuery,
  ) => void;
}

/** Every Studio action that moves the router; none of them touch the editor. */
export function useStudioNavigationActions(
  input: StudioNavigationActionsInput,
): StudioNavigationActions {
  const {
    history,
    studioBasePath,
    routeSearch,
    entityType,
    collectionType,
    entityCollectionQuery,
    groupReturnPath,
    workspaces,
    schema,
    activeCapabilities,
    pendingOpenState,
    setFieldAssistState,
    setWorkspaceQueries,
  } = input;
  const listingType = collectionType ?? entityType;
  const openWorkspaceEntity = useCallback(
    (nextEntityType: string, id: string): void => {
      const pathname = studioEntityPath(studioBasePath, nextEntityType, id);
      pendingOpenState.current = { pathname, save: { kind: "idle" } };
      // From the entry's own page, a link to it asks for the editor.
      const own = workspaces.some(
        (workspace) =>
          workspace.opens?.entityType === nextEntityType &&
          isSamePath(
            studioWorkspacePath(studioBasePath, workspace.id),
            window.location.pathname,
          ),
      );
      history.push(own ? `${pathname}?${IN_EDITOR}` : pathname, {
        studioCollectionPath: studioCollectionPath(
          studioBasePath,
          nextEntityType,
        ),
      });
    },
    [studioBasePath, history, workspaces],
  );

  const captureInboxAsNote = useCallback(
    (
      title: string,
      summary: string | undefined,
      entityType: string,
      entityId: string,
    ): void => {
      history.push(
        studioCreatePath(studioBasePath, "note"),
        stageInboxNote(
          createStudioCreatePrefillState({
            title,
            visibility: "restricted",
            source: inboxSource(
              `entity://${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
            ),
            body: summary,
          }),
        ),
      );
    },
    [studioBasePath, history],
  );

  const discussInboxInChat = useCallback(
    (sourceId: string, itemId: string, label: string): void => {
      if (
        workspaces.some(
          (workspace) =>
            workspace.rendererName === STUDIO_CHAT_WORKSPACE_RENDERER,
        )
      ) {
        history.push(
          studioChatWorkspacePath(studioBasePath),
          createStudioChatHandoffState(sourceId, itemId, label),
        );
        return;
      }
    },
    [history, studioBasePath, workspaces],
  );

  const askInChat = useCallback(
    (question: string): void => {
      if (
        workspaces.some(
          (workspace) =>
            workspace.rendererName === STUDIO_CHAT_WORKSPACE_RENDERER,
        )
      ) {
        history.push(
          studioChatWorkspacePath(studioBasePath),
          createStudioChatQuestionState(question),
        );
      }
    },
    [history, studioBasePath, workspaces],
  );

  const openWorkspaceLaunch = useCallback(
    (launch: RuntimeOperatorLaunchIntent): void => {
      switch (launch.target) {
        case "account-settings": {
          history.push(
            studioWorkspacePath(studioBasePath, STUDIO_ACCOUNT_WORKSPACE_ID),
          );
          return;
        }
        case "connection":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, STUDIO_CONNECTIONS_ID),
              { connection: launch.id },
            ),
          );
          return;
        case "invitations":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "admin:administration"),
              { tab: "invitations" },
            ),
          );
          return;
        case "admin-peer-invite": {
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "admin:administration"),
              {
                tab: "invitations",
                peerId: launch.peerId,
                displayName: launch.displayName,
              },
            ),
          );
          return;
        }
        case "inbox": {
          const query: Record<string, string> = {};
          if ("source" in launch) {
            query["sourceId"] = "mail-items";
            if (launch.filter === "high-priority") {
              query["facet.mail-priority"] = "high";
            } else if (launch.filter === "needs-reply") {
              query["facet.needs-reply"] = "true";
            } else if (launch.filter === "unclassified") {
              query["facet.category"] = "unclassified";
            }
          }
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "unified-inbox:inbox"),
              query,
            ),
          );
          return;
        }
        case "publishing":
          history.push(
            studioWorkspacePath(studioBasePath, "content-pipeline:publishing"),
          );
          return;
        case "site":
          history.push(
            studioWorkspacePath(studioBasePath, "site-builder:site"),
          );
          return;
        case "traffic":
          history.push(
            studioWorkspacePath(studioBasePath, "analytics:traffic"),
          );
          return;
        case "opportunity-project":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "studio:projects"),
              { opportunity: launch.id },
            ),
          );
          return;
        case "project":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "studio:projects"),
              { value: launch.value },
            ),
          );
          return;
        case "board":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "action-board:board"),
              launch.project ? { project: launch.project } : {},
            ),
          );
          return;
        case "memory":
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "conversation-memory:memory"),
              {
                ...(launch.channel ? { channel: launch.channel } : {}),
                ...(launch.selected ? { selected: launch.selected } : {}),
              },
            ),
          );
          return;
        case "inbox-track-action-item":
          // The Board reads these and offers the card, prefilled.
          history.push(
            workspaceUrlHref(
              studioWorkspacePath(studioBasePath, "action-board:board"),
              {
                trackSource: launch.sourceId,
                trackType: launch.entityType,
                trackId: launch.entityId,
              },
            ),
          );
          return;
        case "inbox-open-entity":
          openWorkspaceEntity(launch.entityType, launch.entityId);
          return;
        case "inbox-capture-note":
          captureInboxAsNote(
            launch.title,
            launch.summary,
            launch.entityType,
            launch.entityId,
          );
          return;
        case "inbox-discuss-in-chat":
          discussInboxInChat(launch.sourceId, launch.itemId, launch.label);
          return;
        case "ask-in-chat":
          askInChat(launch.question);
      }
    },
    [
      askInChat,
      captureInboxAsNote,
      studioBasePath,
      discussInboxInChat,
      openWorkspaceEntity,
      routeSearch,
      history,
    ],
  );

  const selectEntityType = useCallback(
    (nextEntityType: string): void => {
      history.push(studioCollectionPath(studioBasePath, nextEntityType));
      // A long rail can put its last groups below the document fold. Treat a
      // rail selection like page navigation instead of retaining that offset
      // and making the destination appear blank or partially missing.
      window.scrollTo({ top: 0, left: 0 });
    },
    [studioBasePath, history],
  );

  const changeEntityPage = useCallback(
    (offset: number): void => {
      if (!listingType) return;
      history.push(
        `${studioCollectionPath(studioBasePath, listingType)}${collectionSearch({ ...entityCollectionQuery, offset })}`,
      );
      window.scrollTo({ top: 0, left: 0 });
    },
    [listingType, entityCollectionQuery, studioBasePath, history],
  );

  const selectWorkspace = useCallback(
    (workspaceId: string, query: StudioWorkspaceQuery = {}): void => {
      history.push(
        workspaceId === STUDIO_CHAT_WORKSPACE_ID
          ? studioChatWorkspacePath(
              studioBasePath,
              typeof query["session"] === "string"
                ? query["session"]
                : undefined,
            )
          : workspaceUrlHref(
              studioWorkspacePath(studioBasePath, workspaceId),
              query,
            ),
      );
      window.scrollTo({ top: 0, left: 0 });
    },
    [studioBasePath, history],
  );

  const selectFolder = useCallback(
    (prefix: EntityIdPath | null): void => {
      if (!listingType) return;
      history.push(
        `${studioCollectionPath(studioBasePath, listingType)}${collectionSearch({ ...entityCollectionQuery, prefix, offset: 0 })}`,
      );
      window.scrollTo({ top: 0, left: 0 });
    },
    [listingType, studioBasePath, entityCollectionQuery, history],
  );

  const startCreate = useCallback(
    (starter?: string): void => {
      if (!schema || !entityType || activeCapabilities?.canCreate !== true)
        return;
      const params = new URLSearchParams(
        collectionSearch(entityCollectionQuery),
      );
      params.set("mode", "create");
      if (starter !== undefined) params.set("starter", starter);
      history.push(
        `${studioCollectionPath(studioBasePath, entityType)}?${params.toString()}`,
        {
          studioCollectionPath: `${studioCollectionPath(studioBasePath, entityType)}${collectionSearch(entityCollectionQuery)}`,
        },
      );
      setFieldAssistState({ kind: "idle" });
    },
    [
      activeCapabilities,
      schema,
      entityType,
      entityCollectionQuery,
      studioBasePath,
      history,
    ],
  );

  const backToList = useCallback((): void => {
    if (groupReturnPath) {
      if (history.canGoBack()) history.back();
      else history.replace(groupReturnPath);
      return;
    }
    if (!listingType) return;
    const collectionPath = `${studioCollectionPath(studioBasePath, listingType)}${collectionSearch(entityCollectionQuery)}`;
    const historyState: unknown = history.location.state;
    if (
      typeof historyState === "object" &&
      historyState !== null &&
      "studioCollectionPath" in historyState &&
      historyState.studioCollectionPath === collectionPath &&
      history.canGoBack()
    ) {
      history.back();
      return;
    }
    history.replace(collectionPath);
  }, [
    studioBasePath,
    listingType,
    entityCollectionQuery,
    history,
    groupReturnPath,
  ]);
  const changeWorkspaceQuery = useCallback(
    (
      workspaceId: string,
      query: StudioWorkspaceQuery,
      canonicalUrlQuery?: StudioWorkspaceQuery,
    ): void => {
      const workspace = workspaces.find((entry) => entry.id === workspaceId);
      // A tab can replace its entire provider query. The surrounding project's
      // identity is not a provider filter and must survive that replacement.
      if (workspace?.opens?.projectCalendar) {
        const scope = initialWorkspaceUrlQuery(workspace, routeSearch)[
          "projectScope"
        ];
        if (scope !== undefined) {
          query = { ...query, projectScope: scope };
          if (canonicalUrlQuery)
            canonicalUrlQuery = { ...canonicalUrlQuery, projectScope: scope };
        }
      }
      // An explicit change in the provider's own project picker leaves the
      // Library binding. Card and owner changes must keep it intact.
      if (
        workspace?.lifecycle?.libraryViews?.projectBoard &&
        query["projectKey"] !== undefined &&
        query["project"] !== new URLSearchParams(routeSearch).get("project")
      ) {
        query = { ...query, projectKey: undefined, projectScope: undefined };
        if (canonicalUrlQuery)
          canonicalUrlQuery = {
            ...canonicalUrlQuery,
            projectKey: undefined,
            projectScope: undefined,
          };
      }
      // Back from an entry leads to where it was opened, not to the list its
      // page happens to have.
      const { opens } = workspace ?? {};
      const state: unknown = history.location.state;
      if (
        opens &&
        query[opens.queryKey] === undefined &&
        new URLSearchParams(routeSearch).has(opens.queryKey) &&
        isRecord(state) &&
        typeof state["studioCollectionPath"] === "string"
      ) {
        history.push(state["studioCollectionPath"]);
        return;
      }
      let urlSearch = workspace?.urlQuery === true ? routeSearch : undefined;
      if (workspace?.urlQuery === true && canonicalUrlQuery !== undefined) {
        const pathname = studioWorkspacePath(studioBasePath, workspaceId);
        urlSearch = workspaceUrlSearch(canonicalUrlQuery);
        const navigate =
          workspaceId === "unified-inbox:inbox"
            ? navigateInboxQuery
            : replaceWorkspaceUrlQuery;
        navigate(
          history,
          pathname,
          canonicalUrlQuery,
          window.location.pathname,
        );
      }
      setWorkspaceQueries((current) => ({
        ...current,
        [workspaceId]: {
          query,
          ...(urlSearch !== undefined ? { urlSearch } : {}),
        },
      }));
    },
    [studioBasePath, routeSearch, history, workspaces],
  );
  return {
    openWorkspaceEntity,
    captureInboxAsNote,
    discussInboxInChat,
    openWorkspaceLaunch,
    selectEntityType,
    changeEntityPage,
    selectWorkspace,
    selectFolder,
    startCreate,
    backToList,
    changeWorkspaceQuery,
  };
}
