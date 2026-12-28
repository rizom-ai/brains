import type { RegisteredRouter } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";

/** Carries a question from another page into the composer of a new conversation. */
export function useAskInChat(router: RegisteredRouter): {
  pendingAsk: { id: string; text: string } | null;
  questionHandled: () => void;
  askInChat: (text: string) => void;
} {
  // Only a one-use ticket enters history, never the user's question. A blocked
  // navigation must not edit the destination's composer.
  const [pendingAsk, setPendingAsk] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const askInChat = useCallback(
    (text: string): void => {
      const id = crypto.randomUUID();
      setPendingAsk({ id, text });
      router.history.push(STUDIO_CHAT_ROUTE_PATH, { studioAsk: id });
    },
    [router],
  );
  return {
    pendingAsk,
    questionHandled: (): void => setPendingAsk(null),
    askInChat,
  };
}
