/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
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
  historyOpening: boolean;
  historyReading: boolean;
  hasStoredHistory: boolean;
  retryHistory: () => void;
}): ReactElement {
  const {
    sessionId,
    messageCount,
    historyFailed,
    historyOpening,
    historyReading,
    hasStoredHistory,
    retryHistory,
  } = props;
  return (
    <>
      {historyFailed && (
        <section role="alert">
          <p>
            {hasStoredHistory ? "Showing previously loaded messages. " : ""}
            Conversation could not be loaded.
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={historyReading}
            onClick={retryHistory}
          >
            Retry conversation
          </Button>
        </section>
      )}
      {historyOpening && sessionId && messageCount === 0 ? (
        <p className={chatClass("studio-chat-empty", chatLayout.empty)}>
          Opening conversation…
        </p>
      ) : null}
      {!historyFailed &&
      (!sessionId || !historyOpening) &&
      messageCount === 0 ? (
        <ChatEmptyState />
      ) : null}
    </>
  );
}
