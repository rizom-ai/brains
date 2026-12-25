/**
 * AI Service Package
 *
 * Provides AI text/object generation and agent conversation orchestration
 * using Vercel AI SDK.
 */

export { AIService } from "./aiService";
export { AIOutputValidationError, aiProviderDeclinedMessage } from "./errors";
export {
  hasUnsupportedPrefix,
  isSupportedTextModel,
  resolveTextProvider,
  selectTextProvider,
  selectImageProvider,
  unsupportedProviderMessage,
} from "./provider-selection";
export type { ResolvedModelProvider } from "./provider-selection";
export {
  isKeyProviderId,
  isProviderId,
  KEY_PROVIDER_IDS,
  keyEnvVar,
  keyMismatchWarning,
  PROVIDERS,
  providerKeysSchema,
  readProviderKeys,
} from "./providers";
export type { KeyProviderId, ProviderId, ProviderKeys } from "./providers";
export { checkModels, createProviderClients } from "./provider-clients";
export type { ModelProblem, ModelSelection } from "./provider-clients";
export {
  DEFAULT_EMBEDDING_MODEL,
  findEmbeddingProfile,
  resolveEmbeddingProfile,
  unsupportedEmbeddingModelMessage,
} from "./embedding-profiles";

// Re-export from ai SDK
export { ToolLoopAgent, stepCountIs, dynamicTool } from "ai";
export type { LanguageModel, ToolSet, ModelMessage } from "ai";

// Online embedding provider
export { OnlineEmbeddingProvider } from "./online-embedding-provider";
export { toStrictModelSchema } from "./strict-model-schema";
export { EmbeddingUsageMeter } from "./embedding-usage-meter";
export { GenerationUsageMeter } from "./generation-usage-meter";
export type { OnlineEmbeddingConfig } from "./online-embedding-provider";

// AI service types
export type {
  AIModelConfig,
  AIModelConfigUpdate,
  ReasoningEffort,
  AIGenerationSchema,
  IAIService,
  JudgeInput,
  AspectRatio,
  ImageBytes,
  ImageEditOptions,
  ImageEditSize,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "./types";
export { ImageEditUnavailableError } from "./image-edit";

// Agent service (merged from @brains/agent-service)
export { AgentService } from "./agent-service";
export {
  entitySourceCitation,
  type CitableEntity,
  type EntityLinks,
} from "./entity-citation";
export { buildAssistantActor, createBrainAgentId } from "./assistant-actor";
export { createBrainAgentFactory } from "./brain-agent";
export { prepareAnchorChat } from "./prepare-anchor-chat";
export { openAiGuestPricing } from "./openai-guest-pricing";
export type { GuestPricing } from "./openai-guest-pricing";
export { aiServiceEnvSchema } from "./env-schema";
export {
  TOOL_EVENT_CHANNELS,
  createToolExecuteWrapper,
  createMessageBusEmitter,
  toolCompletedChannel,
  toolCompletionEventSchema,
  toolFailedChannel,
  toolFailureEventSchema,
  toolInvocationEventSchema,
  toolInvokingChannel,
} from "./tool-events";
export { agentTurnCompletedChannel } from "./turn-events";
export {
  ChatAttachmentSchema,
  ChatAttachmentSourceSchema,
  ChatAudienceSchema,
  ChatContextSchema,
  FileChatAttachmentSchema,
  TextChatAttachmentSchema,
  type ChatAudience,
} from "./chat-context";

export type {
  AgentConfig,
  AgentResponse,
  AgentTurnResponse,
  BrainAgent,
  BrainAgentFactory,
  BrainAgentResult,
  ChatAttachment,
  ChatAttachmentSource,
  ChatContext,
  IAgentService,
  PendingConfirmation,
  StructuredChatCard,
  ToolApprovalCard,
  ToolApprovalCardState,
  ToolResultData,
  UploadAttachmentResolver,
} from "./agent-types";

export type {
  BrainAgentConfig,
  BrainAgentFactoryOptions,
  BrainCallOptions,
} from "./brain-agent";

export type {
  ToolContextInfo,
  ToolInvocationEvent,
  ToolCompletionEvent,
  ToolFailureEvent,
  ToolEventEmitter,
} from "./tool-events";
