/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ChatClient, PlaybookProgress } from "@brains/contracts/chat";
import type { ReactElement } from "react";
import { approvalResponseMessage } from "./chat-workspace-model";
import { BatchReview, type reviewQueue } from "./studio-chat-batch";
import type { ChatSuggestedAction } from "./studio-chat-contracts";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { ChatDraftSync } from "./studio-chat-sync";
import { StudioPlaybookProgress } from "./studio-playbook-progress";
import type { ChatDraft } from "./use-chat-draft";
import type { ChatStream } from "./use-chat-stream";
import type { ChatUploads } from "./use-chat-uploads";

/**
 * Just above the composer: approvals to review, the playbook being followed,
 * another draft to return to, and ways to start an empty conversation.
 */
export function ChatComposerAbove(props: {
  chatClient: ChatClient;
  sessionId: string | null;
  draft: ChatDraft;
  uploads: ChatUploads;
  run: ChatStream;
  /** Every pending approval that can be decided together. */
  requests: ReturnType<typeof reviewQueue>;
  pendingCount: number;
  needsApproval: boolean;
  jumpToApproval: () => void;
  playbook: PlaybookProgress | undefined;
  /** The conversation is being archived or deleted. */
  leaving: boolean;
  runAction: (action: ChatSuggestedAction) => Promise<void>;
  composerHasContent: boolean;
  starters: string[];
}): ReactElement {
  const {
    chatClient,
    requests,
    pendingCount,
    needsApproval,
    jumpToApproval,
    playbook,
    runAction,
    composerHasContent,
    starters,
  } = props;
  const { draftStore, draftKey, setDraft } = props.draft;
  const { uploading, uploadAttempts } = props.uploads;
  const { sending, hasActiveStream, runStream } = props.run;
  return (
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
              if (!props.sessionId || !selected.length || hasActiveStream())
                return;
              const parts = selected.flatMap(
                (approval) =>
                  approvalResponseMessage(approval, approved).parts ?? [],
              );
              void runStream(props.sessionId, [{ role: "assistant", parts }]);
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
          <strong>{pendingCount === 1 ? "Review" : "Review next"} ↑</strong>
        </button>
      )}
      {playbook && (
        <StudioPlaybookProgress
          key={playbook.runId}
          progress={playbook}
          busy={sending || uploading || props.leaving}
          onAction={runAction}
        />
      )}
      {draftStore.hasOtherDrafts(draftKey) ? (
        <Button
          type="button"
          variant="ghost"
          disabled={sending || uploading || uploadAttempts.length > 0}
          onClick={() => draftStore.switchDraft(draftKey)}
        >
          {composerHasContent ? "Switch draft" : "Resume draft"}
        </Button>
      ) : !playbook && starters.length > 0 && !composerHasContent ? (
        <div
          data-studio-chat-starters=""
          className={chatClass("studio-chat-starters", chatLayout.starters)}
          role="group"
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
  );
}
