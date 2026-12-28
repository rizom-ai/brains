import type { AuthPrincipal } from "@brains/contracts";
import { createExternalActorId } from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  buildCoalescedInput,
  buildMessageActorMetadata,
  buildMessageSourceMetadata,
  type ConversationMessageActor,
} from "@brains/sdk/internal/interface-runtime";
import {
  getSpaceId,
  getThreadIdParts,
  type RoutedThread,
} from "./discord-routing";

interface ChatActorInput {
  userId: string;
  userName: string;
  fullName: string;
  isBot: boolean | string;
}

interface ChatMetadataMessage {
  id: string;
  author: ChatActorInput;
}

interface ChatMetadataActionEvent {
  actionId: string;
  value?: string | undefined;
  messageId: string;
  user: ChatActorInput;
}

interface ChatCoalescedContext {
  skipped: Array<{
    id: string;
    text: string;
    author: { fullName: string; userName: string };
  }>;
}

export function getChatConversationId(
  platform: string,
  threadId: string,
): string {
  return `${platform}-${threadId}`;
}

export function buildChatCoalescedAgentInput(
  message: string,
  context?: ChatCoalescedContext,
): { message: string; metadata?: Record<string, unknown> } {
  const coalesced = buildCoalescedInput({
    message,
    skippedMessages: (context?.skipped ?? []).map((skippedMessage) => ({
      id: skippedMessage.id,
      text: skippedMessage.text,
      authorName:
        skippedMessage.author.fullName || skippedMessage.author.userName,
    })),
  });
  return coalesced.metadata
    ? { message: coalesced.message, metadata: { ...coalesced.metadata } }
    : { message: coalesced.message };
}

export function buildChatUserMessageMetadata(
  platform: string,
  thread: RoutedThread,
  channelName: string,
  message: ChatMetadataMessage,
  fromTeam: boolean,
  metadata?: Record<string, unknown>,
  principal?: AuthPrincipal,
): Record<string, unknown> {
  return {
    actor: buildChatActorMetadata(
      platform,
      {
        userId: message.author.userId,
        userName: message.author.userName,
        fullName: message.author.fullName,
        isBot: message.author.isBot,
      },
      principal,
    ),
    source: buildChatSourceMetadata(thread, {
      messageId: message.id,
      channelName,
      fromTeam,
      ...(metadata ? { metadata } : {}),
    }),
  };
}

/**
 * Metadata for a message captured passively into a space conversation. The
 * source is channel-scoped rather than thread-scoped: `channelId` is the
 * space's own id, with the originating thread recorded alongside it.
 */
export function buildChatSpaceMessageMetadata(
  platform: string,
  thread: RoutedThread,
  channelName: string,
  spaceThreadId: string,
  message: ChatMetadataMessage,
  fromTeam: boolean,
  principal: AuthPrincipal | undefined,
  placeLevel: UserPermissionLevel,
  room: {
    groupId?: string | undefined;
    kept: boolean;
    projectPickupId?: string | undefined;
    /** The entry the room is about. */
    about?: { entityType: string; entityId: string } | undefined;
    /** Read only to propose comments on it, to these people. */
    commentsFor?: string[] | undefined;
  },
): Record<string, unknown> {
  const ids = getThreadIdParts(thread.id);
  return {
    // Everyone in the place could read it, and only they: a later answer may
    // use it while the place is held to this level or higher.
    userPermissionLevel: placeLevel,
    spaceId: getSpaceId(platform, thread),
    ...(room.groupId && { groupId: room.groupId }),
    ...(room.kept && { keptRoom: true }),
    ...(room.about && {
      aboutEntry: {
        entityType: room.about.entityType,
        entityId: room.about.entityId,
      },
    }),
    ...(room.commentsFor && { commentsFor: room.commentsFor }),
    ...(room.kept &&
      platform === "matrix" &&
      room.projectPickupId && { projectPickupId: room.projectPickupId }),
    actor: buildChatActorMetadata(
      platform,
      {
        userId: message.author.userId,
        userName: message.author.userName,
        fullName: message.author.fullName,
        isBot: message.author.isBot,
      },
      principal,
    ),
    source: buildMessageSourceMetadata({
      messageId: message.id,
      channelId: spaceThreadId,
      channelName,
      ...(ids.threadId ? { threadId: ids.threadId } : {}),
      fromTeam,
      metadata: {
        ...(ids.guildId ? { guildId: ids.guildId } : {}),
      },
    }),
  };
}

export function buildChatActionEventMetadata(
  platform: string,
  thread: RoutedThread,
  channelName: string,
  event: ChatMetadataActionEvent,
  fromTeam: boolean,
  principal?: AuthPrincipal,
): Record<string, unknown> {
  return {
    actor: buildChatActorMetadata(
      platform,
      {
        userId: event.user.userId,
        userName: event.user.userName,
        fullName: event.user.fullName,
        isBot: event.user.isBot,
      },
      principal,
    ),
    source: buildChatSourceMetadata(thread, {
      messageId: event.messageId,
      channelName,
      fromTeam,
      metadata: {
        actionId: event.actionId,
        ...(event.value ? { actionValue: event.value } : {}),
      },
    }),
  };
}

/**
 * A speaker bound to a brain account is attributed to that account, so their
 * messages stay linked across interfaces. Unbound speakers keep the
 * platform-scoped external id.
 */
function buildChatActorMetadata(
  platform: string,
  actor: ChatActorInput,
  principal: AuthPrincipal | undefined,
): ConversationMessageActor {
  return buildMessageActorMetadata({
    identity: principal
      ? {
          kind: "user",
          userId: principal.userId,
          ...(principal.canonicalId
            ? { canonicalId: principal.canonicalId }
            : {}),
        }
      : {
          kind: "external",
          externalActorId: createExternalActorId(platform, actor.userId),
        },
    interfaceType: platform,
    displayName: principal?.displayName ?? (actor.fullName || actor.userName),
    username: actor.userName,
    isBot: actor.isBot,
  });
}

function buildChatSourceMetadata(
  thread: RoutedThread,
  input: {
    messageId: string;
    channelName: string;
    fromTeam: boolean;
    metadata?: Record<string, unknown>;
  },
): Record<string, unknown> {
  const ids = getThreadIdParts(thread.id);
  return buildMessageSourceMetadata({
    messageId: input.messageId,
    channelId: thread.id,
    channelName: input.channelName,
    fromTeam: input.fromTeam,
    ...(ids.threadId ? { threadId: ids.threadId } : {}),
    metadata: {
      ...(input.metadata ?? {}),
      ...(ids.guildId ? { guildId: ids.guildId } : {}),
    },
  });
}
