/** @jsxImportSource react */
import { loadStudioWorkspace } from "./studio-workspace-load";
import { readPreferredBodyMode } from "./studio-body-view";
import { noteAudiences } from "./studio-home-model";
import { useDraftRecovery } from "./use-draft-recovery";
import { useRefineOutcome } from "./studio-refine";
import { groupingQuery, groupingReturnTarget } from "./grouping-url-query";
import { studioPrincipalId } from "./ui-utils";
import { useQueryClient } from "@tanstack/react-query";
import {
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { studioCollectionPath, studioCreatePath } from "../../src/studio-paths";
import type { StudioCollectionQuery } from "../../src/collection-query";
import {
  STUDIO_CHAT_WORKSPACE_RENDERER,
  studioRoomPath,
} from "../../src/chat-workspace";
import { createStudioCreatePrefillState } from "../../src/create-prefill-contract";
import { STUDIO_OVERVIEW_WORKSPACE_ID } from "../../src/overview-constants";
import { StudioHomeView } from "./studio-home";
import { NoteDraftContext } from "./studio-note-drafts";
import {
  StudioAppStatus,
  StudioAppView,
  type MobileEditorPane,
} from "./app-view";
import type { BodyMode } from "./body-editor";
import { useFieldAssist } from "./use-field-assist";
import { useLiveEntry, useLiveStudio } from "./use-live-studio";
import {
  editorWorkflowReducer,
  hasUnsavedEditorChanges,
  initialEditorWorkflowState,
} from "./editor-workflow";
import { useStudioApi } from "./studio-api-context";
import {
  readStudioChatHandoffState,
  readStudioChatQuestionState,
} from "../../src/chat-handoff-contract";
import { readErrorMessage } from "./read-error";
import { useGroupingSuggestions } from "./use-grouping-suggestions";
import { collectionSearch } from "./collection-url-query";
import { useStudioData, type WorkspaceQueryState } from "./use-studio-data";
import { useStudioNavigationActions } from "./use-studio-navigation-actions";
import { useEntityOpener, withdraw } from "./use-entity-opener";
import { useEditorActions } from "./use-editor-actions";
import { useStudioRouteEffects } from "./use-studio-route-effects";
import { useWorkspaceActions } from "./use-workspace-actions";
import { studioLibraryNavigation } from "./library-navigation";
import { StudioGroupingPage, StudioMediaPage } from "./studio-library-pages";
import { useAskInChat } from "./use-ask-in-chat";
import { useStudioRoute } from "./use-studio-route";
import { LazyStudioChatWorkspace } from "./studio-chat-loader";
import type { ChatPagePlace } from "./chat-page";
import { StudioChatLeaveDialog } from "./studio-chat-leave-dialog";
import {
  studioChatMessageId,
  studioChatRoomId,
  studioChatSessionId,
} from "./studio-chat-routing";
import { noPublic, principalRole } from "./studio-principal";
import {
  studioPrivatePage,
  StudioPrivatePageView,
} from "./studio-private-pages";
import { StudioAppPalette } from "./studio-app-palette";
import { StudioNoticeProvider } from "./studio-notices";
import { unsavedForm, useUnsavedWork } from "./use-unsaved-work";
import { useAskBeside, useAskTriggers } from "./use-ask-beside";
import { useStudioRedirects } from "./use-studio-redirects";
import { useWantedAction } from "./use-wanted-action";
import { useRecentEntries } from "./use-recent-entries";

// Keep CodeMirror and its language support off Home and Library.
const StudioEditorPane = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./studio-editor-pane");
    return { default: module.StudioEditorPane };
  }),
);

const StudioLibraryPane = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./studio-library-pane");
    return { default: module.StudioLibraryPane };
  }),
);

const StudioWorkspacePane = lazy(() =>
  loadStudioWorkspace(async () => {
    const module = await import("./studio-workspace-pane");
    return { default: module.StudioWorkspacePane };
  }),
);

const panes = { StudioEditorPane, StudioLibraryPane, StudioWorkspacePane };

