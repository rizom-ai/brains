/**
 * The messages a turn leaves in its conversation: a member's carry their
 * actor, source and turn facts; a visitor's are public and carry only their
 * public sources; the brain's own replies are attributed to its assistant
 * actor.
 */

import type { AskedBefore, AssistantTurn } from "@brains/contracts";
import { getGuestDisplayCards } from "@brains/contracts/chat";
import {
  groupRecordsOf,
  hasReadCopy,
  type ConversationMessageActor,
  type ConversationMessageSource,
  type IConversationService,
  type Message,
} from "@brains/conversation-service";
import { hasReadSharedCopy } from "@brains/entity-service";
import type { IBrainCharacterService } from "@brains/identity-service";
import type {
  AgentConfig,
  ChatAttachment,
  ChatContext,
  StructuredChatCard,
} from "./agent-types";
import type {
  AgentContactCandidate,
  EntityMemoryRef,
} from "./entity-memory-refs";
import type { UserPermissionLevel } from "@brains/templates";
import type { SharedPlace, TurnLevels } from "./shared-place";
import { historyForTurn } from "./conversation-messages";
import { buildAssistantActor } from "./assistant-actor";
import { buildMessageMetadata, withMessageMetadata } from "./message-metadata";

/**
 * The conversation operations the agent performs.
 *
 * IConversationService also lists, searches and reads single conversations;
 * asking for all of it meant a test could not supply three methods without
 * asserting it was the whole service.
 */
export type AgentConversationStore = Pick<
  IConversationService,
  "startConversation" | "addMessage" | "getMessages" | "getConversation"
>;

/** How many messages of a conversation the model is given again. */
const HISTORY_LIMIT = 50;

export interface TurnMessageRecorderDeps {
  conversationService: AgentConversationStore;
  identityService: IBrainCharacterService;
  assistantAgentId: string | undefined;
  canonicalIdentityResolver: AgentConfig["canonicalIdentityResolver"];
  memberGroupIds: AgentConfig["memberGroupIds"];
}

export interface MemberMessageMetadataParams {
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  sharedPlace?: SharedPlace | undefined;
  attachments?: ChatAttachment[];
  cards?: StructuredChatCard[];
  entityMemoryRefs?: EntityMemoryRef[];
  agentContactCandidates?: AgentContactCandidate[];
  assistantTurn?: AssistantTurn | undefined;
  /** The lowest level that may read everything the answer was made from. */
  answerLevel?: UserPermissionLevel | undefined;
  /** The groups whose own records the answer was made from. */
  groupRecordsOf?: readonly string[] | undefined;
  /** The answer may hold what another brain shared with this one. */
  fromSharedCopy?: boolean | undefined;
  readSharedCopy?: boolean | undefined;
  actorAlreadyEnriched?: boolean;
}

/** An assistant reply to a member, before its actor and source are added. */
export type AssistantMessage = Omit<
  MemberMessageMetadataParams,
  "actor" | "source" | "attachments" | "fromSharedCopy" | "actorAlreadyEnriched"
> & {
  conversationId: string;
  content: string;
  channelId: string | undefined;
  channelName: string;
};

export interface GuestMessageMetadataParams {
  cards?: StructuredChatCard[];
  /** The FAQ that gave a visitor's reply in the model's place. */
  askedBefore?: AskedBefore;
  faqCapture?: { faqId: string; question: string };
}

/**
 * A visitor's message keeps no actor, source or attachments: it is always
 * public and carries only its public sources and FAQ provenance.
 */
export function guestMessageMetadata({
  cards,
  askedBefore,
  faqCapture,
}: GuestMessageMetadataParams): { metadata: Record<string, unknown> } {
  const sourceCards = getGuestDisplayCards(cards);
  return {
    metadata: {
      userPermissionLevel: "public",
      ...(sourceCards.length ? { cards: sourceCards } : {}),
      ...(askedBefore ? { askedBefore } : {}),
      ...(faqCapture ? { faqCapture } : {}),
    },
  };
}

export class TurnMessageRecorder {
  private readonly deps: TurnMessageRecorderDeps;

  constructor(deps: TurnMessageRecorderDeps) {
    this.deps = deps;
  }

  /** The conversation so far, as the model may read it for this turn. */
  public async historyFor(
    conversationId: string,
    turn: TurnLevels,
    asker: ConversationMessageActor | null,
  ): Promise<Message[]> {
    const stored = await this.deps.conversationService.getMessages(
      conversationId,
      { limit: HISTORY_LIMIT },
    );
    // Membership is asked now, and only when an answer depends on it.
    const memberGroupIds =
      turn.groupReads &&
      asker &&
      stored.some((message) => groupRecordsOf(message).length > 0)
        ? await this.deps.memberGroupIds?.(asker.identity)
        : undefined;
    return historyForTurn(stored, turn, memberGroupIds);
  }

  /** A reply in the brain's own voice, attributed to its assistant actor. */
  public async saveAssistantMessage({
    conversationId,
    content,
    channelId,
    channelName,
    ...metadata
  }: AssistantMessage): Promise<void> {
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "assistant",
      content,
      ...(await this.memberMessageMetadata({
        actor: this.getAssistantActor(),
        source: this.buildAssistantSource(channelId, channelName),
        ...metadata,
        readSharedCopy: hasReadSharedCopy(),
        fromSharedCopy: await this.mayHoldSharedCopy(
          conversationId,
          metadata.userPermissionLevel,
        ),
      })),
    });
  }

  /**
   * Whether this turn read a copy, or an earlier answer it builds on did
   * itself: one that only came after such an answer passes nothing on. A
   * public turn is given no answer from above its level, and no copy is public.
   */
  private async mayHoldSharedCopy(
    conversationId: string,
    level: UserPermissionLevel,
  ): Promise<boolean> {
    if (hasReadSharedCopy()) return true;
    if (level === "public") return false;
    const earlier = await this.deps.conversationService.getMessages(
      conversationId,
      { limit: HISTORY_LIMIT },
    );
    return earlier.some(hasReadCopy);
  }

  /** A reply to a visitor: no actor, no source, public sources only. */
  public async saveGuestReply(
    conversationId: string,
    content: string,
    metadata: GuestMessageMetadataParams,
  ): Promise<void> {
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "assistant",
      content,
      ...guestMessageMetadata(metadata),
    });
  }

  public async memberMessageMetadata({
    actorAlreadyEnriched = false,
    ...params
  }: MemberMessageMetadataParams): Promise<
    { metadata: Record<string, unknown> } | Record<string, never>
  > {
    return withMessageMetadata(
      await buildMessageMetadata({
        ...params,
        ...(!actorAlreadyEnriched && this.deps.canonicalIdentityResolver
          ? { canonicalIdentityResolver: this.deps.canonicalIdentityResolver }
          : {}),
      }),
    );
  }

  public async enrichActor(
    actor: ConversationMessageActor | null,
  ): Promise<ConversationMessageActor | null> {
    if (!actor || !this.deps.canonicalIdentityResolver) return actor;
    return this.deps.canonicalIdentityResolver.enrichActor(actor);
  }

  public getAssistantActor(): ConversationMessageActor {
    return buildAssistantActor({
      character: this.deps.identityService.getCharacter(),
      ...(this.deps.assistantAgentId
        ? { agentId: this.deps.assistantAgentId }
        : {}),
    });
  }

  private buildAssistantSource(
    channelId: string | undefined,
    channelName: string,
  ): ConversationMessageSource {
    return {
      ...(channelId ? { channelId } : {}),
      channelName,
    };
  }
}
