/** @jsxImportSource react */
import type { RouterHistory } from "@tanstack/react-router";
import { lazy, Suspense, type ReactElement } from "react";
import {
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_APPEARANCE_RENDERER,
  STUDIO_CAPABILITIES_RENDERER,
  STUDIO_CONNECTIONS_RENDERER,
  STUDIO_MODELS_RENDERER,
  STUDIO_PUBLISHED_RENDERER,
  STUDIO_SHARED_RENDERER,
} from "../../src/account-workspace";
import { STUDIO_CLEANUP_WORKSPACE_ID } from "../../src/cleanup-contract";
import { STUDIO_SECTION_RENDERER } from "../../src/section-pages";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { AccountBootstrap } from "./account/account-view";
import { parseDriveConnect } from "./account/drive-connect";
import type {
  EntityTypeInfo,
  StudioNavigation,
  StudioWorkspaceInfo,
} from "./api";
import { StudioPrivateWorkspaceView } from "./app-view";
import type { LibraryNavigation } from "./grouping-url-query";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { NoteDraftContext, type StudioNoteDrafts } from "./studio-note-drafts";
import { principalRole } from "./studio-principal";
import { workspaceRailBadges } from "./studio-app-model";
import type { NavigationProps } from "./studio-navigation-model";
import { StudioStatus } from "./studio-status";
import { loadStudioWorkspace } from "./studio-workspace-load";
import type { SelectWorkspace } from "./use-studio-navigation-actions";

const LazyAccountApp = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./account/account-view");
    return { default: module.AccountApp };
  }),
);

const LazyPublishedShelf = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./shared-with-me/published-shelf");
    return { default: module.PublishedShelf };
  }),
);
const LazySharedRecords = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./shared-with-me/shared-records");
    return { default: module.SharedRecords };
  }),
);
const LazySection = lazy(() => import("./studio-section-page"));
const LazyCleanup = lazy(() => import("./studio-cleanup"));
const LazyConnections = lazy(() => import("./studio-connections"));
const LazyModels = lazy(() => import("./studio-models"));
const LazyAppearance = lazy(() => import("./studio-appearance"));
const LazyCapabilities = lazy(() => import("./studio-capabilities"));
const LazyProjects = lazy(() =>
  loadStudioWorkspace(() => import("./project-home")),
);

function accountBootstrap(
  routePath: string,
  studioPath: string,
  rawSearch: string,
  workspaces: readonly StudioWorkspaceInfo[],
): AccountBootstrap {
  const root = document.querySelector("[data-studio-root]");
  const displayName =
    root?.getAttribute("data-studio-principal-name") ?? "Your account";
  const role = principalRole();
  const mcpUrl = root?.getAttribute("data-studio-mcp-url") ?? undefined;
  const davUrl = root?.getAttribute("data-studio-dav-url") ?? undefined;
  const search = new URLSearchParams(rawSearch);
  const initialSection = search.get("section") ?? undefined;
  const connect = parseDriveConnect(rawSearch);
  // Plugins' workspaces placed on the Account, and the query the opened one reads.
  const sections = workspaces
    .filter((workspace) => workspace.section === "account")
    .map(({ id, pluginId, label }) => ({ id, pluginId, label }));
  search.delete("section");
  const sectionQuery = Object.fromEntries(search);
  return {
    displayName,
    role,
    brandName: root?.getAttribute("data-studio-brand-name") ?? "Brain",
    routePath,
    studioPath,
    ...(mcpUrl ? { mcpUrl } : {}),
    ...(davUrl ? { davUrl } : {}),
    ...(initialSection ? { initialSection } : {}),
    ...(connect ? { connect } : {}),
    ...(sections.length ? { sections, sectionQuery } : {}),
  };
}

/** Which page of Studio's own a workspace is, where the host draws it. */
export interface StudioPrivatePage {
  activeWorkspace: StudioWorkspaceInfo;
  activeAccount: boolean;
  connections: boolean;
  capabilities: boolean;
  models: boolean;
  appearance: boolean;
  shared: boolean;
  projects: boolean;
  cleanup: boolean;
  section: boolean;
  publishedType: string | undefined;
}

