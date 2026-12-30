import { useAction } from "@brains/app-ui-react";
import { useCallback, useEffect } from "react";
import type { ChatClient } from "@brains/contracts/chat";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import { errorMessage } from "./studio-chat-errors";
import { historyEntry } from "./tab-places";

export interface ChatHandoffInput {
  chatClient: Pick<ChatClient, "openContextSession">;
  handoff: StudioChatHandoff | null | undefined;
  /** Whether a new conversation is open, rather than another one or a room. */
  isNew: boolean;
  apiPath: string | undefined;
  draftStore: StudioChatDraftStore;
  draftKey: string;
  /** What the question in the composer is about, while it is not attached. */
  waiting: StudioChatHandoff | undefined;
  navigateToSession: (
    sessionId: string | undefined,
    preserveWork: boolean,
  ) => void;
}

/** The item a question waits for; it is not sent before that is attached. */
export interface ChatAttaching {
  label: string;
  /** Why it could not be attached. */
  failure: string | undefined;
  retry: () => void;
  /** Ask without it. */
  drop: () => void;
}

/**
 * Turns an operator handoff into a conversation: puts its prompt in the
 * composer as a question about the item, opens a context session for that item,
 * and moves the question to the conversation the server names.
 *
 * The question itself remembers what it is about, so an item left behind while
 * it was being attached is taken up again when the question is back in view.
 * A handoff belongs to one entry in the browser's history and is taken up once
 * for it. Opening the item again makes a new entry, so it is attached again;
 * going back to an old one leads no one on to the item's conversation.
 */
export function useChatHandoff(
  input: ChatHandoffInput,
): ChatAttaching | undefined {
  const {
    chatClient,
    handoff,
    isNew,
    apiPath,
    draftStore,
    draftKey,
    waiting,
    navigateToSession,
  } = input;
  const visit = historyEntry();
  const { run, forget, failure } = useAction();
  const item = isNew ? waiting : undefined;

  const attach = useCallback(
    (about: StudioChatHandoff): void => {
      void run(
        async ({ current }) => {
          const { conversationId } = await chatClient.openContextSession({
            version: 1,
            sourceId: about.sourceId,
            itemId: about.itemId,
            titleSeed: about.label,
          });
          if (!current()) return;
          draftStore.attached(
            draftKey,
            studioChatDraftKey(apiPath, conversationId),
          );
          navigateToSession(conversationId, true);
        },
        {
          failed: (cause) =>
            errorMessage(cause, "Context could not be attached"),
        },
      );
    },
    [run, chatClient, draftStore, draftKey, apiPath, navigateToSession],
  );

  useEffect(() => {
    if (!handoff || !isNew) return;
    // A page without named entries tells handoffs apart by their item.
    const { sourceId, itemId } = handoff;
    const from = visit ?? JSON.stringify([sourceId, itemId]);
    draftStore.bringItem(draftKey, handoff, from);
  }, [handoff, isNew, visit, draftStore, draftKey]);

  useEffect(() => {
    if (!item) return undefined;
    attach(item);
    return forget;
  }, [item]);

  return (
    item && {
      label: item.label,
      failure,
      retry: (): void => attach(item),
      drop: (): void => draftStore.update(draftKey, { handoff: undefined }),
    }
  );
}
