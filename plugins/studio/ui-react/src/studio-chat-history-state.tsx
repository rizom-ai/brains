/** @jsxImportSource react */
import type { ReactElement } from "react";
import { StudioStatus } from "./studio-status";
import { ChatEmptyState } from "./studio-chat-thread";

/**
 * What the thread says before, or instead of, its messages: that the stored
 * history failed to load (with a retry), that it is still opening, or that the
 * conversation is empty.
 */
export function StudioChatHistoryState(props: {
  sessionId: string | null;
  messageCount: number;
  historyFailed: boolean;
  isGone: boolean;
  historyOpening: boolean;
  historyReading: boolean;
  hasStoredHistory: boolean;
  retryHistory: () => void;
}): ReactElement | null {
  const {
    sessionId,
    messageCount,
    historyFailed,
    isGone,
    historyOpening,
    historyReading,
    hasStoredHistory,
    retryHistory,
  } = props;
  if (isGone)
    return (
      <StudioStatus placement="section" className="studio-chat-gone">
        This chat is not open to you. It was deleted, or it is no longer shared
        with you.
      </StudioStatus>
    );
  if (historyFailed)
    return (
      <StudioStatus
        placement="section"
        tone="error"
        onRetry={retryHistory}
        retrying={historyReading}
        retryLabel="Retry conversation"
      >
        {hasStoredHistory ? "Showing previously loaded messages. " : ""}
        Conversation could not be loaded.
      </StudioStatus>
    );
  if (messageCount > 0) return null;
  if (historyOpening && sessionId)
    return (
      <StudioStatus
        tone="busy"
        placement="section"
        className="studio-chat-empty"
      >
        Loading conversation…
      </StudioStatus>
    );
  return <ChatEmptyState />;
}
