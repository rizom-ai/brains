import {
  coerceConversationMetadata,
  getStoredMessageCards,
  groupRecordsOf,
  heldMessageIds,
  type InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  CHAT_SHARING_METADATA_KEY,
  chatContextHandoffRequestSchema,
  chatSharingSchema,
  guestInterfaceType,
  type ChatContextHandoffRequest,
  type ChatSharing,
} from "@brains/contracts/chat";

type ConversationService = InterfaceRuntime["conversations"];
export type WebChatConversation = NonNullable<
  Awaited<ReturnType<ConversationService["get"]>>
>;

export interface WebChatConversationAccess {
  permissionLevel: UserPermissionLevel;
  personId?: string;
  userId?: string;
  /** The people groups they are in now. */
  groupIds?: readonly string[];
}

/** Who else a chat's owner lets read and continue it. */
export function sharingOf(
  conversation: Pick<WebChatConversation, "metadata">,
): ChatSharing | null {
  const parsed = chatSharingSchema.safeParse(
    coerceConversationMetadata(conversation.metadata)[
      CHAT_SHARING_METADATA_KEY
    ],
  );
  return parsed.success ? parsed.data : null;
}

/** The entry or Inbox item a chat began from. */
export function contextHandoffOf(
  conversation: Pick<WebChatConversation, "metadata"> | null,
): ChatContextHandoffRequest | undefined {
  const parsed = chatContextHandoffRequestSchema.safeParse(
    coerceConversationMetadata(conversation?.metadata)["contextHandoff"],
  );
  return parsed.success ? parsed.data : undefined;
}

/** A chat from before chats had owners is the admins'. */
export function ownsConversation(
  conversation: Pick<WebChatConversation, "personId">,
  access: WebChatConversationAccess,
): boolean {
  return conversation.personId
    ? conversation.personId === access.personId
    : access.permissionLevel === "admin";
}

function isSharedWith(
  sharing: ChatSharing | null,
  access: WebChatConversationAccess,
): boolean {
  switch (sharing?.kind) {
    case "team":
      return true;
    case "group":
      return access.groupIds?.includes(sharing.groupId) ?? false;
    case "people":
      return (
        access.personId !== undefined &&
        sharing.personIds.includes(access.personId)
      );
    case undefined:
      return false;
  }
}

/**
 * Whether they may read a chat and go on with it: their own, or one its owner
 * shared with them. An admin sees no more of other people's chats than anyone.
 */
export function canAccessBrowserConversation(
  conversation: WebChatConversation | null,
  access: WebChatConversationAccess,
  interfaceType: string,
): conversation is WebChatConversation {
  if (
    conversation?.interfaceType === guestInterfaceType ||
    conversation?.interfaceType !== interfaceType ||
    access.permissionLevel === "public"
  )
    return false;
  return (
    ownsConversation(conversation, access) ||
    isSharedWith(sharingOf(conversation), access)
  );
}

/** Enough for the whole of any chat. */
export const ALL_MESSAGES = 100_000;

/** What someone other than the owner reads of a chat, from the beginning. */
export function withoutHeldMessages<
  T extends { id: string; role: string; metadata?: unknown },
>(messages: readonly T[]): T[] {
  const held = heldMessageIds(messages);
  return messages.filter(({ id }) => !held.has(id));
}

/** The groups whose own records an approval request in this chat showed. */
export async function approvalGroupRecords(
  conversations: ConversationService,
  conversationId: string,
  approvalId: string,
): Promise<string[]> {
  const messages = await conversations.getMessages(conversationId, {
    limit: ALL_MESSAGES,
  });
  return [
    ...new Set(
      messages
        .filter(({ metadata }) =>
          getStoredMessageCards(metadata).some(({ id }) => id === approvalId),
        )
        .flatMap(groupRecordsOf),
    ),
  ];
}

/** History and branching use the same window of up to 100 visible messages. */
export async function recentChatMessages(
  conversations: ConversationService,
  conversationId: string,
  isOwner: boolean,
): Promise<Awaited<ReturnType<ConversationService["getMessages"]>>> {
  const windowSize = 100;
  let limit = windowSize;
  for (;;) {
    const stored = await conversations.getMessages(conversationId, { limit });
    if (isOwner) return stored;
    const visible = withoutHeldMessages(stored);
    if (
      visible.length >= windowSize ||
      stored.length < limit ||
      limit === ALL_MESSAGES
    )
      return visible.slice(-windowSize);
    // Widen the same suffix, not separate pages: a question and its answer
    // can straddle the boundary and must be classified together.
    limit = Math.min(limit * 2, ALL_MESSAGES);
  }
}
