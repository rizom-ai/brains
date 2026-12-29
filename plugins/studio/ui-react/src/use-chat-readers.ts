import type {
  ChatClient,
  ChatReaders,
  ChatSharing,
} from "@brains/contracts/chat";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { retryChatRead } from "./chat-recovery";
import { studioChatKeys } from "./studio-chat-contracts";

export interface ChatReadersState {
  /** Undefined for a chat that has not begun, or while it is not known. */
  readers: ChatReaders | undefined;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  share: (sharing: ChatSharing | null) => Promise<void>;
}

const REFRESH_MS = 15_000;

/** Who reads the open chat, and the dialog that says so and changes it. */
export function useChatReaders(input: {
  chatClient: Pick<ChatClient, "getReaders" | "shareSession">;
  sessionId: string | null;
}): ChatReadersState {
  const { chatClient, sessionId } = input;
  const queryClient = useQueryClient();
  const [isOpen, setOpen] = useState(false);
  useEffect(() => setOpen(false), [sessionId]);
  const query = useQuery({
    queryKey: studioChatKeys.readers(sessionId ?? ""),
    queryFn: () => chatClient.getReaders(sessionId ?? ""),
    enabled: sessionId !== null,
    retry: retryChatRead,
    refetchInterval: ({ state }) =>
      state.data?.sharing && !state.error ? REFRESH_MS : false,
  });
  return {
    // A chat that is no longer theirs to read says nothing of who reads it.
    readers: query.error ? undefined : query.data,
    isOpen,
    open: (): void => {
      setOpen(true);
      // How much stays with the owner has changed with every answer since.
      void query.refetch();
    },
    close: (): void => setOpen(false),
    share: async (sharing): Promise<void> => {
      if (!sessionId) return;
      queryClient.setQueryData(
        studioChatKeys.readers(sessionId),
        await chatClient.shareSession(sessionId, sharing),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: studioChatKeys.sessions }),
        queryClient.invalidateQueries({
          queryKey: studioChatKeys.messages(sessionId),
        }),
      ]);
    },
  };
}
