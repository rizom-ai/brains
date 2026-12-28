import type { ChatHistoryMessage } from "@brains/contracts/chat";
import { useEffect, useRef, type RefObject } from "react";
import { focusTurn } from "./studio-chat-thread-focus";
import type { ChatSessions } from "./use-chat-sessions";

export interface ChatTurnJump {
  /** Brings a turn of the open conversation into view. */
  jump: (id: string) => void;
  /** Opens a conversation, at the turn the search found in it, if any. */
  selectSession: (session: string) => void;
}

/**
 * Jumping to a turn. In a conversation still to be opened, the jump waits
 * until its history is on screen.
 */
export function useChatTurnJump(input: {
  threadScrollRef: RefObject<HTMLElement | null>;
  sessionId: string | null;
  sessions: ChatSessions;
  historyOpening: boolean;
  visibleMessages: ChatHistoryMessage[];
}): ChatTurnJump {
  const {
    threadScrollRef,
    sessionId,
    sessions: chatSessions,
    historyOpening,
    visibleMessages,
  } = input;
  const { navigateToSession } = chatSessions;
  const jumpTarget = useRef<{ session: string; id: string } | null>(null);
  const jump = (id: string): void => focusTurn(threadScrollRef, id);
  useEffect(() => {
    const target = jumpTarget.current;
    if (
      sessionId !== target?.session ||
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
    sessionId,
    historyOpening,
    visibleMessages,
    chatSessions.conversationsOpen,
  ]);
  const selectSession = (session: string): void => {
    const match = chatSessions.sessions.find(
      (item) => item.id === session,
    )?.match;
    jumpTarget.current = match ? { session, id: match.messageId } : null;
    if (match && sessionId === session && !chatSessions.conversationsOpen) {
      jump(match.messageId);
      jumpTarget.current = null;
    }
    navigateToSession(session);
  };
  return { jump, selectSession };
}
