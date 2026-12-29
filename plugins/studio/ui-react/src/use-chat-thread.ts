import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChatApiError,
  type ChatCard,
  type ChatClient,
  type ChatHistoryMessage,
  type PlaybookProgress,
} from "@brains/contracts/chat";
import {
  streamAssistantMessage,
  type StudioChatStreamState,
} from "./chat-workspace-model";
import { retryChatRead } from "./chat-recovery";
import { studioChatKeys } from "./studio-chat-contracts";

export interface ChatThreadInput {
  chatClient: Pick<ChatClient, "getThread">;
  sessionId: string | null | undefined;
  sending: boolean;
  /** The optimistic copy of a turn the server has not confirmed yet. */
  pendingMessages: ChatHistoryMessage[];
  stream: StudioChatStreamState | null;
  /** Others write in it too, so it is read again now and then. */
  isShared?: boolean | undefined;
}

const SHARED_REFRESH_MS = 5_000;

/** It was deleted, or its owner no longer shares it. */
const isGone = (error: unknown): boolean =>
  error instanceof ChatApiError && error.status === 404;

export interface ChatThread {
  playbook: PlaybookProgress | undefined;
  /** Stored history, the optimistic copy, and the live stream, in order. */
  visibleMessages: ChatHistoryMessage[];
  /** The cards the context panel shows beside the thread. */
  contextCards: ChatCard[];
  /** The files sent in the conversation, oldest first. */
  uploads: { filename: string }[];
  /** The stored history could not be read. */
  historyFailed: boolean;
  /** It was deleted, or its owner no longer shares it with them. */
  isGone: boolean;
  /** Waiting on the first read of the stored history. */
  historyOpening: boolean;
  /** A read is in flight, so a retry would be a second one. */
  historyReading: boolean;
  /** Some history did arrive, so a later failure is not a blank thread. */
  hasStoredHistory: boolean;
  retryHistory: () => void;
}

/**
 * Assembles what the thread shows out of the three things that can say it:
 * the stored history, the optimistic copy of a turn in flight, and the stream
 * producing the answer right now.
 *
 * History is not fetched while an optimistic copy stands. A newly accepted
 * session already has a copy of its first turn, and refetching mid-stream
 * would show the reader a thread that briefly lost the message they just sent.
 */
export function useChatThread(input: ChatThreadInput): ChatThread {
  const { chatClient, sessionId, sending, pendingMessages, stream } = input;

  const messagesQuery = useQuery({
    queryKey: studioChatKeys.messages(sessionId ?? ""),
    queryFn: () => chatClient.getThread(sessionId ?? ""),
    retry: retryChatRead,
    refetchInterval: ({ state }) =>
      input.isShared && !isGone(state.error) ? SHARED_REFRESH_MS : false,
    enabled:
      sessionId !== null &&
      sessionId !== undefined &&
      !sending &&
      pendingMessages.length === 0,
  });
  // What was read before is not theirs to keep reading.
  const storedMessages = isGone(messagesQuery.error)
    ? []
    : (messagesQuery.data?.messages ?? []);

  const visibleMessages = useMemo(() => {
    const next = [...storedMessages, ...pendingMessages];
    if (stream && (stream.text || stream.cards.length > 0)) {
      next.push(streamAssistantMessage(stream));
    }
    // Older transcripts stored playbook instructions alongside citations.
    return next.map((message) => {
      if (
        !message.cards?.some(
          (card) =>
            card.kind === "sources" &&
            card.sources.some((source) => source.source === "active-playbook"),
        )
      )
        return message;
      const cards = message.cards.flatMap((card): ChatCard[] => {
        if (card.kind !== "sources") return [card];
        const sources = card.sources.filter(
          (source) => source.source !== "active-playbook",
        );
        return sources.length ? [{ ...card, sources }] : [];
      });
      return { ...message, cards };
    });
  }, [pendingMessages, storedMessages, stream]);

  const contextCards = useMemo(
    () =>
      visibleMessages.flatMap((message) =>
        (message.cards ?? []).filter(
          (card) => card.kind === "sources" || card.kind === "attachment",
        ),
      ),
    [visibleMessages],
  );

  const uploads = useMemo(
    () =>
      visibleMessages.flatMap((message) =>
        (message.attachments ?? []).map((attachment) => ({
          filename: attachment.filename,
        })),
      ),
    [visibleMessages],
  );

  return {
    visibleMessages,
    playbook: messagesQuery.data?.playbook,
    contextCards,
    uploads,
    historyFailed: messagesQuery.error !== null,
    isGone: isGone(messagesQuery.error),
    historyOpening: messagesQuery.isPending,
    historyReading: messagesQuery.isFetching,
    hasStoredHistory: storedMessages.length > 0,
    retryHistory: (): void => void messagesQuery.refetch(),
  };
}
