import { useAction } from "@brains/app-ui-react";
import { useCallback, useState, type RefObject } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { ChatClient, ChatSession } from "@brains/contracts/chat";
import { studioChatKeys } from "./studio-chat-contracts";

interface ChatDeleteInput {
  chatClient: Pick<ChatClient, "deleteSession">;
  queryClient: QueryClient;
  sessionId: string | null;
  draftKey: string;
  currentDraftKey: RefObject<string>;
  blocked: boolean;
  setSending: (value: boolean) => void;
  navigateToSession: (sessionId: string | undefined, replace: boolean) => void;
}

export interface ChatDelete {
  confirming: boolean;
  deleting: boolean;
  deleteError: string | null;
  requestDelete: () => void;
  cancelDelete: () => void;
  confirmDelete: () => Promise<void>;
  reset: () => void;
}

/** Deletion is deliberate, scoped to the open session, and never retried automatically. */
export function useChatDelete(input: ChatDeleteInput): ChatDelete {
  const {
    chatClient,
    queryClient,
    sessionId,
    draftKey,
    currentDraftKey,
    blocked,
    setSending,
    navigateToSession,
  } = input;
  /** The draft whose conversation the open question is about. */
  const [asked, ask] = useState<string | null>(null);
  const deleting = useAction();
  const confirming = asked === draftKey;
  const { forget } = deleting;

  const reset = useCallback((): void => {
    forget();
    ask(null);
  }, [forget]);

  const requestDelete = (): void => {
    if (!sessionId || blocked || deleting.running) return;
    deleting.clear();
    ask(draftKey);
  };
  const cancelDelete = (): void => {
    if (!deleting.running) ask(null);
  };
  const confirmDelete = async (): Promise<void> => {
    if (!sessionId || !confirming || blocked) return;
    await deleting.run(
      async ({ current }) => {
        const stillCurrent = (): boolean =>
          current() && currentDraftKey.current === draftKey;
        setSending(true);
        try {
          const result = await chatClient.deleteSession(sessionId);
          if (!result.deleted) throw new Error("Deletion was not acknowledged");
          await queryClient.cancelQueries({
            queryKey: studioChatKeys.messages(sessionId),
          });
          queryClient.removeQueries({
            queryKey: studioChatKeys.messages(sessionId),
          });
          queryClient.setQueriesData<ChatSession[]>(
            { queryKey: studioChatKeys.sessions },
            (sessions) =>
              sessions?.filter((session) => session.id !== sessionId),
          );
          void queryClient.invalidateQueries({
            queryKey: studioChatKeys.sessions,
          });
          if (stillCurrent()) {
            ask(null);
            navigateToSession(undefined, true);
          }
        } finally {
          if (stillCurrent()) setSending(false);
        }
      },
      {
        // A failed request or local reconciliation cannot confirm the visible
        // outcome. Keep that uncertainty explicit without exposing server
        // diagnostics or automatically repeating a destructive operation.
        failed:
          "Deletion could not be confirmed. The conversation may already be deleted. Check history before trying again.",
      },
    );
  };
  return {
    confirming,
    deleting: deleting.running,
    deleteError: deleting.failure ?? null,
    requestDelete,
    cancelDelete,
    confirmDelete,
    reset,
  };
}
