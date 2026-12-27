import type { EmbeddingUsageMeter } from "./embedding-usage-meter";
import { sharedPlaceSchema } from "./shared-place";
import type { GenerationUsageMeter } from "./generation-usage-meter";
import {
  actorRefSchema,
  type ActorRef,
  type AgentContextItem,
  type AgentContextRequest,
  type AgentResponse,
  type EntityContentForm,
  type ReplyDraftRequest,
  type SourceCitation,
} from "@brains/contracts";
import type { EntityLinks } from "./entity-citation";
import type { ToolEventEmitter } from "./tool-events";
export type {
  ActionsCard,
  AgentResponse,
  AttachmentCard,
  AttachmentCardData,
  AttachmentCardSource,
  ChatAction,
  EventChatAction,
  PendingConfirmation,
  PromptChatAction,
  SourceCitation,
  SourcesCard,
  StructuredChatCard,
  ToolApprovalCard,
  ToolApprovalCardState,
  ToolResultData,
} from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/templates";
import type {
  ICanonicalIdentityService,
  BrainCharacter,
  AnchorProfile,
} from "@brains/identity-service";
import type { Tool } from "@brains/mcp-service";
import type { LanguageModelUsage, ModelMessage } from "ai";
import { z } from "@brains/utils/zod";
import {
  guestExecutionPolicySchema,
  guestScreeningSchema,
  type GuestScreeningOutcome,
  type GuestTurnSettlement,
} from "@brains/contracts/chat";

/** The form a read hands an entity type's content back in, as the brain answers it. */
export type EntityReadForm = (entityType: string) => EntityContentForm;

/**
 * Schema for runtime call options
 * Defines type-safe inputs passed at generation time
 */
export const brainCallOptionsSchema: z.ZodObject<{
  userPermissionLevel: z.ZodEnum<{
    admin: "admin";
    trusted: "trusted";
    public: "public";
  }>;
  sharedPlace: z.ZodOptional<typeof sharedPlaceSchema>;
  groupReads: z.ZodOptional<z.ZodCustom<Set<string>, Set<string>>>;
  isAnchor: z.ZodOptional<z.ZodBoolean>;
  conversationId: z.ZodString;
  channelId: z.ZodOptional<z.ZodString>;
  channelName: z.ZodOptional<z.ZodString>;
  interfaceType: z.ZodString;
  interfaceId: z.ZodOptional<z.ZodString>;
  actor: z.ZodOptional<typeof actorRefSchema>;
  displayName: z.ZodOptional<z.ZodString>;
  agentContextInstructions: z.ZodOptional<z.ZodString>;
  userText: z.ZodOptional<z.ZodString>;
  precedingMessage: z.ZodOptional<z.ZodString>;
  disableTools: z.ZodOptional<z.ZodBoolean>;
  enableCreateUpload: z.ZodOptional<z.ZodBoolean>;
  enableCreateTransform: z.ZodOptional<z.ZodBoolean>;
  hasPriorResponseCandidate: z.ZodOptional<z.ZodBoolean>;
  guestExecution: z.ZodOptional<typeof guestExecutionPolicySchema>;
  guestScreening: z.ZodOptional<typeof guestScreeningSchema>;
}> = z.object({
  userPermissionLevel: z.enum(["admin", "trusted", "public"]),
  /** The place's half of a turn asked where others read the answer. */
  sharedPlace: sharedPlaceSchema.optional(),
  /** See TurnLevels: the turn's own set, so the tools fill it in. */
  groupReads: z.custom<Set<string>>((value) => value instanceof Set).optional(),
  isAnchor: z.boolean().optional(),
  conversationId: z.string(),
  channelId: z.string().optional(),
  channelName: z.string().optional(),
  interfaceType: z.string(),
  /** The installed interface the turn came through, when it says. */
  interfaceId: z.string().optional(),
  actor: actorRefSchema.optional(),
  displayName: z.string().optional(),
  agentContextInstructions: z.string().optional(),
  /** The original turn, without model-facing reminders or attachments. */
  userText: z.string().optional(),
  /** What the assistant said just before it, when this turn may read that. */
  precedingMessage: z.string().optional(),
  disableTools: z.boolean().optional(),
  enableCreateUpload: z.boolean().optional(),
  enableCreateTransform: z.boolean().optional(),
  hasPriorResponseCandidate: z.boolean().optional(),
  guestExecution: guestExecutionPolicySchema.optional(),
  guestScreening: guestScreeningSchema.optional(),
});