export function studioPrivatePage(
  activeWorkspace: StudioWorkspaceInfo | undefined,
  activeAccount: boolean,
): StudioPrivatePage | null {
  const connections =
    activeWorkspace?.rendererName === STUDIO_CONNECTIONS_RENDERER;
  const capabilities =
    activeWorkspace?.rendererName === STUDIO_CAPABILITIES_RENDERER;
  const models = activeWorkspace?.rendererName === STUDIO_MODELS_RENDERER;
  const appearance =
    activeWorkspace?.rendererName === STUDIO_APPEARANCE_RENDERER;
  const shared = activeWorkspace?.rendererName === STUDIO_SHARED_RENDERER;
  const projects = activeWorkspace?.rendererName === "StudioProjects";
  const cleanup = activeWorkspace?.id === STUDIO_CLEANUP_WORKSPACE_ID;
  const section = activeWorkspace?.rendererName === STUDIO_SECTION_RENDERER;
  const publishedType =
    activeWorkspace?.rendererName === STUDIO_PUBLISHED_RENDERER
      ? activeWorkspace.entityTypes[0]
      : undefined;
  if (
    (activeAccount ||
      projects ||
      cleanup ||
      section ||
      shared ||
      publishedType ||
      connections ||
      capabilities ||
      models ||
      appearance) &&
    activeWorkspace
  ) {
    return {
      activeWorkspace,
      activeAccount,
      connections,
      capabilities,
      models,
      appearance,
      shared,
      projects,
      cleanup,
      section,
      publishedType,
    };
  }
  return null;
}

/** The account, the projects and the other pages the host draws itself. */
export function StudioPrivatePageView(props: {
  page: StudioPrivatePage;
  history: RouterHistory;
  studioBasePath: string;
  routeSearch: string;
  routeState: object;
  libraryNavigation: LibraryNavigation;
  navigation: StudioNavigation | undefined;
  types: EntityTypeInfo[];
  workspaces: StudioWorkspaceInfo[];
  selectEntityType: (entityType: string) => void;
  selectWorkspace: SelectWorkspace;
  notes: StudioNoteDrafts;
  askChatPath: string | undefined;
  chatDraftStore: StudioChatDraftStore;
}): ReactElement {
  const {
    history,
    studioBasePath,
    routeSearch,
    routeState,
    libraryNavigation,
    navigation,
    types,
    workspaces,
    selectEntityType,
    selectWorkspace,
    notes,
    askChatPath,
    chatDraftStore,
  } = props;
  const {
    activeWorkspace,
    activeAccount,
    connections,
    capabilities,
    models,
    appearance,
    shared,
    projects,
    cleanup,
    section,
    publishedType,
  } = props.page;
  const accountPath = studioWorkspacePath(
    studioBasePath,
    STUDIO_ACCOUNT_WORKSPACE_ID,
  );
  const menu: NavigationProps = {
    ...libraryNavigation,
    types,
    workspaces,
    workspaceBadges: workspaceRailBadges(workspaces),
    active: null,
    activeWorkspace: activeWorkspace.id,
    onSelect: selectEntityType,
    onSelectWorkspace: selectWorkspace,
  };
  return (
    <StudioPrivateWorkspaceView label={activeWorkspace.label} navigation={menu}>
      <Suspense
        fallback={
          <StudioStatus placement="page" tone="busy">
            {activeAccount
              ? "Loading your account…"
              : `Loading ${activeWorkspace.label}…`}
          </StudioStatus>
        }
      >
        {projects && navigation ? (
          <NoteDraftContext.Provider value={notes}>
            <LazyProjects
              chat={
                askChatPath
                  ? { apiPath: askChatPath, draftStore: chatDraftStore }
                  : undefined
              }
              navigation={navigation}
              search={routeSearch}
              navigate={(href) => history.push(href)}
            />
          </NoteDraftContext.Provider>
        ) : publishedType ? (
          <LazyPublishedShelf
            key={publishedType}
            entityType={publishedType}
            label={activeWorkspace.label}
          />
        ) : section ? (
          <LazySection
            key={activeWorkspace.id}
            workspace={activeWorkspace}
            navigation={menu}
            onNavigate={(href) => history.push(href)}
          />
        ) : cleanup ? (
          <LazyCleanup basePath={studioBasePath} />
        ) : shared ? (
          <LazySharedRecords />
        ) : appearance ? (
          <LazyAppearance />
        ) : models ? (
          <LazyModels types={activeWorkspace.connections ?? []} />
        ) : capabilities ? (
          <LazyCapabilities types={activeWorkspace.capabilities ?? []} />
        ) : connections ? (
          <LazyConnections
            types={activeWorkspace.connections ?? []}
            search={routeSearch}
          />
        ) : (
          <LazyAccountApp
            onSectionChange={(section, fromIndex) => {
              if (section) {
                history.push(
                  `${accountPath}?section=${encodeURIComponent(section)}`,
                  {
                    accountIndex: fromIndex,
                  },
                );
              } else if (
                "accountIndex" in routeState &&
                routeState.accountIndex &&
                history.canGoBack()
              )
                history.back();
              else history.replace(accountPath);
            }}
            bootstrap={accountBootstrap(
              accountPath,
              studioBasePath,
              routeSearch,
              workspaces,
            )}
          />
        )}
      </Suspense>
    </StudioPrivateWorkspaceView>
  );
}
