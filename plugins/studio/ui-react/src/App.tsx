/** @jsxImportSource react */
import { TAKE_PRIMARY_STEP_EVENT } from "./lifecycle-actions";
import { noteRecentEntry } from "./recent-entries";
import { displayTitleFrom } from "@brains/utils/string-utils";
import { OPEN_STUDIO_ASK_EVENT } from "./palette-events";
import { dismissStudioPicker } from "./studio-picker-back";
import { applyClimateChoice } from "./studio-climate";
import { setStudioCanAsk } from "./studio-ask-availability";
import { readPreferredBodyMode } from "./studio-body-view";
import { parseDriveConnect } from "./account/drive-connect";
import { noteAudiences } from "./studio-home-model";
import { useDraftRecovery } from "./use-draft-recovery";
import type { StudioWorkspaceInfo } from "./api";
import type { StudioChatWorkspaceProps } from "./studio-chat-workspace";
import type { AccountBootstrap } from "./account/account-view";
import { StudioStatus } from "./studio-status";
import { StudioGroupingView } from "./studio-groupings";
import { StudioDocumentsView } from "./studio-documents-view";
import { StudioImagesView } from "./studio-images-view";
import { useRefineOutcome } from "./studio-refine";
import {
  groupingQuery,
  groupingSearch,
  groupingReturnTarget,
  type LibraryNavigation,
} from "./grouping-url-query";
import {
  loadStudioWorkspace,
  StudioWorkspaceLoadRecovery,
} from "./studio-workspace-load";
import { ConfirmDialog } from "@brains/app-ui-react";
import { STUDIO_CLEANUP_WORKSPACE_ID } from "../../src/cleanup-contract";
import { studioPrincipalId } from "./ui-utils";
import {
  StudioChatDraftStore,
  shouldBlockChatNavigation,
  type StudioChatNavigationState,
} from "./studio-chat-drafts";
import type { AuthAccountRole } from "@brains/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useBlocker, useRouter, useRouterState } from "@tanstack/react-router";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
} from "react";
import {
  studioCollectionPath,
  studioGroupingPath,
  studioDocumentsPath,
  studioImagesPath,
  studioEntityPath,
  studioWorkspacePath,
  studioCreatePath,
  parseStudioPath,
} from "../../src/studio-paths";
import type { StudioCollectionQuery } from "../../src/collection-query";
import {
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_CONNECTIONS_RENDERER,
  STUDIO_SHARED_RENDERER,
  STUDIO_PUBLISHED_RENDERER,
  STUDIO_CAPABILITIES_RENDERER,
  STUDIO_APPEARANCE_RENDERER,
  STUDIO_MODELS_RENDERER,
} from "../../src/account-workspace";

import {
  STUDIO_CHAT_ROUTE_PATH,
  STUDIO_CHAT_WORKSPACE_ID,
  STUDIO_CHAT_WORKSPACE_RENDERER,
  studioRoomPath,
} from "../../src/chat-workspace";
import { createStudioCreatePrefillState } from "../../src/create-prefill-contract";
import { STUDIO_OVERVIEW_WORKSPACE_ID } from "../../src/overview-constants";
import { StudioHomeView } from "./studio-home";
import { NoteDraftContext, StudioNoteDrafts } from "./studio-note-drafts";
import {
  StudioPrivateWorkspaceView,
  StudioAppStatus,
  StudioAppView,
  type MobileEditorPane,
} from "./app-view";
import type { BodyMode } from "./body-editor";
import { getStudioRouterBasePath } from "./studio-router";
import { type FieldAssistState } from "./entity-fields";
import type { AskSelection } from "./ask-panel-model";
import type { OpenPage, OpenRecord } from "./app-view-props";
import { useLiveEntry, useLiveStudio } from "./use-live-studio";
import type { CommentPassage } from "@brains/contracts";
import { useStudioComments } from "./use-entry-comments";
import { StudioPalette } from "./studio-palette";
import type { PaletteCommand } from "./palette-model";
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

import { ownPageHref } from "./own-page";
import { useEntityOpener } from "./use-entity-opener";

import { useEditorActions } from "./use-editor-actions";

import { useStudioRouteEffects } from "./use-studio-route-effects";

