import {
  ANSWER_LEVEL_METADATA_KEY,
  FROM_SHARED_COPY_METADATA_KEY,
  GROUP_RECORDS_METADATA_KEY,
  READ_SHARED_COPY_METADATA_KEY,
  type ConversationMessageActor,
  type ConversationMessageMetadata,
  type ConversationMessageSource,
} from "@brains/conversation-service";
import type { UserPermissionLevel } from "@brains/templates";
import type { SharedPlace } from "./shared-place";
import type {
  ActorEnricher,
  ChatAttachment,
  StructuredChatCard,
} from "./agent-types";
import type {
  AgentContactCandidate,
  EntityMemoryRef,
} from "./entity-memory-refs";
import {
  ASSISTANT_TURN_METADATA_KEY,
  type AssistantTurn,
} from "@brains/contracts";

/**
 * The metadata shape the agent writes onto conversation messages.
 * Narrows the storage layer's passthrough `ConversationMessageMetadata`
 * with the keys this module actually produces.
 */
export interface AgentMessageMetadata extends ConversationMessageMetadata {
  /** Permission scope that governed the turn producing this message. */
  userPermissionLevel?: UserPermissionLevel;
  /** The asker's own level, on a turn asked in a shared place. */
  actorPermissionLevel?: UserPermissionLevel;
  /** The people group that read along, and may be the only one to. */
  groupId?: string;
  attachments?: Record<string, unknown>[];
  cards?: StructuredChatCard[];
  entityMemoryRefs?: EntityMemoryRef[];
  agentContactCandidates?: AgentContactCandidate[];
  /** Host facts about a completed reply's turn. */
  assistantTurn?: AssistantTurn;
  /** The lowest level that may read everything an answer was made from. */
  answerLevel?: UserPermissionLevel;
  /** The groups whose own records the answer was made from. */
  groupRecordsOf?: string[];
  /** The brains whose shared content the answer may hold. */
  fromSharedCopy?: string[];
  /** Those the answer's own turn read. */
  readSharedCopy?: string[];
  /** Legacy metadata key from older builds. Do not write new values. */
  entityMemoryNote?: string;
}

function toMessageAttachmentMetadata(
  attachment: ChatAttachment,
): Record<string, unknown> {
  return {
    kind: attachment.kind,
    filename: attachment.filename,
    mediaType: attachment.mediaType,
    ...(attachment.sizeBytes !== undefined && {
      sizeBytes: attachment.sizeBytes,
    }),
    ...(attachment.source !== undefined && { source: attachment.source }),
  };
}

/**
 * Build conversation-message metadata, enriching the actor through the
 * canonical identity resolver when one is configured. Empty inputs produce
 * empty metadata so callers can skip persisting a metadata field entirely.
 */
export async function buildMessageMetadata(params: {
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
  userPermissionLevel?: UserPermissionLevel;
  sharedPlace?: SharedPlace | undefined;
  attachments?: ChatAttachment[];
  cards?: StructuredChatCard[];
  entityMemoryRefs?: EntityMemoryRef[];
  agentContactCandidates?: AgentContactCandidate[];
  assistantTurn?: AssistantTurn | undefined;
  answerLevel?: UserPermissionLevel | undefined;
  groupRecordsOf?: readonly string[] | undefined;
  fromSharedCopy?: readonly string[] | undefined;
  readSharedCopy?: readonly string[] | undefined;
  canonicalIdentityResolver?: ActorEnricher;
}): Promise<AgentMessageMetadata> {
  const {
    actor,
    source,
    userPermissionLevel,
    sharedPlace,
    attachments = [],
    cards = [],
    entityMemoryRefs = [],
    agentContactCandidates = [],
    assistantTurn,
    answerLevel,
    groupRecordsOf = [],
    fromSharedCopy = [],
    readSharedCopy = [],
    canonicalIdentityResolver,
  } = params;
  const enrichedActor = actor
    ? ((await canonicalIdentityResolver?.enrichActor(actor)) ?? actor)
    : null;
  return {
    ...(enrichedActor ? { actor: enrichedActor } : {}),
    ...(source ? { source } : {}),
    ...(userPermissionLevel ? { userPermissionLevel } : {}),
    ...(sharedPlace
      ? {
          actorPermissionLevel: sharedPlace.actorPermissionLevel,
          ...(sharedPlace.groupId && { groupId: sharedPlace.groupId }),
        }
      : {}),
    ...(attachments.length > 0
      ? {
          attachments: attachments.map((attachment) =>
            toMessageAttachmentMetadata(attachment),
          ),
        }
      : {}),
    ...(cards.length > 0 ? { cards } : {}),
    ...(entityMemoryRefs.length > 0 ? { entityMemoryRefs } : {}),
    ...(agentContactCandidates.length > 0 ? { agentContactCandidates } : {}),
    ...(assistantTurn ? { [ASSISTANT_TURN_METADATA_KEY]: assistantTurn } : {}),
    ...(answerLevel ? { [ANSWER_LEVEL_METADATA_KEY]: answerLevel } : {}),
    ...(groupRecordsOf.length > 0
      ? { [GROUP_RECORDS_METADATA_KEY]: [...groupRecordsOf] }
      : {}),
    ...(fromSharedCopy.length > 0
      ? { [FROM_SHARED_COPY_METADATA_KEY]: [...fromSharedCopy] }
      : {}),
    ...(readSharedCopy.length > 0
      ? { [READ_SHARED_COPY_METADATA_KEY]: [...readSharedCopy] }
      : {}),
  };
}

export function withMessageMetadata(
  metadata: ConversationMessageMetadata,
): { metadata: Record<string, unknown> } | Record<string, never> {
  return Object.keys(metadata).length > 0 ? { metadata } : {};
}
