/** @jsxImportSource react */

import { tabBarStyles } from "./studio-tab-bar.styles";
import { libraryStyles as library } from "./studio-library.styles";
import { Button, useAppFetch, useFollowTail } from "@brains/app-ui-react";
import { MessageActions } from "./studio-chat-message-actions";
import {
  studioChatKeys,
  type ChatSuggestedAction,
} from "./studio-chat-contracts";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type {
  StudioChatDraftStore,
  StudioChatNavigationState,
} from "./studio-chat-drafts";
import { createChatClient } from "@brains/contracts/chat";
import {
  approvalResponseMessage,
  pendingApprovalCount,
  resolvedApprovalRequests,
} from "./chat-workspace-model";
import type { Room, RoomInvitation } from "@brains/contracts";
import { AnswerInvitation } from "./room-invitation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useMemo,
  useSyncExternalStore,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactElement,
} from "react";
import {
  STUDIO_CHAT_WORKSPACE_ID,
  studioEntryRoomPath,
  studioRoomPath,
} from "../../src/chat-workspace";
import type { EntityDetail } from "./api";

import { useStudioNavigationCollapsed } from "./studio-navigation-state";
import { StudioChrome } from "./studio-chrome";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { workspaceRailBadges } from "./studio-app-model";
import { ChatTurn, ApprovalCard } from "./studio-chat-thread";
import { ChatActivity, ChatRunStatus } from "./studio-chat-activity";
import { chatStarters } from "./chat-mentions";
import { StudioLinkNavigationProvider } from "./studio-markdown";
import { Composer } from "./studio-chat-composer";
import { StudioPlaybookProgress } from "./studio-playbook-progress";
import { StudioChatInterruption } from "./studio-chat-interruption";
import { StudioChatThreadHead } from "./studio-chat-thread-head";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { useChatDraft } from "./use-chat-draft";
import { useChatSessions } from "./use-chat-sessions";
import { useChatPage, type ChatPageProps } from "./chat-page";
import { useChatStream } from "./use-chat-stream";
import { useChatUploads } from "./use-chat-uploads";
import { useChatArchive } from "./use-chat-archive";
import { useChatDelete } from "./use-chat-delete";
import { useChatHandoff } from "./use-chat-handoff";
import { useChatQuestion } from "./use-chat-question";
import { useChatReaders } from "./use-chat-readers";
import { studioCreatePath, studioEntityPath } from "../../src/studio-paths";
import { createStudioCreatePrefillState } from "../../src/create-prefill-contract";
import { useChatThread } from "./use-chat-thread";
import { useChatViewport } from "./use-chat-viewport";
import { useChatNavigationState } from "./use-chat-navigation-state";
import { TypeSwitcher } from "./studio-type-navigation";
import type { LibraryNavigation } from "./grouping-url-query";
import { ChatDraftSync } from "./studio-chat-sync";
import { ReplyContext } from "./studio-chat-result";
import { BatchReview, reviewQueue } from "./studio-chat-batch";
import { ChatEntryTools, DocumentEditor } from "./studio-chat-document";
import { CanvasSession } from "./chat-canvas-session";
import { studioPrincipalId } from "./ui-utils";
import { PrivateSelection } from "./private-selection";
import { useStudioApi } from "./studio-api-context";
import { wikiLinkMarkdown } from "@brains/utils/wiki-link";
import { ChatTasks, TaskCenter } from "./studio-chat-tasks";
import { Takeaways } from "./studio-chat-takeaways";
import { SessionRail } from "./studio-chat-rail";
import { NewConversation } from "./new-conversation";
import { readRooms } from "./room-focus";
import { ForYou } from "./for-you";
import { RoomList, RoomAlert } from "./room-list";
import { roomStyles } from "./studio-rooms.styles";
import { lazy, Suspense } from "react";
const ChatProjects = lazy(() => import("./chat-projects"));
import { StudioRoom } from "./studio-room";
import {
  focusNextApproval,
  focusThreadComposer,
  focusTurn,
} from "./studio-chat-thread-focus";
import { useChatShortcuts } from "./use-chat-shortcuts";
import { StudioChatReviewDialog } from "./studio-chat-review-dialog";
import { StudioChatHistoryState } from "./studio-chat-history-state";
import { UncitedLookup, uncitedLookup } from "./studio-chat-uncited-lookup";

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
  const {
    draftStore,
    draftKey,
    currentDraftKey,
    draft,
    uploads,
    setDraft,
    setUploads,
  } = useChatDraft({
    draftStore: props.draftStore,
    apiPath: props.apiPath,
    sessionId: props.sessionId,
  });
  const {
    uploading,
    uploadAttempts,
    runUploads,
    uploadFiles,
    dismissAttempt,
    reset: resetUploads,
  } = useChatUploads({ chatClient, draftKey, currentDraftKey, setUploads });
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
  const marks = chatSessions.sessionControls.marks;
  const bookmarks = marks.bookmarks
    .filter(([thread]) => thread === props.sessionId)
    .map(([, id]) => id);
  const mountedRef = useRef(false);
  const adoptedSessionRef = useRef<string | null>(null);
  const {
    pendingMessages,
    stream,
    activityByMessage,
    trackedJobs,
    sending,
    error,
    interrupted,
    setSending,
    setError,
    submitPrompt,
    respondToApproval,
    runStream,
    runSuggestedAction,
    hasActiveStream,
    stopActiveStream,
    abortActiveStream,
    reset: resetStream,
  } = useChatStream({
    viewing: beside.viewing,
    onPageRead: beside.onPageRead,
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

  useChatHandoff({
    chatClient,
    handoff: props.handoff,
    sessionId: props.sessionId,
    apiPath: props.apiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    setDraft,
    setError,
    navigateToSession,
  });
  useChatQuestion({
    question: props.question,
    sessionId: props.sessionId,
    setDraft: (question) => {
      if (question) draftStore.offerQuestion(draftKey, question);
      chatSessions.setConversationsOpen(false);
      props.onQuestionHandled?.();
    },
  });
  // Text or uploads in the composer, which restoring a failed request would replace.
  const composerHasContent = Boolean(draft) || uploads.length > 0;
  const recovery =
    interrupted?.retry || sending ? undefined : draftStore.retry(draftKey);
  // Anything the composer holds, including uploads still being retried.
  const draftPending = composerHasContent || uploadAttempts.length > 0;
  const principal = studioPrincipalId();
  const [projectsOpen, showProjects] = useState(false);
  const api = useStudioApi();
  const roomsQuery = useQuery({
    queryKey: ["studio", "rooms", principal],
    queryFn: () => readRooms(api.rooms),
    gcTime: 0,
    // Until a room is ready it is asked for sooner; people come and go.
    refetchInterval: ({ state }) =>
      state.data?.rooms.some(({ access }) => access === "starting")
        ? 5_000
        : 15_000,
  });
  const rooms = roomsQuery.data?.rooms ?? [];
  const team = roomsQuery.data?.people ?? [];
  const teams = roomsQuery.data?.teams ?? [];
  const [invitation, setInvitation] = useState<RoomInvitation>();
  const canStartMore = team.length + teams.length > 0;
  const [isStarting, setStarting] = useState(false);
  const showRoom = (id: string, messageId?: string): void => {
    props.navigate(studioRoomPath(id, messageId));
    chatSessions.setConversationsOpen(false);
    closeDisclosures();
  };
  const canMakeNotes = props.types.some(
    (type) => type.entityType === "note" && type.capabilities.canCreate,
  );
  const post = props.types.find(
    (type) =>
      type.entityType === "post" && type.capabilities.canCreate && type.hasBody,
  );
  const openRoom = rooms.find(({ id }) => id === props.roomId);
  const everybody = rooms.flatMap(({ people }) => people);
  const you = everybody.filter(({ is }) => is === "you").slice(0, 1);
  const brainName =
    everybody.find(({ is }) => is === "brain")?.name ?? "The brain";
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
  const session = props.sessionId;
  const canvas = useMemo(
    () =>
      new CanvasSession(
        principal && session
          ? {
              expectedUserId: principal,
              session,
              sync: chatClient.syncCanvas,
              load: (type, id): Promise<EntityDetail> =>
                api.fetchEntity(type, id),
            }
          : undefined,
      ),
    [principal, session, chatClient, api],
  );
  const canvasOpen = useSyncExternalStore(canvas.subscribe, canvas.hasDocument);
  const dirtyCanvas = useSyncExternalStore(canvas.subscribe, canvas.atRisk);
  const archiveBlocked = sending || uploading || draftPending || canvasOpen;
  const {
    archiving,
    archiveCurrent,
    reset: resetArchive,
  } = useChatArchive({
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
  const deletion = useChatDelete({
    chatClient,
    queryClient,
    sessionId: props.sessionId,
    draftKey,
    currentDraftKey,
    mountedRef,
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

  const {
    visibleMessages,
    playbook,
    contextCards,
    uploads: sentFiles,
    historyFailed,
    isGone,
    historyOpening,
    historyReading,
    hasStoredHistory,
    retryHistory,
  } = useChatThread({
    chatClient,
    sessionId: props.sessionId,
    sending,
    pendingMessages,
    stream,
    isShared: Boolean(readers.readers?.sharing),
  });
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

  const jumpTarget = useRef<{ session: string; id: string } | null>(null);
  const jump = (id: string): void => focusTurn(threadScrollRef, id);
  useEffect(() => {
    const target = jumpTarget.current;
    if (
      props.sessionId !== target?.session ||
      historyOpening ||
      chatSessions.conversationsOpen ||
      !visibleMessages.some((message) => message.id === target.id)
    )
      return;
    const frame = requestAnimationFrame(() => {
      jump(target.id);
      jumpTarget.current = null;
    });
    return (): void => cancelAnimationFrame(frame);
  }, [
    props.sessionId,
    historyOpening,
    visibleMessages,
    chatSessions.conversationsOpen,
  ]);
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
  // Pending uploads belong to the current draft, not to the next staged request.
  const stageBlocked =
    sending ||
    uploading ||
    uploadAttempts.length > 0 ||
    archiving ||
    deletion.deleting;
  const stagePrompt = (text: string): void => {
    if (currentDraftKey.current !== draftKey) return;
    draftStore.offerQuestion(draftKey, text);
    focusComposer();
  };
  const branch = async (messageId: string): Promise<void> => {
    if (!props.sessionId || sending || uploading) return;
    const result = await chatClient.branchSession(props.sessionId, messageId);
    void queryClient.invalidateQueries({ queryKey: studioChatKeys.sessions });
    if (mountedRef.current && currentDraftKey.current === draftKey)
      navigateToSession(result.conversationId);
  };
  const sendPrompt = async (text: string): Promise<void> => {
    if (
      beside.blocked ||
      sending ||
      uploading ||
      uploadAttempts.length ||
      (!text.trim() && !uploads.length)
    )
      return;
    if (needsApproval) {
      setReviewPrompt(text);
      return;
    }
    await submitPrompt(text);
  };
  const runAction = async (action: ChatSuggestedAction): Promise<void> => {
    if (action.type === "prompt") return sendPrompt(action.prompt);
    await runSuggestedAction(action);
  };
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (
      beside.viewing &&
      /^go back[.!]?$/i.test(draft.trim()) &&
      !uploads.length &&
      !uploadAttempts.length &&
      !uploading &&
      !sending &&
      !needsApproval
    ) {
      if (beside.goBack()) setDraft("");
      else
        setError(
          "Cannot go back here. Check for unfinished edits or an expired view.",
        );
      return;
    }
    void sendPrompt(draft);
  };

  const revise = (title: string): void => {
    const prompt = `Please revise “${title}” and ask for fresh approval before proceeding: `;
    if (!draft.startsWith(prompt)) setDraft(prompt + draft);
    focusComposer();
  };
  const requests = reviewQueue(
    visibleMessages,
    resolvedApprovals,
    stream?.approvals ?? [],
  );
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
  const workspaceBadges = workspaceRailBadges(props.workspaces);
  // Ways to start sit above the composer while the conversation is empty.
  const privateHandoff =
    props.sessionId &&
    !props.roomId &&
    chatSessions.currentSession?.id === props.sessionId &&
    !chatSessions.currentSession.shared &&
    chatSessions.currentSession.contextHandoff?.sourceId === "studio-library"
      ? chatSessions.currentSession.contextHandoff
      : null;
  const lastSelectionQuestion = privateHandoff
    ? visibleMessages
        .slice()
        .reverse()
        .find((message) => message.role === "user")
    : undefined;
  const starters = privateHandoff
    ? []
    : !historyFailed &&
        (!props.sessionId || !historyOpening) &&
        visibleMessages.length === 0
      ? chatStarters({
          types: props.types.map((type) => type.entityType),
          workspaces: props.workspaces.map((workspace) => workspace.id),
        })
      : [];

  const workspace = (
    <StudioLinkNavigationProvider value={(href) => props.navigate(href)}>
      <div
        className={chatClass(
          "studio",
          library.frame,
          chatLayout.root,
          tabBarStyles.space,
        )}
        ref={shell}
        data-view="chat"
        data-studio-shell=""
      >
        <StudioChrome
          contextLabel="Chat"
          navigation={{
            toggleRef: setToggleHost,
            ...props.libraryNavigation,
            types: props.types,
            workspaces: props.workspaces,
            activeEntityType: null,
            activeWorkspaceId: STUDIO_CHAT_WORKSPACE_ID,
            workspaceBadges,
            selectEntityType: props.selectEntityType,
            selectWorkspace: props.selectWorkspace,
          }}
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
            <TypeSwitcher
              renderMode="desktop"
              toggleHost={toggleHost}
              {...props.libraryNavigation}
              types={props.types}
              active={null}
              onSelect={props.selectEntityType}
              workspaces={props.workspaces}
              activeWorkspace={STUDIO_CHAT_WORKSPACE_ID}
              workspaceBadges={workspaceBadges}
              onSelectWorkspace={props.selectWorkspace}
            />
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
                    <>
                      {principal && props.apiPath && rooms.length > 0 && (
                        <ForYou
                          key={principal}
                          apiPath={props.apiPath}
                          onOpened={() => {
                            chatSessions.setConversationsOpen(false);
                            closeDisclosures();
                          }}
                        />
                      )}
                      {principal &&
                        props.types.some((t) => t.entityType === "project") && (
                          <>
                            <button
                              type="button"
                              className={chatClass(
                                "studio-projects-link",
                                chatLayout.session,
                                roomStyles.row,
                              )}
                              aria-haspopup="dialog"
                              onClick={() => showProjects(true)}
                            >
                              <svg
                                aria-hidden="true"
                                width="22"
                                height="22"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinejoin="round"
                              >
                                <path d="M2.5 6a2 2 0 0 1 2-2H9l2 2.5h8.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2zM3 10h18" />
                              </svg>
                              <strong>Projects</strong>
                              <span aria-hidden="true">›</span>
                            </button>
                            {projectsOpen && (
                              <Suspense
                                fallback={
                                  <span role="status">Opening projects…</span>
                                }
                              >
                                <ChatProjects
                                  key={principal}
                                  close={() => showProjects(false)}
                                  apiPath={props.apiPath}
                                  draftStore={draftStore}
                                  visit={(id) => {
                                    showProjects(false);
                                    navigateToSession(id);
                                  }}
                                />
                              </Suspense>
                            )}
                          </>
                        )}
                      <RoomList
                        rooms={rooms}
                        invitations={roomsQuery.data?.invitations}
                        onAnswer={setInvitation}
                        activeRoomId={props.roomId ?? null}
                        onSelect={showRoom}
                      />
                    </>
                  }
                  startsMore={canStartMore}
                  onNew={() =>
                    canStartMore ? setStarting(true) : navigateToSession()
                  }
                  onSelect={(session) => {
                    const match = chatSessions.sessions.find(
                      (item) => item.id === session,
                    )?.match;
                    jumpTarget.current = match
                      ? { session, id: match.messageId }
                      : null;
                    if (
                      match &&
                      props.sessionId === session &&
                      !chatSessions.conversationsOpen
                    ) {
                      jump(match.messageId);
                      jumpTarget.current = null;
                    }
                    navigateToSession(session);
                  }}
                  phoneHidden={!chatSessions.conversationsOpen}
                />
              )}
              {isStarting && (
                <NewConversation
                  people={team}
                  teams={teams}
                  brainName={brainName}
                  open={async (input) => {
                    const { roomId, unreached } =
                      await api.rooms.openRoom(input);
                    // Listed first, or the page would say it is not theirs.
                    await roomsQuery.refetch();
                    showRoom(roomId);
                    return unreached;
                  }}
                  onAskBrain={() => {
                    setStarting(false);
                    navigateToSession();
                  }}
                  onClose={() => setStarting(false)}
                />
              )}
              {invitation && (
                <AnswerInvitation
                  invitation={invitation}
                  team={[...you, ...team]}
                  brainName={brainName}
                  readsElsewhere={rooms.some(
                    ({ access }) => access === "keys-elsewhere",
                  )}
                  onAnswer={async (people) => {
                    const { roomId } = invitation;
                    await api.rooms.answerRoomInvitation({ roomId, people });
                    await roomsQuery.refetch();
                    if (you.some(({ id }) => people.includes(id)))
                      showRoom(roomId);
                  }}
                  onClose={() => setInvitation(undefined)}
                />
              )}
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
                    <p
                      role="status"
                      className={chatClass("", chatLayout.empty)}
                    >
                      {roomsQuery.isPending
                        ? "Opening the room…"
                        : roomsQuery.isError
                          ? "The rooms cannot be reached. Trying again…"
                          : "This room is not open to you."}
                    </p>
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
                  <StudioChatThreadHead
                    sessionId={props.sessionId}
                    sessions={chatSessions}
                    tools={(leave) => (
                      <>
                        <TaskCenter
                          client={chatClient}
                          visit={(id) => leave(() => navigateToSession(id))}
                        />
                        <Takeaways
                          key={draftKey}
                          messages={visibleMessages}
                          canCreateGuide={props.types.some(
                            (type) =>
                              type.entityType === "playbook" &&
                              type.capabilities.canCreate &&
                              type.hasBody,
                          )}
                          stageBlocked={stageBlocked}
                          stage={(prompt) => leave(() => stagePrompt(prompt))}
                        />
                      </>
                    )}
                    archiving={archiving}
                    archiveBlocked={archiveBlocked}
                    draftPending={draftPending}
                    canvasOpen={canvasOpen}
                    onArchive={() => void archiveCurrent()}
                    deletion={deletion}
                    contextCards={contextCards}
                    messages={visibleMessages}
                    bookmarks={bookmarks}
                    jump={jump}
                    uploads={sentFiles}
                    progress={stream?.progress ?? []}
                    studioBasePath={props.studioBasePath}
                    onOpenEntry={(href) => props.navigate(href)}
                    onAccount={() =>
                      props.selectWorkspace(STUDIO_ACCOUNT_WORKSPACE_ID)
                    }
                    phoneShown={!chatSessions.conversationsOpen}
                    readers={readers}
                  />
                  {!historyFailed && (
                    <DocumentEditor
                      key={draftKey}
                      canvas={canvas}
                      messages={visibleMessages}
                      settled={
                        !sending &&
                        !stream &&
                        !interrupted &&
                        !error &&
                        !historyOpening &&
                        !playbook
                      }
                      types={props.types}
                      review={stageBlocked ? undefined : stagePrompt}
                    />
                  )}
                  <div
                    ref={threadScrollRef}
                    tabIndex={0}
                    role="region"
                    aria-label="Conversation messages"
                    onScroll={onThreadScroll}
                    className={chatClass(
                      "studio-chat-thread-scroll",
                      chatLayout.threadScroll,
                    )}
                  >
                    <div
                      className={chatClass(
                        "studio-chat-manuscript",
                        chatLayout.manuscript,
                      )}
                    >
                      {props.sessionId && !props.roomId && privateHandoff && (
                        <PrivateSelection
                          key={JSON.stringify([
                            props.sessionId,
                            lastSelectionQuestion?.id,
                          ])}
                          session={props.sessionId}
                          id={privateHandoff.itemId}
                          workspaces={props.workspaces}
                          navigate={props.navigate}
                          question={lastSelectionQuestion?.content ?? ""}
                        />
                      )}
                      {(!privateHandoff ||
                        historyFailed ||
                        historyOpening ||
                        isGone) && (
                        <StudioChatHistoryState
                          sessionId={props.sessionId}
                          messageCount={visibleMessages.length}
                          historyFailed={historyFailed}
                          isGone={isGone}
                          historyOpening={historyOpening}
                          historyReading={historyReading}
                          hasStoredHistory={hasStoredHistory}
                          retryHistory={retryHistory}
                        />
                      )}
                      {visibleMessages.map((message, index) => (
                        <ChatTurn
                          resolvedApprovals={resolvedApprovals}
                          key={message.id}
                          message={message}
                          activity={activityByMessage.get(message.id)}
                          context={
                            <ReplyContext
                              messages={visibleMessages}
                              index={index}
                              linked={
                                chatSessions.currentSession?.contextHandoff
                                  ?.titleSeed
                              }
                            />
                          }
                          menu={
                            props.sessionId &&
                            message.content.trim() &&
                            !message.cards?.some((card) =>
                              resolvedApprovals.has(card),
                            ) &&
                            !pendingMessages.includes(message) &&
                            message.id !== stream?.messageId ? (
                              <MessageActions
                                message={message}
                                previous={visibleMessages[index - 1]}
                                writing={{
                                  note: canMakeNotes
                                    ? props.noteAudiences
                                    : undefined,
                                  post: post?.noteDraftAudiences,
                                  open: (type, id) =>
                                    props.navigate(
                                      studioEntityPath(
                                        props.studioBasePath,
                                        type,
                                        id,
                                      ),
                                      { preserveWork: true },
                                    ),
                                }}
                                disabled={stageBlocked}
                                onDraft={stagePrompt}
                                bookmarked={bookmarks.includes(message.id)}
                                toggleBookmark={() => {
                                  if (props.sessionId)
                                    marks.toggleBookmark(
                                      props.sessionId,
                                      message.id,
                                    );
                                }}
                                onRegenerate={
                                  needsApproval ||
                                  playbook ||
                                  draftPending ||
                                  message.cards?.some(
                                    (card) => card.kind === "tool-approval",
                                  )
                                    ? undefined
                                    : (text): void => void sendPrompt(text)
                                }
                                onBranch={() => branch(message.id)}
                              />
                            ) : null
                          }
                          client={chatClient}
                          disabled={sending}
                          speaker="Your brain"
                          reading="manuscript"
                          onAction={runAction}
                          onApproval={respondToApproval}
                          onRevise={revise}
                        />
                      ))}
                      <UncitedLookup lookup={lookup} />
                      {stream && (
                        <ChatActivity events={stream.activity} live={sending} />
                      )}
                      {stream?.approvals.map((approval) => (
                        <ApprovalCard
                          key={approval.approvalId}
                          approval={approval}
                          disabled={sending}
                          onDecision={respondToApproval}
                          onRevise={revise}
                        />
                      ))}
                      {sending && stream && (
                        <ChatRunStatus
                          events={stream.activity}
                          writing={!!stream.text}
                        />
                      )}
                      {props.sessionId && !historyFailed && !historyOpening && (
                        <ChatTasks
                          key={props.sessionId}
                          session={props.sessionId}
                          client={chatClient}
                          jobs={
                            trackedJobs?.session === props.sessionId
                              ? trackedJobs.ids
                              : []
                          }
                        />
                      )}
                      {(interrupted ?? recovery) && (
                        <StudioChatInterruption
                          interrupted={interrupted ?? { kind: "unconfirmed" }}
                          recovery={recovery}
                          draftPending={draftPending}
                          restoreBlocked={sending || uploading}
                          onRestore={(retry) => {
                            if (recovery)
                              draftStore.reviewRetry(draftKey, recovery);
                            else draftStore.update(draftKey, retry);
                            focusComposer();
                          }}
                        />
                      )}
                      {error ? (
                        <p
                          className={chatClass(
                            "studio-chat-error",
                            chatLayout.empty,
                            chatLayout.error,
                          )}
                          role="alert"
                        >
                          {error}
                        </p>
                      ) : null}
                      {/* Trailing anchor; the thread scrolls to its own end. */}
                      <div />
                    </div>
                  </div>
                  <StudioChatReviewDialog
                    reviewPrompt={reviewPrompt}
                    sending={sending}
                    uploading={uploading}
                    setReviewPrompt={setReviewPrompt}
                    submitPrompt={submitPrompt}
                  />
                  <Composer
                    awaitingApproval={needsApproval}
                    referenceContext={
                      props.canSearchEntries
                        ? {
                            draftKey,
                            session: chatSessions.currentSession,
                            cards: contextCards,
                          }
                        : undefined
                    }
                    above={
                      <>
                        <ChatDraftSync
                          key={draftKey}
                          store={draftStore}
                          draftKey={draftKey}
                          session={props.sessionId}
                          sync={chatClient.syncChat}
                        />
                        {pendingCount > 1 &&
                          requests.length === pendingCount &&
                          !sending &&
                          props.sessionId && (
                            <BatchReview
                              key={JSON.stringify(requests)}
                              items={requests}
                              decide={(selected, approved) => {
                                if (
                                  !props.sessionId ||
                                  !selected.length ||
                                  hasActiveStream()
                                )
                                  return;
                                const parts = selected.flatMap(
                                  (approval) =>
                                    approvalResponseMessage(approval, approved)
                                      .parts ?? [],
                                );
                                void runStream(props.sessionId, [
                                  { role: "assistant", parts },
                                ]);
                              }}
                            />
                          )}
                        {needsApproval && !sending && (
                          <button
                            type="button"
                            className={chatClass(
                              "studio-chat-review-jump",
                              chatLayout.reviewJump,
                            )}
                            onClick={jumpToApproval}
                          >
                            <span>
                              {pendingCount === 1
                                ? "1 pending approval"
                                : `${pendingCount} pending approvals`}
                            </span>
                            <strong>
                              {pendingCount === 1 ? "Review" : "Review next"} ↑
                            </strong>
                          </button>
                        )}
                        {playbook && (
                          <StudioPlaybookProgress
                            key={playbook.runId}
                            progress={playbook}
                            busy={
                              sending ||
                              uploading ||
                              archiving ||
                              deletion.deleting
                            }
                            onAction={runAction}
                          />
                        )}
                        {draftStore.hasOtherDrafts(draftKey) ? (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={
                              sending || uploading || uploadAttempts.length > 0
                            }
                            onClick={() => draftStore.switchDraft(draftKey)}
                          >
                            {composerHasContent
                              ? "Switch draft"
                              : "Resume draft"}
                          </Button>
                        ) : !playbook &&
                          starters.length > 0 &&
                          !composerHasContent ? (
                          <div
                            data-studio-chat-starters=""
                            className={chatClass(
                              "studio-chat-starters",
                              chatLayout.starters,
                            )}
                            aria-label="Ways to start"
                          >
                            {starters.map((starter) => (
                              <button
                                type="button"
                                key={starter}
                                className={chatClass("", chatLayout.starter)}
                                onClick={() => setDraft(starter)}
                              >
                                {starter}
                              </button>
                            ))}
                          </div>
                        ) : undefined}
                      </>
                    }
                    onJumpToLatest={showJumpToLatest ? jumpToLatest : undefined}
                    draft={draft}
                    sending={sending}
                    uploading={uploading}
                    uploads={uploads}
                    uploadAttempts={uploadAttempts}
                    onRetryUpload={(attempts) => void runUploads(attempts)}
                    onDismissUpload={dismissAttempt}
                    onDraft={setDraft}
                    locked={beside.blocked || archiving || deletion.deleting}
                    onRemoveUpload={(id) =>
                      setUploads((current) =>
                        current.filter((upload) => upload.id !== id),
                      )
                    }
                    voiceKey={draftKey}
                    onFiles={uploadFiles}
                    onSubmit={submit}
                    onStop={hasActiveStream() ? stopActiveStream : undefined}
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
