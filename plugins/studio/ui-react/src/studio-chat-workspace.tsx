/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { libraryStyles as library } from "./studio-library.styles";
import { useAppFetch, useFollowTail } from "@brains/app-ui-react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type {
  StudioChatDraftStore,
  StudioChatNavigationState,
} from "./studio-chat-drafts";
import { createChatClient } from "@brains/contracts/chat";
import {
  pendingApprovalCount,
  resolvedApprovalRequests,
} from "./chat-workspace-model";
import type { Room } from "@brains/contracts";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
} from "react";
import {
  STUDIO_CHAT_WORKSPACE_ID,
  studioEntryRoomPath,
  studioRoomPath,
} from "../../src/chat-workspace";
import { useStudioNavigationCollapsed } from "./studio-navigation-state";
import { StudioChrome } from "./studio-chrome";
import { StudioChatConversation } from "./studio-chat-conversation";
import { ChatRailRooms } from "./studio-chat-rail-rooms";
import { ChatRoomDialogs } from "./studio-chat-room-dialogs";
import { useChatCanvas } from "./use-chat-canvas";
import { useChatRooms } from "./use-chat-rooms";
import { useChatTurnJump } from "./use-chat-turn-jump";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { workspaceRailBadges } from "./studio-app-model";
import { StudioLinkNavigationProvider } from "./studio-link-navigation";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { useChatDraft } from "./use-chat-draft";
import { useChatSessions } from "./use-chat-sessions";
import { useChatPage, type ChatPageProps } from "./chat-page";
import { ProjectFollowup } from "./project-followup";
import { Collaboration, useCollaboration } from "./chat-collaboration";
import { useChatStream } from "./use-chat-stream";
import { useChatUploads } from "./use-chat-uploads";
import { useChatArchive } from "./use-chat-archive";
import { useChatDelete } from "./use-chat-delete";
import { useChatHandoff } from "./use-chat-handoff";
import { useChatQuestion } from "./use-chat-question";
import { useChatReaders } from "./use-chat-readers";
import { studioCreatePath } from "../../src/studio-paths";
import { createStudioCreatePrefillState } from "../../src/create-prefill-contract";
import { useChatThread } from "./use-chat-thread";
import { useChatViewport } from "./use-chat-viewport";
import { useChatNavigationState } from "./use-chat-navigation-state";
import { StudioSidebar } from "./studio-type-navigation";
import type { NavigationProps } from "./studio-navigation-model";
import type { LibraryNavigation } from "./grouping-url-query";
import { ChatEntryTools } from "./studio-chat-document";
import { studioPrincipalId } from "./ui-utils";
import { wikiLinkMarkdown } from "@brains/utils/wiki-link";
import { SessionRail } from "./studio-chat-rail";
import { RoomAlert } from "./room-list";
import { StudioRoom } from "./studio-room";
import {
  focusNextApproval,
  focusThreadComposer,
} from "./studio-chat-thread-focus";
import { useChatShortcuts } from "./use-chat-shortcuts";
import { uncitedLookup } from "./studio-chat-uncited-lookup";

export interface StudioChatWorkspaceProps extends ChatPageProps {
  libraryNavigation?: LibraryNavigation;
  apiPath?: string | undefined;
  canSearchEntries?: boolean;
  /** Whether they may connect rooms to other chat apps. */
  isAdmin?: boolean;
  noteAudiences?: string[];
  draftStore?: StudioChatDraftStore | undefined;
  onNavigationStateChange?:
    ((state: StudioChatNavigationState) => void) | undefined;

  /** The message in it to show first. */
  roomMessageId?: string | undefined;

  /** A question carried in from another page, to put in the composer. */
  question?: string | null;
  /** Home's New chat starts blank, with any unfinished draft available to resume. */
  newChat?: boolean;
  onQuestionHandled?: () => void;
  selectEntityType: (entityType: string) => void;
}