export type BrainCallOptions = z.infer<typeof brainCallOptionsSchema>;

/**
 * Configuration for creating a BrainAgent
 * Model and provider options are set at factory creation time
 */
export interface BrainAgentConfig {
  identity: BrainCharacter;
  profile?: AnchorProfile;
  tools: Tool[];
  entityLinks?: EntityLinks;
  pluginInstructions?: string[];
  agentInstructions?: string[];
  stepLimit?: number;
  /** `actorLevel` is the asker's own level when they ask in a shared place. */
  getToolsForPermission: (
    level: UserPermissionLevel,
    actorLevel?: UserPermissionLevel,
  ) => Tool[];
}

/**
 * Result shape from BrainAgent.generate()
 * Matches the subset of GenerateTextResult that AgentService uses.
 */
export interface BrainAgentResult {
  text: string;
  /**
   * The provider declined the answer after a tool ran: `text` is the
   * declined message, and the turn is an error, not an answer.
   */
  declined?: true;
  steps: Array<{
    toolCalls: Array<{
      toolCallId: string;
      toolName: string;
      input: unknown;
      invalid?: boolean | undefined;
      error?: unknown;
    }>;
    /** SDK execution errors live in content, not in toolResults. */
    content?: Array<{
      type: string;
      toolCallId?: string;
      toolName?: string;
      input?: unknown;
      error?: unknown;
    }>;
    toolResults: Array<{
      toolCallId: string;
      toolName: string;
      output: unknown;
    }>;
    /** What the provider reported for this step's model call. */
    usage?: LanguageModelUsage;
  }>;
  usage: {
    inputTokens: number | undefined;
    outputTokens: number | undefined;
    totalTokens: number | undefined;
  };
  /** A guest turn's reported usage and settled cost; never set for owners. */
  guestSettlement?: GuestTurnSettlement;
  /** What screening did with a guest turn's question; never set for owners. */
  guestScreening?: GuestScreeningOutcome;
}

/**
 * Interface for the brain agent.
 * ToolLoopAgent satisfies this structurally — this decouples consumers from the concrete SDK type.
 */
export interface BrainAgent {
  generate(params: {
    messages: ModelMessage[];
    options: BrainCallOptions;
    abortSignal?: AbortSignal;
  }): Promise<BrainAgentResult>;
}

/**
 * Factory function type for creating brain agents
 */
export type BrainAgentFactory = (config: BrainAgentConfig) => BrainAgent;

/**
 * The part of the canonical identity service that fills in an actor.
 *
 * Not `@brains/identity-service`'s `CanonicalIdentityResolver`, which is the
 * lookup function that service is configured with. This is a projection of
 * `ICanonicalIdentityService` down to the one method the agent needs, so the
 * agent can be handed the service without depending on the rest of it.
 */
export type ActorEnricher = Pick<ICanonicalIdentityService, "enrichActor">;

export type MemberGroupIds = (actor: ActorRef) => Promise<readonly string[]>;

export interface AgentIndexReadiness {
  isIndexReady(): boolean;
}

export type UploadAttachmentResolver = (
  source: ChatAttachmentSource,
) => Promise<ChatAttachment | null | undefined>;