export function App(): ReactElement {
  return (
    <StudioNoticeProvider>
      <StudioApp />
    </StudioNoticeProvider>
  );
}

function StudioApp(): ReactElement {
  const {
    router,
    routePathname,
    routeSearch,
    routeState,
    studioBasePath,
    routeTarget,
    createMode,
  } = useStudioRoute();
  const currentStudioPathname = routePathname;
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(
    null,
  );
  const [entityType, setEntityType] = useState<string | null>(null);

  // Renderer-agnostic per-workspace query params (filters, paging). Renderers
  // own their query semantics; the container only stores and forwards them.
  const [workspaceQueries, setWorkspaceQueries] = useState<
    Record<string, WorkspaceQueryState>
  >({});
  const [editor, dispatchEditor] = useReducer(
    editorWorkflowReducer,
    initialEditorWorkflowState,
  );
  const { mode } = editor;
  const wantedAction = useWantedAction(
    routeTarget.kind === "workspace" ? routeTarget.workspaceId : null,
  );
  const hasUnsavedChanges = hasUnsavedEditorChanges(editor);
  const { pendingAsk, questionHandled, askInChat } = useAskInChat(
    router,
    activeWorkspaceId === STUDIO_OVERVIEW_WORKSPACE_ID,
  );
  const {
    notes,
    chatDraftStore,
    chatNavigation,
    setChatNavigation,
    navigationBlocker,
    keepEditing,
  } = useUnsavedWork({ hasUnsavedChanges, routePathname });
  // An entry opens on the writing, or on its Markdown for someone who chose
  // that: the choice is kept in this browser.
  const [chatPlaces] = useState(() => new Map<string, ChatPagePlace>());
  const [bodyMode, setBodyMode] = useState<BodyMode>(readPreferredBodyMode);
  const [mobilePane, setMobilePane] = useState<MobileEditorPane>("details");
  const preferredMobilePane = useRef<MobileEditorPane | null>(null);
  // The next entry opens on the writing as it was last read; Details is a
  // sheet pulled up when needed, never where an entry opens.
  const selectMobilePane = useCallback((pane: MobileEditorPane): void => {
    if (pane !== "details") preferredMobilePane.current = pane;
    setMobilePane(pane);
  }, []);
  const queryClient = useQueryClient();
  const api = useStudioApi();
  const {
    navigationQuery,
    types,
    groupings,
    activeType,
    collectionType,
    activeCapabilities,
    entityCollectionQuery,
    entityListOffset,
    workspaces,
    activeWorkspace,
    activeAccount,
    activeChat,
    initialUrlWorkspaceQuery,
    workspaceRequestQuery,
    workspaceQuery,
    workspaceData,
    workspaceError,
    agentTargets,
    syncStatus,
    entityListQuery,
    entities,
    entityListTotal,
    schema,
    createPath,
    destinationQuery,
    saveEntityMutation,
    deleteEntityMutation,
    declarativeWorkspaceActionMutation,
    deleting,
    declarativeWorkspaceData,
    storedEntity,
    entryWithdrawn,
  } = useStudioData({
    api,
    // Route effects switch the active pane after render. Never send a new
    // destination's query to the Library or workspace we are leaving.
    entityType:
      routeTarget.kind === "home" ||
      ((routeTarget.kind === "collection" || routeTarget.kind === "entity") &&
        routeTarget.entityType === entityType)
        ? entityType
        : null,
    activeWorkspaceId:
      routeTarget.kind === "workspace" &&
      routeTarget.workspaceId === activeWorkspaceId
        ? activeWorkspaceId
        : null,
    routeSearch,
    workspaceQueries,
    editor,
  });
  useLiveStudio(api, workspaces);
  useLiveEntry(editor, storedEntity, dispatchEditor);
  // Home asks Chat through the brain's chat workspace, when it has one.
  const chatWorkspace = workspaces.find(
    (workspace) => workspace.rendererName === STUDIO_CHAT_WORKSPACE_RENDERER,
  );
  const {
    askOpen,
    setAskOpen,
    askSelection,
    setAskSelection,
    beside,
    setBeside,
    openEntryKey,
    askRoomId,
    requestComment,
    comments,
  } = useAskBeside({ api, editor, routeTarget, routeSearch });
  const somethingOpen = openEntryKey !== null || beside !== null;
  const canMakeNotes = types?.some(
    (type) => type.entityType === "note" && type.capabilities.canCreate,
  );
  const ownPagePath = useStudioRedirects({
    router,
    studioBasePath,
    routeTarget,
    routeSearch,
    askRoomId,
    workspaces,
    activeWorkspace,
  });
  useRecentEntries(editor);
  const askChatPath = chatWorkspace?.chatApiPath;
  // The bar's Ask: about the open entry where it can be asked about,
  // otherwise a new conversation with the brain.
  const askableEntry =
    beside !== null ||
    (editor.mode.kind === "edit" &&
      types?.find((type) => type.entityType === entityType)?.capabilities
        .canRead === true);
  useAskTriggers({
    askChatPath,
    somethingOpen,
    askableEntry,
    setAskOpen,
    askInChat,
  });
  // A confirmed refine is followed to its end wherever the person goes.
  const refineOutcome = useRefineOutcome({ entityType });
  // Unsaved edits are kept in this browser for this person, and offered back.
  const draftRecovery = useDraftRecovery({
    principalId: studioPrincipalId() ?? null,
    entityType,
    editor,
    hasUnsavedChanges,
    fields: schema?.fields ?? [],
    dispatch: dispatchEditor,
  });
  const activeGrouping =
    routeTarget.kind === "grouping"
      ? groupings.find((grouping) => grouping.key === routeTarget.grouping)
      : undefined;
  const groupQuery = useMemo(() => groupingQuery(routeSearch), [routeSearch]);
  const groupReturn =
    routeTarget.kind === "entity"
      ? groupingReturnTarget(routeState, studioBasePath, groupings)
      : null;
  const groupReturnPath = groupReturn?.path;
  const editorGroupings = useMemo(
    () =>
      entityType
        ? groupings.filter((grouping) => grouping.types.includes(entityType))
        : [],
    [groupings, entityType],
  );
  const groupingSuggestions = useGroupingSuggestions(editorGroupings);
  const {
    openEntity,
    loadError,
    setLoadError,
    retryOpen,
    supersedeOpen,
    currentOpenRequest,
    pendingOpenState,
  } = useEntityOpener({
    api,
    queryClient,
    history: router.history,
    studioBasePath,
    routeTarget,
    routePathname,
    routeSearch,
    currentStudioPathname,
    createMode,
    // A kind's own page reads its record. Do not open a second editor en route.
    entityType: ownPagePath ? null : entityType,
    collectionType,
    activeType,
    entityCollectionQuery,
    preferredMobilePane,
    dispatchEditor,
    setMobilePane,
  });

  useEffect(() => {
    if (
      !entryWithdrawn ||
      mode.kind !== "edit" ||
      mode.entity.entityType !== entityType
    )
      return;
    // Close all entry surfaces, including the comment and Ask panels. Never
    // expose the local copy until the same account can open the entry again.
    draftRecovery.flush?.();
    supersedeOpen();
    withdraw(queryClient, entityType, mode.entity.id);
    setAskOpen(false);
    dispatchEditor({ type: "collectionChanged" });
    setLoadError("This entry is no longer available.");
  }, [entryWithdrawn, mode, entityType]);

  useStudioRouteEffects({
    history: router.history,
    studioBasePath,
    routeTarget,
    routePathname,
    routeSearch,
    createMode,
    entityType,
    activeWorkspaceId,
    types,
    groupings,
    workspaces,
    activeType,
    activeWorkspace,
    entityCollectionQuery,
    entityListOffset,
    entityListTotal,
    initialUrlWorkspaceQuery,
    setActiveWorkspaceId,
    setEntityType,
    setLoadError,
    supersedeOpen,
  });

  const {
    openWorkspaceEntity,
    openWorkspaceLaunch,
    selectEntityType,
    changeEntityPage,
    selectWorkspace,
    selectFolder,
    startCreate,
    backToList,
    changeWorkspaceQuery,
  } = useStudioNavigationActions({
    history: router.history,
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
    setWorkspaceQueries,
  });

  const fieldAssist = useFieldAssist({
    api,
    entityType,
    editor,
    capabilities: activeCapabilities,
    dispatchEditor,
  });
  const { save, remove, baselineCommit } = useEditorActions({
    queryClient,
    history: router.history,
    studioBasePath,
    entityType,
    collectionType,
    entityCollectionQuery,
    groupReturnPath,
    activeCapabilities,
    schema,
    editor,
    dispatchEditor,
    createPath,
    syncStatus,
    deleting,
    saveEntityMutation,
    deleteEntityMutation,
    openEntity,
    currentOpenRequest,
    setMobilePane,
  });

  const { performLifecycleStep, performDeclarativeAction } =
    useWorkspaceActions({
      publishable: activeType?.publishRequires !== undefined,
      queryClient,
      workspaces,
      activeWorkspaceId,
      entityType,
      mode,
      declarativeWorkspaceActionMutation,
      openEntity,
    });

  const visibleLoadError =
    loadError ??
    (editor.save.kind === "unread" ? editor.save.message : null) ??
    (navigationQuery.error
      ? readErrorMessage(navigationQuery.error)
      : entityListQuery.error
        ? readErrorMessage(entityListQuery.error)
        : null);

  const retryRead = (): void => {
    setLoadError(null);
    if (navigationQuery.error) void navigationQuery.refetch();
    if (entityListQuery.error) void entityListQuery.refetch();
    if (workspaceQuery.error) void workspaceQuery.refetch();
    // Re-run an unsuccessful open, but never replace an already-open draft.
    if (mode.kind === "browse") retryOpen();
    if (editor.save.kind === "unread")
      openEntity(editor.save.entityId, editor.save.outcome);
  };
  if (entryWithdrawn)
    return (
      <StudioAppStatus message="This entry is no longer available." error />
    );
  if (visibleLoadError && !types) {
    return (
      <StudioAppStatus message={visibleLoadError} error onRetry={retryRead} />
    );
  }
  if (!types) {
    return <StudioAppStatus message="Loading…" />;
  }
  const palette = (
    <StudioAppPalette
      history={router.history}
      studioBasePath={studioBasePath}
      types={types}
      entityType={entityType}
      mode={mode}
      openEntryKey={openEntryKey}
      beside={beside}
      askChatPath={askChatPath}
      setAskOpen={setAskOpen}
      askInChat={askInChat}
    />
  );
  const libraryNavigation = studioLibraryNavigation({
    history: router.history,
    studioBasePath,
    routeTarget,
    groupings,
    activeGrouping: activeGrouping?.key ?? groupReturn?.grouping ?? null,
    mediaCounts: navigationQuery.data?.mediaCounts,
  });
  const privatePage = studioPrivatePage(activeWorkspace, activeAccount);
  if (privatePage) {
    return (
      <>
        {palette}
        <StudioPrivatePageView
          page={privatePage}
          history={router.history}
          studioBasePath={studioBasePath}
          routeSearch={routeSearch}
          routeState={routeState}
          libraryNavigation={libraryNavigation}
          navigation={navigationQuery.data}
          types={types}
          workspaces={workspaces}
          selectEntityType={selectEntityType}
          selectWorkspace={selectWorkspace}
          notes={notes}
          askChatPath={askChatPath}
          chatDraftStore={chatDraftStore}
        />
      </>
    );
  }
  if (activeChat && activeWorkspace) {
    const ask =
      pendingAsk && Reflect.get(routeState, "studioAsk") === pendingAsk.id
        ? pendingAsk
        : null;
    return (
      <>
        {palette}
        <LazyStudioChatWorkspace
          pageHost={{
            places: chatPlaces,
            visit: new URLSearchParams(routeSearch).get("panel"),
            perform: performDeclarativeAction,
            openWorkspaceEntity,
            openWorkspaceLaunch,
            projectGrouping: navigationQuery.data?.projectGrouping,
          }}
          libraryNavigation={libraryNavigation}
          apiPath={activeWorkspace.chatApiPath}
          canSearchEntries={principalRole() !== "public"}
          noteAudiences={noteAudiences(principalRole(), noPublic("note")).map(
            ({ value }) => value,
          )}
          isAdmin={principalRole() === "admin"}
          draftStore={chatDraftStore}
          onNavigationStateChange={setChatNavigation}
          studioBasePath={studioBasePath}
          sessionId={studioChatSessionId(routeSearch)}
          roomId={studioChatRoomId(routeSearch)}
          roomMessageId={studioChatMessageId(routeSearch)}
          types={types}
          workspaces={workspaces}
          handoff={readStudioChatHandoffState(routeState)}
          question={ask?.text ?? readStudioChatQuestionState(routeState)}
          newChat={ask?.newChat === true}
          onQuestionHandled={questionHandled}
          navigate={(href, options) => {
            // Acknowledged internal transitions keep drafts intact; work is not abandoned.
            router.history.push(href, options?.state, {
              ignoreBlocker: options?.preserveWork === true && !unsavedForm(),
            });
          }}
          selectEntityType={selectEntityType}
          selectWorkspace={selectWorkspace}
        />
        {navigationBlocker.status === "blocked" && (
          <StudioChatLeaveDialog
            dirtyCanvas={chatNavigation.dirtyCanvas}
            dirtyForm={!!unsavedForm()}
            onStay={keepEditing}
            onLeave={() => navigationBlocker.proceed()}
          />
        )}
      </>
    );
  }
  if (
    activeWorkspaceId
      ? // Home loads its own data; a workspace waits for its view.
        activeWorkspaceId !== STUDIO_OVERVIEW_WORKSPACE_ID &&
        !workspaceData &&
        !workspaceError
      : entityType && !schema && !visibleLoadError
  ) {
    return <StudioAppStatus message="Loading…" />;
  }
  if (
    !activeGrouping &&
    routeTarget.kind !== "images" &&
    routeTarget.kind !== "documents" &&
    !activeWorkspaceId &&
    (!entityType || (!schema && !visibleLoadError))
  ) {
    return (
      <StudioAppStatus
        message={
          visibleLoadError ??
          "No readable collections are available for this account."
        }
        error={Boolean(visibleLoadError)}
        {...(visibleLoadError
          ? { onHome: () => router.history.push(studioBasePath) }
          : {})}
      />
    );
  }

  return (
    <NoteDraftContext.Provider value={notes}>
      {palette}
      <StudioAppView
        panes={panes}
        {...libraryNavigation}
        mediaView={
          routeTarget.kind === "images" || routeTarget.kind === "documents" ? (
            <StudioMediaPage
              kind={routeTarget.kind}
              history={router.history}
              studioBasePath={studioBasePath}
              routeSearch={routeSearch}
            />
          ) : null
        }
        homeView={
          activeWorkspaceId === STUDIO_OVERVIEW_WORKSPACE_ID ? (
            <StudioHomeView
              role={principalRole()}
              types={types}
              noPublicNotes={noPublic("note")}
              chatApiPath={chatWorkspace?.chatApiPath}
              onNavigate={(href) => router.history.push(href)}
              onAsk={askInChat}
            />
          ) : null
        }
        groupReturnLabel={groupReturn?.label}
        groupingSuggestions={groupingSuggestions}
        groupingView={
          activeGrouping ? (
            <StudioGroupingPage
              grouping={activeGrouping}
              query={groupQuery}
              types={types}
              history={router.history}
              studioBasePath={studioBasePath}
              pendingOpenState={pendingOpenState}
            />
          ) : null
        }
        activeWorkspaceId={activeWorkspaceId}
        wantedAction={wantedAction}
        types={types}
        workspaces={workspaces}
        workspaceError={workspaceError}
        readError={visibleLoadError}
        onRetryRead={retryRead}
        declarativeWorkspaceData={declarativeWorkspaceData}
        workspaceQuery={workspaceRequestQuery}
        pageVersion={
          workspaceQuery.isError ? undefined : workspaceQuery.data?.pageVersion
        }
        workspaceProject={
          workspaceQuery.isError ? undefined : workspaceQuery.data?.project
        }
        entityType={entityType}
        entities={entities}
        refineNotice={refineOutcome.notice}
        onRefineConfirmed={refineOutcome.confirmed}
        folders={entityListQuery.data?.folders ?? []}
        collectionTrail={entityListQuery.data?.trail}
        pageTexts={entityListQuery.data?.pageTexts}
        projectGrouping={navigationQuery.data?.projectGrouping}
        libraryProject={
          entityListQuery.isError ? undefined : entityListQuery.data?.project
        }
        collectionPath={
          collectionType
            ? studioCollectionPath(studioBasePath, collectionType)
            : studioBasePath
        }
        selectFolder={selectFolder}
        creationDestination={{
          data: destinationQuery.data ?? null,
          pending: destinationQuery.isPending,
          error: destinationQuery.error,
        }}
        entityOffset={entityListOffset}
        entityLimit={entityCollectionQuery.limit}
        entityTotal={entityListTotal ?? 0}
        collectionQuery={entityCollectionQuery}
        onCollectionQueryChange={(query: StudioCollectionQuery): void => {
          if (!collectionType) return;
          router.history.push(
            `${studioCollectionPath(studioBasePath, collectionType)}${collectionSearch({ ...query, offset: 0 })}`,
          );
          window.scrollTo({ top: 0, left: 0 });
        }}
        entityListLoading={entityListQuery.isPending}
        schema={schema}
        editor={editor}
        fieldAssist={fieldAssist}
        bodyMode={bodyMode}
        mobilePane={mobilePane}
        syncStatus={syncStatus}
        baselineCommit={baselineCommit}
        agentTargets={agentTargets}
        comments={comments}
        ask={
          askChatPath
            ? {
                chatApiPath: askChatPath,
                draftStore: chatDraftStore,
                open: askOpen,
                setOpen: setAskOpen,
                setBeside,
                selection: askSelection,
                setSelection: setAskSelection,
                ...(askRoomId && { roomId: askRoomId }),
                openInChat: (roomId): void =>
                  router.history.push(studioRoomPath(roomId)),
                ...(canMakeNotes && {
                  makeNote: (note): void =>
                    router.history.push(
                      studioCreatePath(studioBasePath, "note"),
                      createStudioCreatePrefillState(note),
                    ),
                }),
              }
            : undefined
        }
        deleting={deleting}
        hasUnsavedChanges={hasUnsavedChanges}
        navigationBlocked={navigationBlocker.status === "blocked"}
        dispatchEditor={dispatchEditor}
        setBodyMode={setBodyMode}
        setMobilePane={selectMobilePane}
        backToList={backToList}
        selectEntityType={selectEntityType}
        selectWorkspace={selectWorkspace}
        changeEntityPage={changeEntityPage}
        openWorkspaceEntity={(type, id, threadId) => {
          requestComment(type, id, threadId);
          openWorkspaceEntity(type, id, threadId);
        }}
        openWorkspaceLaunch={openWorkspaceLaunch}
        performLifecycleStep={performLifecycleStep}
        performDeclarativeAction={performDeclarativeAction}
        onWorkspaceQueryChange={changeWorkspaceQuery}
        startCreate={startCreate}
        openEntity={(id, type) => openEntity(id, undefined, type)}
        save={save}
        remove={remove}
        onNavigationReset={keepEditing}
        draftRecovery={draftRecovery}
        onNavigationProceed={() => {
          // Discarding the edits to leave discards their kept copy too.
          if (hasUnsavedChanges) draftRecovery.forget();
          navigationBlocker.proceed?.();
        }}
      />
    </NoteDraftContext.Provider>
  );
}