import { useWorkspaceActions } from "./use-workspace-actions";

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
const LazyCleanup = lazy(() => import("./studio-cleanup"));
const LazyConnections = lazy(() => import("./studio-connections"));
const LazyModels = lazy(() => import("./studio-models"));
const LazyAppearance = lazy(() => import("./studio-appearance"));
const LazyCapabilities = lazy(() => import("./studio-capabilities"));
const LazyProjects = lazy(() =>
  loadStudioWorkspace(() => import("./project-home")),
);
// Start the session reads as soon as the chunk arrives. A second Suspense
// reveal after navigation can hold back mounting Chat for another 300ms.
function LazyStudioChatWorkspace(
  props: StudioChatWorkspaceProps,
): ReactElement {
  const [Chat, setChat] = useState<ComponentType<StudioChatWorkspaceProps>>();
  useEffect(() => {
    let active = true;
    void loadStudioWorkspace<StudioChatWorkspaceProps>(
      async () => {
        const module = await import("./studio-chat-workspace");
        return { default: module.StudioChatWorkspace };
      },
      () => (
        <StudioAppStatus message="Chat could not open.">
          <StudioWorkspaceLoadRecovery />
        </StudioAppStatus>
      ),
    ).then((loaded) => {
      if (active) setChat(() => loaded.default);
    });
    return (): void => {
      active = false;
    };
  }, []);
  return Chat ? (
    <Chat {...props} />
  ) : (
    <StudioAppStatus message="Opening Chat…" />
  );
}

export function studioChatSessionId(rawSearch: string): string | null {
  const value = new URLSearchParams(rawSearch).get("session")?.trim();
  return value && value.length <= 256 ? value : null;
}

/** The room Chat has open, which takes the place of a conversation. */
export function studioChatRoomId(rawSearch: string): string | null {
  const value = new URLSearchParams(rawSearch).get("room")?.trim();
  return value && value.length <= 500 ? value : null;
}

/** The message a link into a room points at. */
export function studioChatMessageId(rawSearch: string): string | undefined {
  const value = new URLSearchParams(rawSearch).get("message")?.trim();
  return value && value.length <= 500 ? value : undefined;
}

const ACCOUNT_ROLES: readonly AuthAccountRole[] = [
  "public",
  "trusted",
  "admin",
];

function principalRole(): AuthAccountRole {
  const role = document
    .querySelector("[data-studio-root]")
    ?.getAttribute("data-studio-principal-role");
  return ACCOUNT_ROLES.find((candidate) => candidate === role) ?? "public";
}

/** Whether this person may not make a new entry of a type public. */
function noPublic(entityType: "note" | "document"): boolean {
  return Boolean(
    document
      .querySelector("[data-studio-root]")
      ?.getAttribute("data-studio-no-public")
      ?.split(" ")
      .includes(entityType),
  );
}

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