export function StudioChatWorkspace(
  props: StudioChatWorkspaceProps,
): ReactElement {
  const queryClient = useQueryClient();
  const appFetch = useAppFetch();
  const chatClient = useMemo(
    () => createChatClient({ apiPath: props.apiPath, fetch: appFetch }),
    [props.apiPath, appFetch],
  );
  const composer = useChatDraft({
    draftStore: props.draftStore,
    apiPath: props.apiPath,
    sessionId: props.sessionId,
  });
  const {
    draftStore,
    draftKey,
    currentDraftKey,
    draft,
    uploads,
    setDraft,
    setUploads,
  } = composer;
  const uploader = useChatUploads({
    chatClient,
    draftKey,
    currentDraftKey,
    setUploads,
  });
  const { uploading, uploadAttempts, reset: resetUploads } = uploader;
  const navigationCollapsed = useStudioNavigationCollapsed();
  const [toggleHost, setToggleHost] = useState<HTMLSpanElement | null>(null);
  const chatSessions = useChatSessions({
    chatClient,
    queryClient,
    sessionId: props.sessionId,
    roomOpen: Boolean(props.roomId),
    studioBasePath: props.studioBasePath,
    navigate: props.navigate,
  });
  const { navigateToSession, closeDisclosures } = chatSessions;
  const readers = useChatReaders({ chatClient, sessionId: props.sessionId });
  const beside = useChatPage(
    props,
    chatSessions.currentSession,
    !!readers.readers && !readers.readers.sharing,
    chatSessions.conversationsOpen,
  );
  const mountedRef = useRef(false);
  const adoptedSessionRef = useRef<string | null>(null);
  const work = useCollaboration();
  const run = useChatStream({
    viewing: beside.viewing,
    onPageRead: (session, results) => {
      beside.onPageRead?.(session, results);
      work.receive(session, results);
    },
    chatClient,
    queryClient,
    sessionId: props.sessionId,
    apiPath: props.apiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    adoptedSessionRef,
    uploads,
    uploading,
    uploadAttemptCount: uploadAttempts.length,
    navigateToSession,
  });
  const {
    pendingMessages,
    stream,
    sending,
    error,
    interrupted,
    setSending,
    setError,
    abortActiveStream,
    reset: resetStream,
  } = run;

  const attaching = useChatHandoff({
    chatClient,
    handoff: props.handoff,
    isNew: !props.sessionId && !props.roomId,
    apiPath: props.apiPath,
    draftStore,
    draftKey,
    waiting: composer.handoff,
    navigateToSession,
  });
  useChatQuestion({
    question: props.question,
    sessionId: props.sessionId,
    setDraft: (question) => {
      if (question || props.newChat) {
        draftStore.offerQuestion(draftKey, question);
        // The conversation list can still cover the field on a phone.
        window.requestAnimationFrame(() => {
          if (
            currentDraftKey.current === draftKey &&
            document.activeElement === document.body
          )
            focusComposer();
        });
      }
      chatSessions.setConversationsOpen(false);
      props.onQuestionHandled?.();
    },
  });
  // Text or uploads in the composer, which restoring a failed request would replace.
  const composerHasContent = Boolean(draft) || uploads.length > 0;
  // Anything the composer holds, including uploads still being retried.
  const draftPending = composerHasContent || uploadAttempts.length > 0;
  const principal = studioPrincipalId();
  const [projectsOpen, showProjects] = useState(false);
  const chatRooms = useChatRooms(principal);
  const { roomsQuery, rooms, team, teams, canStartMore, setStarting } =
    chatRooms;
  const showRoom = (id: string, messageId?: string): void => {
    props.navigate(studioRoomPath(id, messageId));
    chatSessions.setConversationsOpen(false);
    closeDisclosures();
  };
  const canMakeNotes = props.types.some(
    (type) => type.entityType === "note" && type.capabilities.canCreate,
  );
  const openRoom = rooms.find(({ id }) => id === props.roomId);
  const entryOf = ({
    id,
    about,
  }: Room): ComponentProps<typeof StudioRoom>["entry"] => {
    const type = props.types.find(
      ({ entityType, capabilities }) =>
        entityType === about?.entityType && capabilities.canRead,
    );
    return (
      about &&
      type && {
        typeLabel: type.singularLabel.toLowerCase(),
        onOpen: (): void =>
          props.navigate(studioEntryRoomPath(props.studioBasePath, about, id)),
      }
    );
  };
  const chatCanvas = useChatCanvas({
    chatClient,
    principal,
    session: props.sessionId,
  });
  const { canvas, canvasOpen, dirtyCanvas } = chatCanvas;
  const archiveBlocked = sending || uploading || draftPending || canvasOpen;
  const archive = useChatArchive({
    chatClient,
    queryClient,
    sessionId: props.sessionId,
    draftKey,
    currentDraftKey,
    mountedRef,
    blocked: archiveBlocked,
    setSending,
    setError,
    navigateToSession,
  });
  const { reset: resetArchive } = archive;
  const deletion = useChatDelete({
    chatClient,
    queryClient,
    sessionId: props.sessionId,
    draftKey,
    currentDraftKey,
    blocked: archiveBlocked,
    setSending,
    navigateToSession,
  });
  useEffect(() => {
    mountedRef.current = true;
    return (): void => {
      mountedRef.current = false;
      abortActiveStream();
    };
  }, [abortActiveStream]);
  useChatNavigationState({
    onChange: props.onNavigationStateChange,
    draft,
    dirtyCanvas,
    uploadCount: uploads.length,
    uploadAttemptCount: uploadAttempts.length,
    sending,
    uploading,
  });

  const thread = useChatThread({
    chatClient,
    sessionId: props.sessionId,
    sending,
    pendingMessages,
    stream,
    isShared: Boolean(readers.readers?.sharing),
  });
  const { visibleMessages, playbook, historyFailed, historyOpening } = thread;
  useEffect(() => {
    if (!historyOpening && !historyFailed) return canvas.connect();
    return undefined;
  }, [canvas, historyOpening, historyFailed]);
  const resolvedApprovals = resolvedApprovalRequests(visibleMessages);
  const lookup = uncitedLookup({
    canSearchEntries: props.canSearchEntries,
    playbook,
    sending,
    historyFailed,
    interrupted,
    error,
    visibleMessages,
  });
  const {
    ref: threadScrollRef,
    onScroll: onThreadScroll,
    awayFromLatest: showJumpToLatest,
    jumpToLatest,
  } = useFollowTail({
    resetKey: props.sessionId,
    contentKey: `${visibleMessages.length}:${stream?.text.length ?? -1}:${lookup.length}:${stream?.activity.length ?? 0}:${stream?.approvals.length ?? 0}`,
  });

  const { jump, selectSession } = useChatTurnJump({
    threadScrollRef,
    sessionId: props.sessionId,
    sessions: chatSessions,
    historyOpening,
    visibleMessages,
  });
  const lastReviewed = useRef<HTMLElement | null>(null);
  const [reviewPrompt, setReviewPrompt] = useState<string | null>(null);
  useEffect(() => {
    lastReviewed.current = null;
    setReviewPrompt(null);
    closeDisclosures();
    if (props.sessionId && adoptedSessionRef.current === props.sessionId) {
      adoptedSessionRef.current = null;
      return;
    }
    resetStream();
    resetUploads();
    resetArchive();
    deletion.reset();
  }, [props.sessionId]);

  const focusComposer = (): void => focusThreadComposer(threadScrollRef);
  const pendingCount =
    pendingApprovalCount(visibleMessages, resolvedApprovals) +
    (stream?.approvals.length ?? 0);
  const needsApproval = pendingCount > 0;
  const jumpToApproval = (): void =>
    focusNextApproval(threadScrollRef, lastReviewed);
  const shell = useChatViewport();
  useChatShortcuts({
    shell,
    sending,
    uploading,
    needsApproval,
    navigateToSession,
    setConversationsOpen: chatSessions.setConversationsOpen,
    jumpToApproval,
  });
  const navigation: NavigationProps = {
    ...props.libraryNavigation,
    types: props.types,
    workspaces: props.workspaces,
    workspaceBadges: workspaceRailBadges(props.workspaces),
    active: null,
    activeWorkspace: STUDIO_CHAT_WORKSPACE_ID,
    onSelect: props.selectEntityType,
    onSelectWorkspace: props.selectWorkspace,
  };

  const workspace = (
    <StudioLinkNavigationProvider value={(href) => props.navigate(href)}>
      <div
        className={chatClass("studio", library.frame, chatLayout.root)}
        ref={shell}
        data-view="chat"
        data-studio-shell=""
      >
        <StudioChrome
          contextLabel="Chat"
          navigation={{ ...navigation, toggleRef: setToggleHost }}
        />
        <div
          className={navClass(
            "studio-chat-shell",
            chatLayout.shell,
            nav.shell,
            navigationCollapsed && nav.shellCollapsed,
          )}
        >
          <aside className={navClass("rail studio-chat-studio-rail", nav.rail)}>
            <StudioSidebar {...navigation} toggleHost={toggleHost} />
          </aside>
          <main
            className={chatClass("studio-chat-workspace", chatLayout.frame)}
          >
            <RoomAlert
              key={principal}
              rooms={rooms}
              active={props.roomId ?? null}
              open={showRoom}
            />
            <div
              className={chatClass(
                "studio-chat-room",
                chatLayout.room,
                beside.showPage && chatLayout.withPage,
              )}
            >
              {beside.page}
              {!beside.hidesList && (
                <SessionRail
                  {...chatSessions.sessionControls}
                  activeSessionId={props.sessionId}
                  hasDraft={(id) => {
                    const local = draftStore.read(
                      studioChatDraftKey(props.apiPath, id),
                    );
                    return Boolean(local.text || local.uploads.length);
                  }}
                  activeStatus={
                    sending
                      ? "In progress"
                      : interrupted || error
                        ? "Needs attention"
                        : needsApproval
                          ? "Needs approval"
                          : undefined
                  }
                  loading={chatSessions.sessionsLoading}
                  sessions={chatSessions.sessions}
                  above={
                    <ChatRailRooms
                      principal={principal}
                      apiPath={props.apiPath}
                      types={props.types}
                      roomId={props.roomId}
                      draftStore={draftStore}
                      rooms={chatRooms}
                      showRoom={showRoom}
                      projectsOpen={projectsOpen}
                      showProjects={showProjects}
                      navigateToSession={navigateToSession}
                      onOpened={() => {
                        chatSessions.setConversationsOpen(false);
                        closeDisclosures();
                      }}
                    />
                  }
                  startsMore={canStartMore}
                  onNew={() =>
                    canStartMore ? setStarting(true) : navigateToSession()
                  }
                  onSelect={selectSession}
                  phoneHidden={!chatSessions.conversationsOpen}
                />
              )}
              <ChatRoomDialogs
                rooms={chatRooms}
                showRoom={showRoom}
                navigateToSession={navigateToSession}
              />
              {props.roomId ? (
                openRoom ? (
                  <StudioRoom
                    room={openRoom}
                    isAdmin={props.isAdmin}
                    messageId={props.roomMessageId}
                    entry={entryOf(openRoom)}
                    onMakeNote={
                      canMakeNotes
                        ? (note): void =>
                            props.navigate(
                              studioCreatePath(props.studioBasePath, "note"),
                              { state: createStudioCreatePrefillState(note) },
                            )
                        : undefined
                    }
                    team={team}
                    teams={teams}
                    onChanged={() => roomsQuery.refetch()}
                    onLeft={() => {
                      navigateToSession();
                      chatSessions.setConversationsOpen(true);
                      void roomsQuery.refetch();
                    }}
                    phoneHidden={chatSessions.conversationsOpen}
                    onBack={() => chatSessions.setConversationsOpen(true)}
                    onSeen={() => void roomsQuery.refetch()}
                  />
                ) : (
                  <section
                    className={chatClass(
                      "studio-chat-thread",
                      chatLayout.thread,
                    )}
                    aria-label="Room"
                  >
                    <StudioStatus
                      placement="page"
                      tone={
                        roomsQuery.isPending
                          ? "busy"
                          : roomsQuery.isError
                            ? "error"
                            : undefined
                      }
                    >
                      {roomsQuery.isPending
                        ? "Loading room…"
                        : roomsQuery.isError
                          ? "The rooms cannot be reached. Trying again…"
                          : "This room is not open to you."}
                    </StudioStatus>
                  </section>
                )
              ) : (
                <section
                  className={chatClass(
                    "studio-chat-thread",
                    chatLayout.thread,
                    chatSessions.conversationsOpen && chatLayout.threadHidden,
                    beside.hideThread && chatLayout.pageHidden,
                  )}
                  aria-label="Conversation"
                >
                  {beside.notice}
                  <StudioChatConversation
                    projectWork={
                      props.sessionId &&
                      readers.readers &&
                      !readers.readers.sharing && (
                        <>
                          <ProjectFollowup
                            key={props.sessionId}
                            session={props.sessionId}
                          />
                          {work.offer?.session === props.sessionId && (
                            <Collaboration
                              key={work.offer.key}
                              offer={work.offer}
                              chatClient={chatClient}
                              canvas={chatCanvas}
                              dismiss={work.dismiss}
                            />
                          )}
                        </>
                      )
                    }
                    sessionId={props.sessionId}
                    roomId={props.roomId}
                    types={props.types}
                    workspaces={props.workspaces}
                    studioBasePath={props.studioBasePath}
                    navigate={props.navigate}
                    selectWorkspace={props.selectWorkspace}
                    canSearchEntries={props.canSearchEntries}
                    noteAudiences={props.noteAudiences}
                    chatClient={chatClient}
                    queryClient={queryClient}
                    mountedRef={mountedRef}
                    chatSessions={chatSessions}
                    readers={readers}
                    beside={beside}
                    composer={composer}
                    uploading={uploader}
                    attaching={attaching}
                    run={run}
                    thread={thread}
                    canvas={chatCanvas}
                    archive={archive}
                    deletion={deletion}
                    archiveBlocked={archiveBlocked}
                    composerHasContent={composerHasContent}
                    draftPending={draftPending}
                    canMakeNotes={canMakeNotes}
                    lookup={lookup}
                    resolvedApprovals={resolvedApprovals}
                    pendingCount={pendingCount}
                    needsApproval={needsApproval}
                    jumpToApproval={jumpToApproval}
                    reviewPrompt={reviewPrompt}
                    setReviewPrompt={setReviewPrompt}
                    threadScrollRef={threadScrollRef}
                    onThreadScroll={onThreadScroll}
                    onJumpToLatest={showJumpToLatest ? jumpToLatest : undefined}
                    jump={jump}
                    focusComposer={focusComposer}
                  />
                </section>
              )}
            </div>
          </main>
        </div>
      </div>
    </StudioLinkNavigationProvider>
  );
  return (
    <ChatEntryTools.Provider
      value={{
        types: props.types,
        canvasOpen,
        openCanvas: canvas.open,
        reference: (type, id, words) => {
          setDraft(
            `${draft}${draft && !/\s$/.test(draft) ? " " : ""}${wikiLinkMarkdown({ type, id, words })} `,
          );
          focusComposer();
        },
      }}
    >
      {workspace}
    </ChatEntryTools.Provider>
  );
}
