/** @jsxImportSource react */
import type { ChatCard, ChatClient } from "@brains/contracts/chat";
import type { QueryClient } from "@tanstack/react-query";
import type {
  FormEvent,
  ReactElement,
  ReactNode,
  RefObject,
  UIEventHandler,
} from "react";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import { chatStarters } from "./chat-mentions";
import type { ChatPageProps, useChatPage } from "./chat-page";
import { reviewQueue } from "./studio-chat-batch";
import { Composer } from "./studio-chat-composer";
import { ChatComposerAbove } from "./studio-chat-composer-above";
import {
  studioChatKeys,
  type ChatSuggestedAction,
} from "./studio-chat-contracts";
import { DocumentEditor } from "./studio-chat-document";
import { ChatManuscript } from "./studio-chat-manuscript";
import { StudioChatReviewDialog } from "./studio-chat-review-dialog";
import { Takeaways } from "./studio-chat-takeaways";
import { TaskCenter } from "./studio-chat-tasks";
import { StudioChatThreadHead } from "./studio-chat-thread-head";
import type { ChatArchive } from "./use-chat-archive";
import type { ChatCanvas } from "./use-chat-canvas";
import type { ChatDelete } from "./use-chat-delete";
import type { ChatDraft } from "./use-chat-draft";
import type { ChatAttaching } from "./use-chat-handoff";
import type { ChatReadersState } from "./use-chat-readers";
import type { ChatSessions } from "./use-chat-sessions";
import type { ChatStream } from "./use-chat-stream";
import type { ChatThread } from "./use-chat-thread";
import type { ChatUploads } from "./use-chat-uploads";

/**
 * The open conversation: its head, the canvas, the thread and the composer,
 * and what sending, staging and revising a message do. What outlives it, such
 * as the answer in flight while a room is open, belongs to the workspace.
 */