export function App(): ReactElement {
  const router = useRouter();
  const routePathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const routeSearch = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const routeState = useRouterState({
    select: (state) => state.location.state,
  });
  const studioBasePath = getStudioRouterBasePath();
  const routeTarget = useMemo(
    () =>
      routePathname === STUDIO_CHAT_ROUTE_PATH
        ? ({
            kind: "workspace",
            workspaceId: STUDIO_CHAT_WORKSPACE_ID,
          } as const)
        : parseStudioPath(routePathname, studioBasePath),
    [routePathname, studioBasePath],
  );
  const createMode = useMemo(
    () =>
      routeTarget.kind === "collection" &&
      new URLSearchParams(routeSearch).get("mode") === "create",
    [routeSearch, routeTarget],
  );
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
  const hasUnsavedChanges = hasUnsavedEditorChanges(editor);
  const [notes] = useState(
    () =>
      new StudioNoteDrafts(
        typeof document !== "undefined" &&
          document.querySelector(
            '[data-studio-root][data-studio-note-visibility="shared"]',
          )
          ? "shared"
          : "public",
      ),
  );
  const hasNotes = useSyncExternalStore(
    notes.subscribe,
    notes.hasDrafts,
    notes.hasDrafts,
  );
  const [chatDraftStore] = useState(() => new StudioChatDraftStore());
  // Only a one-use ticket enters history, never the user's question. A blocked
  // navigation must not edit the destination's composer.
  const [pendingAsk, setPendingAsk] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const askInChat = useCallback(
    (text: string): void => {
      const id = crypto.randomUUID();
      setPendingAsk({ id, text });
      router.history.push(STUDIO_CHAT_ROUTE_PATH, { studioAsk: id });
    },
    [router],
  );
  const hasChatDrafts = useSyncExternalStore(
    chatDraftStore.subscribe,
    chatDraftStore.hasDrafts,
    chatDraftStore.hasDrafts,
  );
  const [chatNavigation, setChatNavigation] =
    useState<StudioChatNavigationState>({ hasDraft: false, busy: false });
  // The store also covers parked drafts. The workspace additionally reports
  // unsaved canvas edits and failed uploads that aren't in the store.
  const chatWork = {
    ...chatNavigation,
    hasDraft: hasChatDrafts || chatNavigation.hasDraft,
  };
  // Read at navigation time: in-place forms own their values, not the router.
  const unsavedForm = (): HTMLFormElement | null =>
    document.querySelector(
      "[data-studio-shell] form[data-action-form][data-unsaved]",
    );
  // Closing a picker isn't leaving. A submitted edit isn't discardable:
  // stay on the card for its receipt, including a refusal or a lost reply.
  useBlocker({
    shouldBlockFn: ({ action }) =>
      (action === "BACK" && dismissStudioPicker()) ||
      unsavedForm()?.inert === true,
    enableBeforeUnload: false,
  });
  const navigationBlocker = useBlocker({
    shouldBlockFn: ({ next }) =>
      hasUnsavedChanges ||
      !!unsavedForm() ||
      (routePathname === STUDIO_CHAT_ROUTE_PATH &&
        shouldBlockChatNavigation(chatWork, next.pathname)),
    enableBeforeUnload: () =>
      hasUnsavedChanges ||
      chatWork.hasDraft ||
      hasNotes ||
      chatWork.busy ||
      !!unsavedForm(),
    withResolver: true,
  });
  const [fieldAssistState, setFieldAssistState] = useState<FieldAssistState>({
    kind: "idle",
  });
  // An entry opens on the writing, or on its Markdown for someone who chose
  // that: the choice is kept in this browser.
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
  // Ask beside the open entry: whether it is open, and the passage it is about.
  const [askOpen, setAskOpen] = useState(false);
  const [askSelection, setAskSelection] = useState<AskSelection | null>(null);
  const openEntryKey =
    editor.mode.kind === "edit"
      ? `${editor.mode.entity.entityType}:${editor.mode.entity.id}`
      : null;
  // What is open on any other page, such as a card on the Board.
  // With nothing open there, the page itself when the brain can read it.
  const [beside, setBeside] = useState<OpenRecord | OpenPage | null>(null);
  const somethingOpen = openEntryKey !== null || beside !== null;
  useEffect(() => {
    setAskSelection(null);
  }, [openEntryKey]);
  const askRoomId =
    routeTarget.kind === "entity" ? studioChatRoomId(routeSearch) : null;
  useEffect(() => {
    if (askRoomId) setAskOpen(true);
  }, [openEntryKey, askRoomId]);
  // Comments beside the open entry. One panel beside it at a time: opening
  // either puts the other away.
  const commentedType =
    editor.mode.kind === "edit" ? editor.mode.entity.entityType : null;
  const commentedId =
    editor.mode.kind === "edit" ? editor.mode.entity.id : null;
  const commentedEntry = useMemo(
    () =>
      commentedType !== null && commentedId !== null
        ? { entityType: commentedType, entityId: commentedId }
        : null,
    [commentedType, commentedId],
  );
  const entryComments = useStudioComments(api, commentedEntry);
  const closeComments = entryComments?.setOpen;
  useEffect(() => {
    if (askOpen) closeComments?.(false);
  }, [askOpen, closeComments]);
  const comments = useMemo(
    () =>
      entryComments && {
        ...entryComments,
        setOpen: (open: boolean): void => {
          if (open) setAskOpen(false);
          entryComments.setOpen(open);
        },
        begin: (passage: CommentPassage): void => {
          setAskOpen(false);
          entryComments.begin(passage);
        },
      },
    [entryComments],
  );
  const canMakeNotes = types?.some(
    (type) => type.entityType === "note" && type.capabilities.canCreate,
  );
  // A workspace placed on the Account opens as its section there, keeping
  // the query it was opened with.
  const placedOnAccount =
    activeWorkspace?.section === "account" ? activeWorkspace.id : null;
  useEffect(() => {
    if (!placedOnAccount) return;
    const search = new URLSearchParams(routeSearch);
    search.set("section", placedOnAccount);
    router.history.replace(
      `${studioWorkspacePath(studioBasePath, STUDIO_ACCOUNT_WORKSPACE_ID)}?${search.toString()}`,
    );
  }, [placedOnAccount, routeSearch, router, studioBasePath]);
  const ownPagePath =
    askRoomId === null
      ? ownPageHref(workspaces, routeTarget, routeSearch, studioBasePath)
      : null;
  useEffect(() => {
    if (ownPagePath !== null)
      router.history.replace(ownPagePath, router.history.location.state);
  }, [ownPagePath, router]);
  // What is opened is remembered in this browser, for the palette's Recent.
  const notedEntry = useRef<string | null>(null);
  useEffect(() => {
    if (editor.mode.kind !== "edit") return;
    const { entity } = editor.mode;
    const key = `${entity.entityType}:${entity.id}`;
    if (notedEntry.current === key) return;
    notedEntry.current = key;
    noteRecentEntry({
      key,
      title: displayTitleFrom(entity.frontmatter) ?? entity.id,
      sub:
        types?.find((type) => type.entityType === entity.entityType)
          ?.singularLabel ?? entity.entityType,
      href: studioEntityPath(studioBasePath, entity.entityType, entity.id),
    });
  }, [editor.mode, types, studioBasePath]);
  const askChatPath = chatWorkspace?.chatApiPath;
  useEffect(() => {
    if (!askChatPath || !somethingOpen) return;
    const toggle = (event: KeyboardEvent): void => {
      if (
        event.key.toLowerCase() !== "j" ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      setAskOpen((open) => !open);
    };
    window.addEventListener("keydown", toggle);
    return (): void => window.removeEventListener("keydown", toggle);
  }, [askChatPath, somethingOpen]);
  // The bar's Ask: about the open entry where it can be asked about,
  // otherwise a new conversation with the brain.
  const askableEntry =
    beside !== null ||
    (editor.mode.kind === "edit" &&
      types?.find((type) => type.entityType === entityType)?.capabilities
        .canRead === true);
  useEffect(() => {
    setStudioCanAsk(askChatPath !== undefined);
  }, [askChatPath]);
  useEffect(() => {
    if (!askChatPath) return;
    const ask = (): void => {
      if (askableEntry) setAskOpen(true);
      // Unlike the Chat tab, Ask opens the composer, even without a prompt.
      else askInChat("");
    };
    window.addEventListener(OPEN_STUDIO_ASK_EVENT, ask);
    return (): void => window.removeEventListener(OPEN_STUDIO_ASK_EVENT, ask);
  }, [askChatPath, askableEntry, askInChat]);
  // A confirmed refine is followed to its end wherever the person goes.
  const refineOutcome = useRefineOutcome({ entityType, entities });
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
    setFieldAssistState,
  });

  useStudioRouteEffects({
    history: router.history,
    studioBasePath,
    routeTarget,
    routePathname,
    routeSearch,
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
    setFieldAssistState,
    setWorkspaceQueries,
  });

  const { runFieldAssist, applyFieldAssist, save, remove, baselineCommit } =
    useEditorActions({
      api,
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
      setFieldAssistState,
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
  };
  if (visibleLoadError && !types) {
    return (
      <StudioAppStatus message={visibleLoadError} error onRetry={retryRead} />
    );
  }
  if (!types) {
    return <StudioAppStatus message="Loading…" />;
  }
  // ⌘K: what is open, what can be done, and where to go, on every page.
  const openType = types.find((type) => type.entityType === entityType);
  const runPaletteCommand = async (command: PaletteCommand): Promise<void> => {
    if (command.kind === "run") {
      // The page's own action, then its page, where its result shows.
      await api.runWorkspaceAction(command.workspaceId, {
        actionId: command.actionId,
        input: {},
      });
      router.history.push(command.href);
    } else if (command.kind === "ask-entry") setAskOpen(true);
    else if (command.kind === "publish-entry")
      // The open entry publishes through its own confirmation.
      window.dispatchEvent(new CustomEvent(TAKE_PRIMARY_STEP_EVENT));
    else if (command.kind === "ask-brain") askInChat(command.question);
    else if (command.kind === "create")
      router.history.push(
        studioCreatePath(studioBasePath, command.entityType, command.starter),
      );
    else if (command.kind === "climate")
      applyClimateChoice(
        document.documentElement.getAttribute("data-climate") === "instrument"
          ? "paper"
          : "instrument",
      );
    else if (command.href.startsWith("/")) router.history.push(command.href);
    else window.location.assign(command.href);
  };
  const palette = (
    <StudioPalette
      types={types.map((type) => ({
        entityType: type.entityType,
        singularLabel: type.singularLabel,
        classification: type.classification,
        isSingleton: type.isSingleton,
        canCreate: type.capabilities.canCreate,
        ...(type.starters && { starters: type.starters }),
      }))}
      hasChat={askChatPath !== undefined}
      openEntry={
        mode.kind === "edit" && openType
          ? {
              typeLabel: openType.singularLabel.toLowerCase(),
              canAsk: openType.capabilities.canRead,
              ...(openEntryKey ? { key: openEntryKey } : {}),
              canPublish: openType.capabilities.canPublish,
            }
          : beside && "page" in beside
            ? { typeLabel: "page" }
            : null
      }
      onCommand={runPaletteCommand}
    />
  );
  const libraryNavigation: LibraryNavigation = {
    groupings: {
      items: groupings,
      active: activeGrouping?.key ?? groupReturn?.grouping ?? null,
      onSelect: (key) =>
        router.history.push(studioGroupingPath(studioBasePath, key)),
    },
    media: {
      counts: navigationQuery.data?.mediaCounts ?? {},
      active:
        routeTarget.kind === "images" || routeTarget.kind === "documents"
          ? routeTarget.kind
          : null,
      onSelect: (page) =>
        router.history.push(
          page === "images"
            ? studioImagesPath(studioBasePath)
            : studioDocumentsPath(studioBasePath),
        ),
    },
  };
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
  const publishedType =
    activeWorkspace?.rendererName === STUDIO_PUBLISHED_RENDERER
      ? activeWorkspace.entityTypes[0]
      : undefined;
  if (
    (activeAccount ||
      projects ||
      cleanup ||
      shared ||
      publishedType ||
      connections ||
      capabilities ||
      models ||
      appearance) &&
    activeWorkspace
  ) {
    const accountPath = studioWorkspacePath(
      studioBasePath,
      STUDIO_ACCOUNT_WORKSPACE_ID,
    );
    return (
      <>
        {palette}
        <StudioPrivateWorkspaceView
          libraryNavigation={libraryNavigation}
          label={activeAccount ? "Your account" : activeWorkspace.label}
          types={types}
          workspaces={workspaces}
          workspaceId={activeWorkspace.id}
          selectEntityType={selectEntityType}
          selectWorkspace={selectWorkspace}
        >
          <Suspense
            fallback={
              <StudioStatus>
                {activeAccount
                  ? "Opening your account…"
                  : `Opening ${activeWorkspace.label}…`}
              </StudioStatus>
            }
          >
            {projects && navigationQuery.data ? (
              <NoteDraftContext.Provider value={notes}>
                <LazyProjects
                  chat={
                    askChatPath
                      ? { apiPath: askChatPath, draftStore: chatDraftStore }
                      : undefined
                  }
                  navigation={navigationQuery.data}
                  search={routeSearch}
                  navigate={(href) => router.history.push(href)}
                />
              </NoteDraftContext.Provider>
            ) : publishedType ? (
              <LazyPublishedShelf
                key={publishedType}
                entityType={publishedType}
                label={activeWorkspace.label}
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
                    router.history.push(
                      `${accountPath}?section=${encodeURIComponent(section)}`,
                      {
                        accountIndex: fromIndex,
                      },
                    );
                  } else if (
                    "accountIndex" in routeState &&
                    routeState.accountIndex &&
                    router.history.canGoBack()
                  )
                    router.history.back();
                  else router.history.replace(accountPath);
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
      </>
    );
  }
  if (activeChat && activeWorkspace) {
    return (
      <>
        {palette}
        <LazyStudioChatWorkspace
          pageHost={{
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
          question={
            pendingAsk && Reflect.get(routeState, "studioAsk") === pendingAsk.id
              ? pendingAsk.text
              : readStudioChatQuestionState(routeState)
          }
          onQuestionHandled={() => setPendingAsk(null)}
          navigate={(href, options) => {
            // Acknowledged internal transitions keep drafts intact; work is not abandoned.
            router.history.push(href, options?.state, {
              ignoreBlocker: options?.preserveWork === true,
            });
          }}
          selectEntityType={selectEntityType}
          selectWorkspace={selectWorkspace}
        />
        {navigationBlocker.status === "blocked" && (
          <ConfirmDialog
            mark="↩"
            title="Leave this conversation?"
            titleId="chat-navigation-title"
            cancelLabel="Stay"
            confirmLabel="Leave"
            onCancel={() => navigationBlocker.reset()}
            onConfirm={() => navigationBlocker.proceed()}
          >
            <p>
              {chatNavigation.dirtyCanvas && (
                <strong>
                  Your canvas hasn’t synced. Leaving may lose these edits.{" "}
                </strong>
              )}
              Your message draft stays in this tab. Leaving stops receiving the
              response, but does not undo completed actions or background jobs.
            </p>
          </ConfirmDialog>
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

  const openEntry = (nextType: string, id: string): void =>
    router.history.push(studioEntityPath(studioBasePath, nextType, id));

  return (
    <NoteDraftContext.Provider value={notes}>
      {palette}
      <StudioAppView
        {...libraryNavigation}
        mediaView={
          routeTarget.kind === "images" ? (
            <StudioImagesView onOpen={openEntry} />
          ) : routeTarget.kind === "documents" ? (
            <StudioDocumentsView
              role={principalRole()}
              noPublic={noPublic("document")}
              documentId={new URLSearchParams(routeSearch).get("id")}
              onPick={(id) =>
                router.history.push(
                  studioDocumentsPath(studioBasePath, id ?? undefined),
                )
              }
              onOpen={openEntry}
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
            <StudioGroupingView
              basePath={studioBasePath}
              grouping={activeGrouping}
              types={types}
              query={groupQuery}
              onChange={(next, options) => {
                const href = `${studioGroupingPath(studioBasePath, activeGrouping.key)}${groupingSearch(next)}`;
                const stepped =
                  next.value !== groupQuery.value ||
                  next.offset !== groupQuery.offset;
                router.history[
                  stepped && options?.replace !== true ? "push" : "replace"
                ](href);
              }}
              onOpen={(nextType, id) => {
                const pathname = studioEntityPath(studioBasePath, nextType, id);
                pendingOpenState.current = { pathname, save: { kind: "idle" } };
                router.history.push(pathname, {
                  studioGroupingPath: `${studioGroupingPath(studioBasePath, activeGrouping.key)}${groupingSearch(groupQuery)}`,
                });
              }}
            />
          ) : null
        }
        activeWorkspaceId={activeWorkspaceId}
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
        fieldAssistState={fieldAssistState}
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
        setFieldAssistState={setFieldAssistState}
        setBodyMode={setBodyMode}
        setMobilePane={selectMobilePane}
        backToList={backToList}
        selectEntityType={selectEntityType}
        selectWorkspace={selectWorkspace}
        changeEntityPage={changeEntityPage}
        openWorkspaceEntity={openWorkspaceEntity}
        openWorkspaceLaunch={openWorkspaceLaunch}
        performLifecycleStep={performLifecycleStep}
        performDeclarativeAction={performDeclarativeAction}
        onWorkspaceQueryChange={changeWorkspaceQuery}
        startCreate={startCreate}
        openEntity={(id, type) => openEntity(id, undefined, type)}
        runFieldAssist={runFieldAssist}
        applyFieldAssist={applyFieldAssist}
        save={save}
        remove={remove}
        onNavigationReset={() => {
          const field =
            unsavedForm()?.querySelector<HTMLElement>("[data-last-field]");
          navigationBlocker.reset?.();
          if (field)
            requestAnimationFrame(() => {
              if (field.isConnected && document.activeElement === document.body)
                field.focus();
            });
        }}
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
