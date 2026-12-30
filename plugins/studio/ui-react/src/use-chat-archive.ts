import { useAction } from "@brains/app-ui-react";
import { useCallback, type RefObject } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { ChatClient } from "@brains/contracts/chat";
import { studioChatKeys } from "./studio-chat-contracts";
import { errorMessage } from "./studio-chat-errors";

export interface ChatArchiveInput {
  chatClient: Pick<ChatClient, "archiveSession">;
  queryClient: QueryClient;
  sessionId: string | null | undefined;
  draftKey: string;
  /** Archiving reports back only while the same conversation is still open. */
  currentDraftKey: RefObject<string>;
  mountedRef: RefObject<boolean>;
  /** Unsent work — a draft, uploads, a turn in flight — holds the archive. */
  blocked: boolean;
  setSending: (value: boolean) => void;
  setError: (value: string | null) => void;
  navigateToSession: (sessionId: string | undefined, replace: boolean) => void;
}

export interface ChatArchive {
  archiving: boolean;
  archiveCurrent: () => Promise<void>;
  /** Forget an archive in flight; the conversation it belonged to is gone. */
  reset: () => void;
}

/**
 * Archives the open conversation and leaves for a new one.
 *
 * It takes the composer with it — `setSending` while it runs — because a
 * conversation that is going away must not accept another turn on the way out.
 */
export function useChatArchive(input: ChatArchiveInput): ChatArchive {
  const {
    chatClient,
    queryClient,
    sessionId,
    draftKey,
    currentDraftKey,
    mountedRef,
    blocked,
    setSending,
    setError,
    navigateToSession,
  } = input;
  const { run, running, forget } = useAction();

  const archiveCurrent = useCallback(async (): Promise<void> => {
    if (!sessionId || blocked) return;
    const failed = (cause: unknown): string =>
      errorMessage(cause, "Conversation could not be archived");
    const isOpen = (): boolean =>
      mountedRef.current && currentDraftKey.current === draftKey;
    await run(
      async () => {
        setSending(true);
        try {
          await chatClient.archiveSession(sessionId);
          await queryClient.invalidateQueries({
            queryKey: studioChatKeys.sessions,
          });
          if (isOpen()) navigateToSession(undefined, true);
        } catch (cause) {
          if (isOpen()) setError(failed(cause));
          throw cause;
        } finally {
          if (isOpen()) setSending(false);
        }
      },
      { failed },
    );
  }, [
    run,
    chatClient,
    queryClient,
    sessionId,
    draftKey,
    currentDraftKey,
    mountedRef,
    blocked,
    setSending,
    setError,
    navigateToSession,
  ]);

  return { archiving: running, archiveCurrent, reset: forget };
}