export function StudioChatConversation(
  props: Pick<
    ChatPageProps,
    | "sessionId"
    | "types"
    | "workspaces"
    | "studioBasePath"
    | "navigate"
    | "selectWorkspace"
  > & {
    /** What a project review offers next, below its answer. */
    projectWork?: ReactNode;
    roomId: string | null | undefined;
    canSearchEntries: boolean | undefined;
    noteAudiences: string[] | undefined;
    chatClient: ChatClient;
    queryClient: QueryClient;
    mountedRef: RefObject<boolean>;
    chatSessions: ChatSessions;
    readers: ChatReadersState;
    beside: Pick<
      ReturnType<typeof useChatPage>,
      "blocked" | "viewing" | "goBack"
    >;
    composer: ChatDraft;
    uploading: ChatUploads;
    /** The item the question is about, while it is not attached. */
    attaching: ChatAttaching | undefined;
    run: ChatStream;
    thread: ChatThread;
    canvas: ChatCanvas;
    archive: ChatArchive;
    deletion: ChatDelete;
    /** Archiving and deleting wait while there is work to lose. */
    archiveBlocked: boolean;
    composerHasContent: boolean;
    draftPending: boolean;
    canMakeNotes: boolean;
    lookup: string;
    resolvedApprovals: ReadonlySet<ChatCard>;
    pendingCount: number;
    needsApproval: boolean;
    jumpToApproval: () => void;
    /** A message held back while actions await approval. */
    reviewPrompt: string | null;
    setReviewPrompt: (prompt: string | null) => void;
    threadScrollRef: RefObject<HTMLDivElement | null>;
    onThreadScroll: UIEventHandler<HTMLDivElement>;
    /** Leads to the end of the thread, when the reader is away from it. */
    onJumpToLatest: (() => void) | undefined;
    jump: (id: string) => void;
    focusComposer: () => void;
  },
): ReactElement {
  const {
    chatClient,
    queryClient,
    mountedRef,
    chatSessions,
    readers,
    beside,
    run,
    thread,
    deletion,
    archiveBlocked,
    composerHasContent,
    draftPending,
    canMakeNotes,
    lookup,
    resolvedApprovals,
    pendingCount,
    needsApproval,
    jumpToApproval,
    reviewPrompt,
    setReviewPrompt,
    threadScrollRef,
    onThreadScroll,
    jump,
    focusComposer,
  } = props;
  const { navigateToSession } = chatSessions;
  const {
    draftStore,
    draftKey,
    currentDraftKey,
    draft,
    uploads,
    setDraft,
    setUploads,
  } = props.composer;
  const { uploading, uploadAttempts, runUploads, uploadFiles, dismissAttempt } =
    props.uploading;
  const {
    stream,
    sending,
    error,
    interrupted,
    setError,
    submitPrompt,
    runSuggestedAction,
    hasActiveStream,
    stopActiveStream,
  } = run;
  const {
    visibleMessages,
    playbook,
    contextCards,
    uploads: sentFiles,
    historyFailed,
    historyOpening,
  } = thread;
  const { canvas, canvasOpen } = props.canvas;
  const { archiving, archiveCurrent } = props.archive;
  const marks = chatSessions.sessionControls.marks;
  const bookmarks = marks.bookmarks
    .filter(([thread]) => thread === props.sessionId)
    .map(([, id]) => id);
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
      props.attaching ||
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
  const privateHandoff =
    props.sessionId &&
    !props.roomId &&
    chatSessions.currentSession?.id === props.sessionId &&
    !chatSessions.currentSession.shared &&
    chatSessions.currentSession.contextHandoff?.sourceId === "studio-library"
      ? chatSessions.currentSession.contextHandoff
      : null;
  // Ways to start sit above the composer while the conversation is empty.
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
  return (
    <>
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
        onAccount={() => props.selectWorkspace(STUDIO_ACCOUNT_WORKSPACE_ID)}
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
      <ChatManuscript
        privateReview={
          !!readers.readers?.owned && !readers.readers.sharing && !props.roomId
        }
        sessionId={props.sessionId}
        roomId={props.roomId}
        types={props.types}
        workspaces={props.workspaces}
        studioBasePath={props.studioBasePath}
        navigate={props.navigate}
        noteAudiences={props.noteAudiences}
        chatClient={chatClient}
        chatSessions={chatSessions}
        thread={thread}
        run={run}
        draft={props.composer}
        threadScrollRef={threadScrollRef}
        onThreadScroll={onThreadScroll}
        bookmarks={bookmarks}
        lookup={lookup}
        resolvedApprovals={resolvedApprovals}
        needsApproval={needsApproval}
        canMakeNotes={canMakeNotes}
        privateHandoff={privateHandoff}
        uploading={uploading}
        draftPending={draftPending}
        stageBlocked={stageBlocked}
        stagePrompt={stagePrompt}
        sendPrompt={sendPrompt}
        runAction={runAction}
        branch={branch}
        revise={revise}
        focusComposer={focusComposer}
      />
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
            {props.projectWork}
            <ChatComposerAbove
              chatClient={chatClient}
              sessionId={props.sessionId}
              draft={props.composer}
              uploads={props.uploading}
              run={run}
              requests={requests}
              pendingCount={pendingCount}
              needsApproval={needsApproval}
              jumpToApproval={jumpToApproval}
              playbook={playbook}
              leaving={archiving || deletion.deleting}
              runAction={runAction}
              composerHasContent={composerHasContent}
              starters={starters}
            />
          </>
        }
        onJumpToLatest={props.onJumpToLatest}
        draft={draft}
        sending={sending}
        uploading={uploading}
        uploads={uploads}
        uploadAttempts={uploadAttempts}
        attaching={props.attaching}
        onRetryUpload={(attempts) => void runUploads(attempts)}
        onDismissUpload={dismissAttempt}
        onDraft={setDraft}
        locked={beside.blocked || archiving || deletion.deleting}
        lockedLabel={
          beside.blocked
            ? "Page not ready"
            : deletion.deleting
              ? "Deleting…"
              : undefined
        }
        onRemoveUpload={(id) =>
          setUploads((current) => current.filter((upload) => upload.id !== id))
        }
        voiceKey={draftKey}
        onFiles={uploadFiles}
        onSubmit={submit}
        onStop={hasActiveStream() ? stopActiveStream : undefined}
      />
    </>
  );
}
