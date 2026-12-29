/** @jsxImportSource react */
import type { ChatCard, ChatClient, ChatSession } from "@brains/contracts/chat";
import type { ReactElement, RefObject, UIEventHandler } from "react";
import { studioEntityPath } from "../../src/studio-paths";
import type { ChatPageProps } from "./chat-page";
import { PrivateSelection } from "./private-selection";
import { ChatActivity, ChatRunStatus } from "./studio-chat-activity";
import type { ChatSuggestedAction } from "./studio-chat-contracts";
import { StudioChatHistoryState } from "./studio-chat-history-state";
import { StudioChatInterruption } from "./studio-chat-interruption";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { MessageActions } from "./studio-chat-message-actions";
import { ReplyContext } from "./studio-chat-result";
import { ChatTasks } from "./studio-chat-tasks";
import { ApprovalCard, ChatTurn } from "./studio-chat-thread";
import { UncitedLookup } from "./studio-chat-uncited-lookup";
import type { ChatDraft } from "./use-chat-draft";
import type { ChatSessions } from "./use-chat-sessions";
import type { ChatStream } from "./use-chat-stream";
import type { ChatThread } from "./use-chat-thread";

/**
 * The scrolling thread: what the conversation is about, its turns with what
 * can be done with each, and how the answer in flight is going.
 */
export function ChatManuscript(
  props: Pick<
    ChatPageProps,
    "sessionId" | "types" | "workspaces" | "studioBasePath" | "navigate"
  > & {
    roomId: string | null | undefined;
    noteAudiences: string[] | undefined;
    chatClient: ChatClient;
    chatSessions: ChatSessions;
    thread: ChatThread;
    run: ChatStream;
    draft: ChatDraft;
    threadScrollRef: RefObject<HTMLDivElement | null>;
    onThreadScroll: UIEventHandler<HTMLDivElement>;
    bookmarks: string[];
    /** The words to look up where the latest reply cites no source. */
    lookup: string;
    resolvedApprovals: ReadonlySet<ChatCard>;
    needsApproval: boolean;
    canMakeNotes: boolean;
    /** The selection from the library that a private chat is about. */
    privateReview?: boolean;
    privateHandoff: NonNullable<ChatSession["contextHandoff"]> | null;
    uploading: boolean;
    draftPending: boolean;
    stageBlocked: boolean;
    stagePrompt: (text: string) => void;
    sendPrompt: (text: string) => Promise<void>;
    runAction: (action: ChatSuggestedAction) => Promise<void>;
    branch: (messageId: string) => Promise<void>;
    revise: (title: string) => void;
    focusComposer: () => void;
  },
): ReactElement {
  const {
    chatClient,
    chatSessions,
    threadScrollRef,
    onThreadScroll,
    bookmarks,
    lookup,
    resolvedApprovals,
    needsApproval,
    canMakeNotes,
    privateHandoff,
    uploading,
    draftPending,
    stageBlocked,
    stagePrompt,
    sendPrompt,
    runAction,
    branch,
    revise,
    focusComposer,
  } = props;
  const { marks } = chatSessions.sessionControls;
  const { draftStore, draftKey } = props.draft;
  const {
    pendingMessages,
    stream,
    activityByMessage,
    trackedJobs,
    sending,
    error,
    interrupted,
    respondToApproval,
  } = props.run;
  const {
    visibleMessages,
    playbook,
    historyFailed,
    isGone,
    historyOpening,
    historyReading,
    hasStoredHistory,
    retryHistory,
  } = props.thread;
  const post = props.types.find(
    (type) =>
      type.entityType === "post" && type.capabilities.canCreate && type.hasBody,
  );
  const recovery =
    interrupted?.retry || sending ? undefined : draftStore.retry(draftKey);
  const lastSelectionQuestion = privateHandoff
    ? visibleMessages
        .slice()
        .reverse()
        .find((message) => message.role === "user")
    : undefined;
  return (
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
        className={chatClass("studio-chat-manuscript", chatLayout.manuscript)}
      >
        {props.sessionId && !props.roomId && privateHandoff && (
          <PrivateSelection
            key={JSON.stringify([props.sessionId, lastSelectionQuestion?.id])}
            session={props.sessionId}
            id={privateHandoff.itemId}
            workspaces={props.workspaces}
            navigate={props.navigate}
            question={lastSelectionQuestion?.content ?? ""}
          />
        )}
        {(!privateHandoff || historyFailed || historyOpening || isGone) && (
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
                linked={chatSessions.currentSession?.contextHandoff?.titleSeed}
              />
            }
            menu={
              props.sessionId &&
              message.content.trim() &&
              !message.cards?.some((card) => resolvedApprovals.has(card)) &&
              !pendingMessages.includes(message) &&
              message.id !== stream?.messageId ? (
                <MessageActions
                  preferenceSession={
                    props.privateReview ? props.sessionId : null
                  }
                  message={message}
                  previous={visibleMessages[index - 1]}
                  writing={{
                    note: canMakeNotes ? props.noteAudiences : undefined,
                    post: post?.noteDraftAudiences,
                    open: (type, id) =>
                      props.navigate(
                        studioEntityPath(props.studioBasePath, type, id),
                        { preserveWork: true },
                      ),
                  }}
                  disabled={stageBlocked}
                  onDraft={stagePrompt}
                  bookmarked={bookmarks.includes(message.id)}
                  toggleBookmark={() => {
                    if (props.sessionId)
                      marks.toggleBookmark(props.sessionId, message.id);
                  }}
                  onRegenerate={
                    needsApproval ||
                    playbook ||
                    draftPending ||
                    message.cards?.some((card) => card.kind === "tool-approval")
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
        {stream && <ChatActivity events={stream.activity} live={sending} />}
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
          <ChatRunStatus events={stream.activity} writing={!!stream.text} />
        )}
        {props.sessionId && !historyFailed && !historyOpening && (
          <ChatTasks
            key={props.sessionId}
            session={props.sessionId}
            client={chatClient}
            jobs={
              trackedJobs?.session === props.sessionId ? trackedJobs.ids : []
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
              if (recovery) draftStore.reviewRetry(draftKey, recovery);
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
  );
}
