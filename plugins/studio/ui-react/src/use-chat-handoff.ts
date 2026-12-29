import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import type { ChatClient } from "@brains/contracts/chat";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { errorMessage } from "./studio-chat-errors";

export interface ChatHandoffInput {
  chatClient: Pick<ChatClient, "openContextSession">;
  handoff: StudioChatHandoff | null | undefined;
  sessionId: string | null | undefined;
  apiPath: string | undefined;
  draftStore: StudioChatDraftStore;
  draftKey: string;
  currentDraftKey: RefObject<string>;
  mountedRef: RefObject<boolean>;
  setDraft: (text: string) => void;
  setError: (value: string | null) => void;
  navigateToSession: (sessionId: string | undefined, replace: boolean) => void;
}

/**
 * Turns an operator handoff into a conversation: seeds the composer with the
 * prompt, opens a context session for the item, and moves the draft over to
 * the conversation the server names.
 *
 * One handoff is acted on once. The source and item make the key, so a rerender
 * with the same handoff object — or a different one — is distinguished by what
 * it points at rather than by identity. After a failure the reader can retry by
 * opening the item again: the key is cleared once the failed handoff is gone, as
 * clearing it at once would repeat the request, and replace the composer's text,
 * on the next render. A success leaves it set, because the draft has moved and
 * reopening the same item would seed a second conversation.
 */
export function useChatHandoff(input: ChatHandoffInput): void {
  const {
    chatClient,
    handoff,
    sessionId,
    apiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    setDraft,
    setError,
    navigateToSession,
  } = input;
  const handledRef = useRef<string | null>(null);
  const failedRef = useRef(false);

  useEffect(() => {
    if (!handoff && failedRef.current) {
      failedRef.current = false;
      handledRef.current = null;
    }
    if (!handoff || sessionId) return;
    const handoffKey = `${handoff.sourceId}\u0000${handoff.itemId}`;
    if (handledRef.current === handoffKey) return;
    handledRef.current = handoffKey;
    failedRef.current = false;
    setDraft(handoff.prompt);
    setError(null);
    const stillOurs = (): boolean =>
      mountedRef.current === true &&
      currentDraftKey.current === draftKey &&
      handledRef.current === handoffKey;
    void chatClient
      .openContextSession({
        version: 1,
        sourceId: handoff.sourceId,
        itemId: handoff.itemId,
        titleSeed: handoff.label,
      })
      .then(({ conversationId }) => {
        if (!stillOurs()) return;
        draftStore.adopt(draftKey, studioChatDraftKey(apiPath, conversationId));
        navigateToSession(conversationId, true);
      })
      .catch((cause: unknown) => {
        if (!stillOurs()) return;
        failedRef.current = true;
        setError(errorMessage(cause, "Context could not be attached"));
      });
  }, [
    chatClient,
    handoff,
    sessionId,
    apiPath,
    draftStore,
    draftKey,
    currentDraftKey,
    mountedRef,
    setDraft,
    setError,
    navigateToSession,
  ]);
}