export interface AgentConfig {
  /** Maximum iterations before stopping (SDK defaults to 1) */
  stepLimit?: number;
  /** Factory for creating agents (injected for testability) */
  agentFactory: BrainAgentFactory;
  /** Brain-specific behavior instructions from the brain definition */
  agentInstructions?: string[];
  /** Stable agent id used for assistant messages, e.g. brain:relay */
  assistantAgentId?: string;
  /** Optional explicit actor -> canonical identity resolver */
  canonicalIdentityResolver?: ActorEnricher;
  /** The people groups someone is in now; every one for an Admin. */
  memberGroupIds?: MemberGroupIds;
  /** Optional semantic-index readiness gate for retrieval-backed chat. */
  indexReadiness?: AgentIndexReadiness;
  /** Optional provider for same-turn retrieved context, e.g. durable memory. */
  agentContextProvider?: (
    request: AgentContextRequest,
  ) => Promise<AgentContextItem[]>;
  /**
   * Optional check of a reply before it is saved or shown: what the person
   * asked for and the draft leaves out. Never asked about a guest turn or a
   * reply that awaits an approval. When it fails, the draft is sent.
   */
  replyDraftCheck?: (request: ReplyDraftRequest) => Promise<string | undefined>;
  /** Optional resolver for prior uploads stored in conversation metadata. */
  uploadAttachmentResolver?: UploadAttachmentResolver;
  /**
   * Optional finder of related public reading for a visitor. These matches
   * are recommendations only and must not replace the answer's sources.
   */
  guestAnswerSources?: (request: {
    answer: string;
  }) => Promise<SourceCitation[]>;
  /** Where the site shows entities, so a turn's sources link to their pages. */
  entityLinks?: EntityLinks;
  /** How an entity type's reads hand its content back, so a source quotes its text. */
  entityReadForm?: EntityReadForm;
  /**
   * Optional finder of a published FAQ that already answers a visitor's
   * question. A hit answers the turn in the model's place, with the FAQ's
   * stored sources. Guest turns only; without it, or when it fails, the
   * turn goes to the model.
   */
  guestAskedBefore?: (request: {
    question: string;
  }) => Promise<AskedBeforeAnswer | undefined>;
  /**
   * Optional meter the embedding provider reports to. A guest turn is
   * measured, and the embeddings it made join its settlement.
   */
  embeddingUsage?: EmbeddingUsageMeter;
  /** Same meter as the auxiliary AI service. Absent instrumentation leaves preflight cost unknown. */
  generationUsage?: GenerationUsageMeter;
  /** Idle TTL before stopping and removing an unused conversation actor. */
  conversationActorIdleTtlMs?: number;
  /** Lifetime of a pending action, independent of activity in its conversation. */
  pendingApprovalTtlMs?: number;
  /** Where each finished turn is announced; without it, none is. */
  turnEvents?: ToolEventEmitter;
}

/** A published FAQ's answer to a question asked before, with what it drew on. */
export interface AskedBeforeAnswer {
  faqId: string;
  faqQuestion: string;
  answer: string;
  sources: SourceCitation[];
}

export type {
  ChatAttachment,
  ChatAttachmentSource,
  ChatContext,
  FileChatAttachment,
  TextChatAttachment,
} from "./chat-context";
import type {
  ChatAttachment,
  ChatAttachmentSource,
  ChatContext,
} from "./chat-context";

/**
 * Agent service interface
 */
/**
 * What the agent service hands its caller in this process. Beside the answer
 * it says why a turn or an approved action failed, for operator tools such as
 * the evaluations. The published response has no such field, and interfaces
 * get only that one, so the cause is never shown, sent or stored.
 */
export interface AgentTurnResponse extends AgentResponse {
  failureCause?: string;
}

export interface IAgentService {
  /** Guest turns can run: the search index they read is ready. */
  readonly guestReady?: boolean;
  /**
   * Send a message to the agent and get a response
   * @param message - The user's message
   * @param conversationId - ID of the conversation for history tracking
   * @param context - Optional context including user permission level
   */
  chat(
    message: string,
    conversationId: string,
    context?: ChatContext,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse>;

  /**
   * Confirm a pending approval-gated action
   * @param conversationId - ID of the conversation
   * @param confirmed - Whether the user confirmed the operation
   * @param approvalId - Explicit approval/action id to resolve
   */
  confirmPendingAction(
    conversationId: string,
    confirmed: boolean,
    approvalId: string,
    context: ChatContext,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse>;

  /** Stop active turns and release conversation actors. */
  shutdown?(): Promise<void>;

  /**
   * Invalidate the cached agent so the next conversation rebuilds
   * with fresh identity, profile, and instructions.
   */
  invalidateAgent(): void;
}
