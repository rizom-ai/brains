import { z } from "@brains/utils/zod";
import { sourceBrainSchema } from "./ask-box";
import { assistantTurnSchema } from "./assistant-turn";
import { askedBeforeSchema } from "./agent-response";
import { askContentSchema } from "./ask-content";
import { agentEventActionSchema, type AgentEventAction } from "./agent-action";
import { playbookProgressSchema } from "./playbook-progress";
export type { PlaybookProgress } from "./playbook-progress";

export {
  guestExecutionLimitsSchema,
  guestExecutionPolicySchema,
  guestRefusalCategorySchema,
  guestScreeningCategorySchema,
  guestScreeningSchema,
  guestTurnCostSchema,
  guestTurnUsageSchema,
  type GuestExecutionPolicy,
  type GuestRefusalCategory,
  type GuestScreening,
  type GuestScreeningCategory,
  type GuestScreeningOutcome,
  type GuestTurnCost,
  type GuestTurnSettlement,
} from "./guest-execution";

export const CHAT_API_VERSION = 1 as const;
export const DEFAULT_CHAT_API_PATH = "/api/chat" as const;
/** Server-owned conversation scope; never derive it from browser role claims. */
export const guestInterfaceType = "web-chat-guest";

/** Model-selected messages that leave the member's Studio conversation. */
export function isPeerMessageTool(name: string): boolean {
  return name === "agent_call" || name === "network_ask";
}

type Loose<Shape extends z.ZodRawShape> = z.ZodObject<Shape, z.core.$loose>;
type Strict<Shape extends z.ZodRawShape> = z.ZodObject<Shape, z.core.$strict>;

/** Pinned when a guest conversation is created; reads cannot renew retention. */
export const guestRetentionSchema: Strict<{
  idleSeconds: z.ZodNumber;
  maxAgeSeconds: z.ZodNumber;
}> = z
  .strictObject({
    idleSeconds: z
      .number()
      .int()
      .positive()
      .max(Math.floor(Number.MAX_SAFE_INTEGER / 1000)),
    maxAgeSeconds: z
      .number()
      .int()
      .positive()
      .max(Math.floor(Number.MAX_SAFE_INTEGER / 1000)),
  })
  .refine(
    (retention) => retention.idleSeconds <= retention.maxAgeSeconds,
    "Guest idle expiry must not exceed maximum age",
  );

export const guestConversationOwnershipSchema: Strict<{
  visitorId: z.ZodString;
  retention: typeof guestRetentionSchema;
}> = z.strictObject({
  visitorId: z.string().uuid(),
  retention: guestRetentionSchema,
});
export type GuestConversationOwnership = z.output<
  typeof guestConversationOwnershipSchema
>;

const chatIdSchema: z.ZodString = z.string().trim().min(1).max(256);
/** Present on guest send/status responses; it is a locator, never authority. */
export const CHAT_CONVERSATION_ID_HEADER = "x-brain-conversation-id";

export const guestChatSessionResponseSchema: Strict<{
  expiresAt: z.ZodNumber;
  provider: z.ZodString;
  notice: z.ZodString;
  deletionLimitations: z.ZodString;
  retention: typeof guestRetentionSchema;
  messageCharacters: z.ZodNumber;
  canSend: z.ZodBoolean;
  presentation: z.ZodOptional<typeof askContentSchema>;
  name: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  expiresAt: z.number().int().positive(),
  provider: z.string().min(1),
  notice: z.string().min(1),
  deletionLimitations: z.string().min(1),
  retention: guestRetentionSchema,
  messageCharacters: z.number().int().positive(),
  canSend: z.boolean(),
  presentation: askContentSchema.optional(),
  /** The brain's own name, which a box answers in where its page names no one. */
  name: z.string().trim().min(1).max(120).optional(),
});
export type GuestChatSessionResponse = z.output<
  typeof guestChatSessionResponseSchema
>;

export const guestChatSubmissionStatusSchema: Strict<{
  conversationId: z.ZodString;
  state: z.ZodEnum<{
    active: "active";
    completed: "completed";
    failed: "failed";
    interrupted: "interrupted";
    uncertain: "uncertain";
  }>;
}> = z.strictObject({
  conversationId: chatIdSchema,
  state: z.enum(["active", "completed", "failed", "interrupted", "uncertain"]),
});
export type GuestChatSubmissionStatus = z.output<
  typeof guestChatSubmissionStatusSchema
>;

/**
 * A guest question turned away before anything ran. `retryAfterSeconds` is
 * present only where the refusal ends by itself and the brain knows when.
 */
export const guestChatRefusalSchema: Strict<{
  error: z.ZodEnum<{
    unavailable: "unavailable";
    "visitor-busy": "visitor-busy";
    "deployment-busy": "deployment-busy";
    "visitor-rate-limit": "visitor-rate-limit";
    "deployment-rate-limit": "deployment-rate-limit";
    "conversation-limit": "conversation-limit";
    "budget-exhausted": "budget-exhausted";
  }>;
  retryAfterSeconds: z.ZodOptional<z.ZodNumber>;
}> = z.strictObject({
  error: z.enum([
    "unavailable",
    "visitor-busy",
    "deployment-busy",
    "visitor-rate-limit",
    "deployment-rate-limit",
    "conversation-limit",
    "budget-exhausted",
  ]),
  retryAfterSeconds: z.number().int().positive().optional(),
});
export type GuestChatRefusal = z.output<typeof guestChatRefusalSchema>;

const chatUploadIdSchema: z.ZodString = z
  .string()
  .regex(
    /^upload-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
const chatTitleSchema: z.ZodString = z.string().trim().min(1).max(48);
const chatTimestampSchema: z.ZodString = z.string().datetime();
const chatRelativeUrlSchema: z.ZodString = z
  .string()
  .regex(/^\/(?!\/)/)
  .max(2_048);
const chatLinkUrlSchema: z.ZodString = z
  .string()
  .regex(/^(?:\/(?!\/)|https?:\/\/)/)
  .max(2_048);

const chatToolApprovalCardSchema: Loose<{
  kind: z.ZodLiteral<"tool-approval">;
  playbookLabel: z.ZodOptional<z.ZodString>;
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  state: z.ZodEnum<{
    "approval-requested": "approval-requested";
    "approval-responded": "approval-responded";
    "output-available": "output-available";
    "output-denied": "output-denied";
    "output-error": "output-error";
  }>;
  output: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  kind: z.literal("tool-approval"),
  playbookLabel: z.string().optional(),
  id: chatIdSchema,
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256),
  input: z.record(z.string(), z.unknown()).optional(),
  summary: z.string().max(4_096),
  completionSummary: z.string().max(4_096).optional(),
  preview: z.string().max(100_000).optional(),
  state: z.enum([
    "approval-requested",
    "approval-responded",
    "output-available",
    "output-denied",
    "output-error",
  ]),
  output: z.unknown().optional(),
  error: z.string().max(4_096).optional(),
});

const chatAttachmentCardSourceSchema: Loose<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  attachmentType: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  entityType: z.string().trim().min(1).max(128).optional(),
  entityId: chatIdSchema.optional(),
  attachmentType: z.string().trim().min(1).max(128).optional(),
});

const chatAttachmentCardDataSchema: Loose<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<typeof chatAttachmentCardSourceSchema>;
}> = z.looseObject({
  mediaType: z.string().trim().min(1).max(255),
  url: chatLinkUrlSchema,
  downloadUrl: chatLinkUrlSchema.optional(),
  previewUrl: chatLinkUrlSchema.optional(),
  filename: z.string().trim().min(1).max(255).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  source: chatAttachmentCardSourceSchema.optional(),
});

const chatAttachmentCardSchema: Loose<{
  kind: z.ZodLiteral<"attachment">;
  id: z.ZodString;
  jobId: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  attachment: typeof chatAttachmentCardDataSchema;
}> = z.looseObject({
  kind: z.literal("attachment"),
  id: chatIdSchema,
  jobId: chatIdSchema.optional(),
  title: z.string().max(4_096),
  description: z.string().max(20_000).optional(),
  attachment: chatAttachmentCardDataSchema,
});

export const chatSourceCitationSchema: Loose<{
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  source: z.ZodString;
  url: z.ZodOptional<z.ZodString>;
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  excerpt: z.ZodOptional<z.ZodString>;
  provenance: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  brain: z.ZodOptional<typeof sourceBrainSchema>;
  address: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  source: z.string().trim().min(1).max(512),
  url: chatLinkUrlSchema.optional(),
  entityType: z.string().trim().min(1).max(128).optional(),
  entityId: chatIdSchema.optional(),
  excerpt: z.string().max(20_000).optional(),
  provenance: z.record(z.string(), z.unknown()).optional(),
  brain: sourceBrainSchema.optional(),
  /** The address of another brain's entry, `@yeehaa.io/post/x`. */
  address: z.string().trim().min(1).max(1_024).optional(),
});

const chatSourcesCardSchema: Loose<{
  kind: z.ZodLiteral<"sources">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  sources: z.ZodArray<typeof chatSourceCitationSchema>;
}> = z.looseObject({
  kind: z.literal("sources"),
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  sources: z.array(chatSourceCitationSchema).min(1).max(100),
});

const chatSuggestedActionSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      type: z.ZodLiteral<"prompt">;
      id: z.ZodString;
      label: z.ZodString;
      prompt: z.ZodString;
      description: z.ZodOptional<z.ZodString>;
    }>,
    z.ZodObject<{
      type: z.ZodLiteral<"event">;
      id: z.ZodString;
      label: z.ZodString;
      event: z.ZodString;
      fromState: z.ZodOptional<z.ZodString>;
      description: z.ZodOptional<z.ZodString>;
    }>,
  ],
  "type"
> = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("prompt"),
    id: chatIdSchema,
    label: z.string().trim().min(1).max(256),
    prompt: z.string().min(1).max(100_000),
    description: z.string().max(4_096).optional(),
  }),
  z.object({
    type: z.literal("event"),
    id: chatIdSchema,
    label: z.string().trim().min(1).max(256),
    event: z.string().trim().min(1).max(256),
    fromState: z.string().trim().min(1).max(256).optional(),
    description: z.string().max(4_096).optional(),
  }),
]);

const chatActionsCardSchema: Loose<{
  kind: z.ZodLiteral<"actions">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  actions: z.ZodArray<typeof chatSuggestedActionSchema>;
}> = z.looseObject({
  kind: z.literal("actions"),
  id: chatIdSchema,
  title: z.string().max(4_096).optional(),
  actions: z.array(chatSuggestedActionSchema).min(1).max(100),
});

export const chatCardSchema: z.ZodDiscriminatedUnion<
  [
    typeof chatToolApprovalCardSchema,
    typeof chatAttachmentCardSchema,
    typeof chatSourcesCardSchema,
    typeof chatActionsCardSchema,
  ],
  "kind"
> = z.discriminatedUnion("kind", [
  chatToolApprovalCardSchema,
  chatAttachmentCardSchema,
  chatSourcesCardSchema,
  chatActionsCardSchema,
]);

export type ChatCard = z.output<typeof chatCardSchema>;

/** Presentation projection, not authorization: callers must use guest-scoped
 * runtime results or owned guest history. Never pass arbitrary operator cards. */
/** An https address of bounded length without credentials, or nothing: an
 * untrusted URL must not turn a citation into navigation authority. */
function vettedCitationUrl(value: string | undefined): string | undefined {
  if (!value || value.length > 512) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    // Not a URL at all: the citation gets no address rather than a bad one.
    return undefined;
  }
  return parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    parsed.href.length <= 512
    ? parsed.href
    : undefined;
}

export function getGuestSourceCards(
  value: unknown,
): Extract<ChatCard, { kind: "sources" }>[] {
  if (!Array.isArray(value)) return [];
  const sources: Extract<ChatCard, { kind: "sources" }>["sources"] = [];
  const seen = new Set<string>();
  for (const candidate of value.slice(0, 10)) {
    const parsed = chatSourcesCardSchema.safeParse(candidate);
    if (!parsed.success || parsed.data.id !== "sources:tool-results") continue;
    for (const source of parsed.data.sources) {
      if (sources.length >= 15) break;
      if (
        !source.entityType ||
        !source.entityId ||
        source.entityId.length > 256 ||
        source.source !== source.entityType ||
        source.id !== `${source.entityType}:${source.entityId}` ||
        seen.has(source.id)
      )
        continue;
      seen.add(source.id);
      const url = vettedCitationUrl(source.url);
      // Saved or forwarded directory entries can still carry the RPC route.
      const rpc =
        source.entityType === "agent" &&
        url &&
        /^\/a2a\/?$/.test(new URL(url).pathname);
      // The brain the source came from keeps its name and a vetted address.
      const brainUrl = vettedCitationUrl(source.brain?.url);
      sources.push({
        id: source.id,
        source: source.entityType,
        entityType: source.entityType,
        entityId: source.entityId,
        title: (source.title ?? source.entityId).slice(0, 160),
        ...(source.excerpt ? { excerpt: source.excerpt.slice(0, 280) } : {}),
        ...(url && !rpc ? { url } : {}),
        ...(source.brain
          ? {
              brain: {
                name: source.brain.name.slice(0, 120),
                ...(brainUrl ? { url: brainUrl } : {}),
              },
            }
          : {}),
      });
    }
  }
  return sources.length
    ? [
        {
          kind: "sources",
          id: "sources:tool-results",
          title: "Retrieved sources",
          sources,
        },
      ]
    : [];
}

export type ChatEventAction = AgentEventAction;
export const chatEventActionSchema: typeof agentEventActionSchema =
  agentEventActionSchema;

const chatPendingConfirmationSchema: z.ZodObject<{
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  args: z.ZodUnknown;
}> = z.object({
  id: chatIdSchema,
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256),
  summary: z.string().max(4_096),
  completionSummary: z.string().max(4_096).optional(),
  preview: z.string().max(100_000).optional(),
  args: z.unknown(),
});

const chatToolResultSchema: z.ZodObject<{
  toolName: z.ZodString;
  args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  jobId: z.ZodOptional<z.ZodString>;
  data: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<
    z.ZodObject<{
      message: z.ZodString;
      code: z.ZodOptional<z.ZodString>;
    }>
  >;
}> = z.object({
  toolName: z.string().trim().min(1).max(256),
  args: z.record(z.string(), z.unknown()).optional(),
  jobId: chatIdSchema.optional(),
  data: z.unknown().optional(),
  error: z
    .object({
      message: z.string().max(4_096),
      code: z.string().trim().min(1).max(256).optional(),
    })
    .optional(),
});

export const chatActionResponseSchema: Loose<{
  text: z.ZodString;
  toolResults: z.ZodOptional<z.ZodArray<typeof chatToolResultSchema>>;
  cards: z.ZodOptional<z.ZodArray<typeof chatCardSchema>>;
  pendingConfirmations: z.ZodOptional<
    z.ZodArray<typeof chatPendingConfirmationSchema>
  >;
  usage: z.ZodObject<{
    promptTokens: z.ZodNumber;
    completionTokens: z.ZodNumber;
    totalTokens: z.ZodNumber;
  }>;
}> = z.looseObject({
  text: z.string().max(1_000_000),
  toolResults: z.array(chatToolResultSchema).max(100).optional(),
  cards: z.array(chatCardSchema).max(100).optional(),
  pendingConfirmations: z
    .array(chatPendingConfirmationSchema)
    .max(100)
    .optional(),
  usage: z.object({
    promptTokens: z.number().int().nonnegative(),
    completionTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
  }),
});

export type ChatActionResponse = z.output<typeof chatActionResponseSchema>;

export interface ChatApiPaths {
  stream: string;
  actions: string;
  sessions: string;
  continuity: string;
  sessionArchive: string;
  messages: string;
  uploads: string;
  contextSessions: string;
  documentAttachments: string;
  imageAttachments: string;
  videoAttachments: string;
  jobStatus: string;
}

export function createChatApiPaths(
  apiPath: string = DEFAULT_CHAT_API_PATH,
): ChatApiPaths {
  const normalized = normalizeChatApiPath(apiPath);
  return {
    stream: normalized,
    actions: `${normalized}/actions`,
    sessions: `${normalized}/sessions`,
    continuity: `${normalized}/continuity`,
    sessionArchive: `${normalized}/sessions/archive`,
    messages: `${normalized}/messages`,
    uploads: `${normalized}/uploads`,
    contextSessions: `${normalized}/context-sessions`,
    documentAttachments: `${normalized}/attachments/document`,
    imageAttachments: `${normalized}/attachments/image`,
    videoAttachments: `${normalized}/attachments/video`,
    jobStatus: `${normalized}/jobs/status`,
  };
}

function normalizeChatApiPath(apiPath: string): string {
  const trimmed = apiPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.length > 512 ||
    /[\s"'<>\\]/u.test(trimmed) ||
    trimmed.includes("?") ||
    trimmed.includes("#")
  ) {
    throw new Error(
      "Chat API path must be a same-origin absolute path without query or fragment",
    );
  }
  const normalized = trimmed.replace(/\/+$/, "");
  if (normalized.length === 0) {
    throw new Error("Chat API path must not be the site root");
  }
  return normalized;
}

export const chatContextHandoffRequestSchema: Strict<{
  version: z.ZodLiteral<1>;
  sourceId: z.ZodString;
  itemId: z.ZodString;
  titleSeed: z.ZodString;
}> = z.strictObject({
  version: z.literal(1),
  sourceId: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]*$/)
    .max(64),
  itemId: z.string().trim().min(1).max(300),
  titleSeed: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value)),
});

export type ChatContextHandoffRequest = z.output<
  typeof chatContextHandoffRequestSchema
>;

export const chatSessionListQuerySchema: z.ZodObject<{
  query: z.ZodDefault<z.ZodString>;
  archived: z.ZodDefault<z.ZodBoolean>;
  offset: z.ZodDefault<z.ZodNumber>;
  limit: z.ZodDefault<z.ZodNumber>;
}> = z.object({
  query: z.string().trim().max(200).default(""),
  archived: z.boolean().default(false),
  offset: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .default(0),
  limit: z.number().int().min(1).max(100).default(25),
});
export type ChatSessionListQuery = z.input<typeof chatSessionListQuerySchema>;

export const chatSessionSchema: Loose<{
  id: z.ZodString;
  title: z.ZodString;
  lastActiveAt: z.ZodString;
  pendingApprovals: z.ZodOptional<z.ZodNumber>;
  match: z.ZodOptional<
    Strict<{ messageId: z.ZodString; excerpt: z.ZodString }>
  >;
  archived: z.ZodOptional<z.ZodBoolean>;
  contextHandoff: z.ZodOptional<typeof chatContextHandoffRequestSchema>;
}> = z.looseObject({
  id: chatIdSchema,
  title: chatTitleSchema,
  lastActiveAt: chatTimestampSchema,
  pendingApprovals: z.number().int().nonnegative().optional(),
  match: z
    .strictObject({ messageId: chatIdSchema, excerpt: z.string().max(200) })
    .optional(),
  archived: z.boolean().optional(),
  contextHandoff: chatContextHandoffRequestSchema.optional(),
});

export type ChatSession = z.output<typeof chatSessionSchema>;

export const chatSessionsResponseSchema: Loose<{
  sessions: z.ZodArray<typeof chatSessionSchema>;
}> = z.looseObject({
  sessions: z.array(chatSessionSchema).max(100),
});

export type ChatSessionsResponse = z.output<typeof chatSessionsResponseSchema>;

export const chatHistoryAttachmentSourceSchema: Loose<{
  kind: z.ZodString;
  id: z.ZodString;
}> = z.looseObject({
  kind: z.string().trim().min(1).max(64),
  id: chatIdSchema,
});

export type ChatHistoryAttachmentSource = z.output<
  typeof chatHistoryAttachmentSourceSchema
>;

export const chatHistoryAttachmentSchema: Loose<{
  kind: z.ZodLiteral<"text">;
  filename: z.ZodString;
  mediaType: z.ZodString;
  sizeBytes: z.ZodNumber;
  createdAt: z.ZodString;
  source: z.ZodOptional<typeof chatHistoryAttachmentSourceSchema>;
}> = z.looseObject({
  kind: z.literal("text"),
  filename: z.string().trim().min(1).max(255),
  mediaType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().nonnegative(),
  createdAt: chatTimestampSchema,
  source: chatHistoryAttachmentSourceSchema.optional(),
});

export type ChatHistoryAttachment = z.output<
  typeof chatHistoryAttachmentSchema
>;

export const chatHistoryMessageSchema: Loose<{
  id: z.ZodString;
  role: z.ZodEnum<{ user: "user"; assistant: "assistant" }>;
  content: z.ZodString;
  toolCalls: typeof assistantTurnSchema.shape.toolCalls;
  attachments: z.ZodOptional<z.ZodArray<typeof chatHistoryAttachmentSchema>>;
  cards: z.ZodOptional<z.ZodArray<typeof chatCardSchema>>;
  askedBefore: z.ZodOptional<typeof askedBeforeSchema>;
}> = z.looseObject({
  id: chatIdSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string().max(1_000_000),
  toolCalls: assistantTurnSchema.shape.toolCalls,
  attachments: z.array(chatHistoryAttachmentSchema).max(100).optional(),
  cards: z.array(chatCardSchema).max(100).optional(),
  /** A published FAQ gave this reply in the model's place. */
  askedBefore: askedBeforeSchema.optional(),
});

export type ChatHistoryMessage = z.output<typeof chatHistoryMessageSchema>;

export const chatMessagesResponseSchema: Loose<{
  messages: z.ZodArray<typeof chatHistoryMessageSchema>;
  playbook: z.ZodOptional<typeof playbookProgressSchema>;
}> = z.looseObject({
  messages: z.array(chatHistoryMessageSchema).max(100),
  playbook: playbookProgressSchema.optional(),
});

export type ChatMessagesResponse = z.output<typeof chatMessagesResponseSchema>;

/** Read-only guest history plus the exact submission's existing receipt. */
export const guestChatSubmissionIdSchema: z.ZodString = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim().length > 0);
export const guestChatHistoryResponseSchema: Strict<{
  messages: z.ZodArray<typeof chatHistoryMessageSchema>;
  submission: z.ZodNullable<typeof guestChatSubmissionStatusSchema>;
}> = z.strictObject({
  messages: z.array(chatHistoryMessageSchema).max(100),
  submission: guestChatSubmissionStatusSchema.nullable(),
});
export type GuestChatHistoryResponse = z.output<
  typeof guestChatHistoryResponseSchema
>;

export const chatTextPartSchema: z.ZodObject<{
  type: z.ZodLiteral<"text">;
  text: z.ZodString;
}> = z.object({
  type: z.literal("text"),
  text: z.string().max(1_000_000),
});

export type ChatTextPart = z.output<typeof chatTextPartSchema>;

export const chatFilePartSchema: z.ZodObject<{
  type: z.ZodLiteral<"file">;
  mediaType: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  url: z.ZodString;
}> = z.object({
  type: z.literal("file"),
  mediaType: z.string().trim().min(1).max(255).optional(),
  filename: z.string().trim().min(1).max(255).optional(),
  url: z.string().min(1).max(2_000_000),
});

export type ChatFilePart = z.output<typeof chatFilePartSchema>;

export const chatUploadRefSchema: z.ZodObject<{
  kind: z.ZodLiteral<"upload">;
  id: z.ZodString;
}> = z.object({
  kind: z.literal("upload"),
  id: chatUploadIdSchema,
});

export type ChatUploadRef = z.output<typeof chatUploadRefSchema>;

export const chatUploadPartSchema: z.ZodObject<{
  type: z.ZodLiteral<"data-upload">;
  data: Loose<{ ref: typeof chatUploadRefSchema }>;
}> = z.object({
  type: z.literal("data-upload"),
  data: z.looseObject({ ref: chatUploadRefSchema }),
});

export type ChatUploadPart = z.output<typeof chatUploadPartSchema>;
export type ChatUploadPartData = ChatUploadPart["data"];

export const chatApprovalResponseSchema: z.ZodObject<{
  id: z.ZodString;
  approved: z.ZodBoolean;
  forPlaybook: z.ZodOptional<z.ZodBoolean>;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodOptional<z.ZodString>;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  title: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: chatIdSchema,
  approved: z.boolean(),
  forPlaybook: z.boolean().optional(),
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256).optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  title: z.string().max(4_096).optional(),
});

export type ChatApprovalResponse = z.output<typeof chatApprovalResponseSchema>;

export const chatApprovalResponsePartSchema: Loose<{
  state: z.ZodLiteral<"approval-responded">;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodOptional<z.ZodString>;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  title: z.ZodOptional<z.ZodString>;
  approval: typeof chatApprovalResponseSchema;
}> = z.looseObject({
  state: z.literal("approval-responded"),
  toolCallId: chatIdSchema.optional(),
  toolName: z.string().trim().min(1).max(256).optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  title: z.string().max(4_096).optional(),
  approval: chatApprovalResponseSchema,
});

export type ChatApprovalResponsePart = z.output<
  typeof chatApprovalResponsePartSchema
>;

export const chatMessageSchema: z.ZodObject<{
  id: z.ZodOptional<z.ZodString>;
  role: z.ZodEnum<{ user: "user"; assistant: "assistant"; system: "system" }>;
  parts: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
  content: z.ZodOptional<z.ZodString>;
}> = z.object({
  id: chatIdSchema.optional(),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(z.unknown()).max(1_000).optional(),
  content: z.string().max(1_000_000).optional(),
});

export type ChatMessage = z.output<typeof chatMessageSchema>;
export type ChatMessageRole = ChatMessage["role"];

export const chatMessageRequestSchema: Strict<{
  id: z.ZodOptional<z.ZodString>;
  messages: z.ZodArray<typeof chatMessageSchema>;
  trigger: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    id: chatIdSchema.optional(),
    messages: z.array(chatMessageSchema).min(1).max(200),
    trigger: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type ChatMessageRequest = z.output<typeof chatMessageRequestSchema>;

/** Guest history is loaded by the server, not replayed as browser authority. */
export const guestChatMessageRequestSchema: Strict<{
  id: z.ZodOptional<z.ZodString>;
  messages: z.ZodArray<
    Strict<{
      id: z.ZodString;
      role: z.ZodLiteral<"user">;
      parts: z.ZodArray<
        Strict<{ type: z.ZodLiteral<"text">; text: z.ZodString }>
      >;
    }>
  >;
}> = z.strictObject({
  id: chatIdSchema.optional(),
  messages: z
    .array(
      z.strictObject({
        id: chatIdSchema,
        role: z.literal("user"),
        parts: z
          .array(z.strictObject({ type: z.literal("text"), text: z.string() }))
          .min(1)
          .max(16),
      }),
    )
    .length(1),
});

const chatJobStatusValueSchema: z.ZodEnum<{
  pending: "pending";
  processing: "processing";
  completed: "completed";
  failed: "failed";
}> = z.enum(["pending", "processing", "completed", "failed"]);

export type ChatJobStatusValue = z.output<typeof chatJobStatusValueSchema>;

export const chatProgressEventSchema: Loose<{
  type: z.ZodEnum<{ job: "job"; batch: "batch" }>;
  status: typeof chatJobStatusValueSchema;
  operationType: z.ZodEnum<{
    file_operations: "file_operations";
    content_operations: "content_operations";
    data_processing: "data_processing";
    batch_processing: "batch_processing";
  }>;
  operationTarget: z.ZodOptional<z.ZodString>;
  message: z.ZodOptional<z.ZodString>;
  progress: z.ZodOptional<
    z.ZodObject<{
      current: z.ZodNumber;
      total: z.ZodNumber;
      percentage: z.ZodNumber;
    }>
  >;
}> = z.looseObject({
  type: z.enum(["job", "batch"]),
  status: chatJobStatusValueSchema,
  operationType: z.enum([
    "file_operations",
    "content_operations",
    "data_processing",
    "batch_processing",
  ]),
  operationTarget: z.string().max(1_024).optional(),
  message: z.string().max(4_096).optional(),
  progress: z
    .object({
      current: z.number().nonnegative(),
      total: z.number().nonnegative(),
      percentage: z.number().min(0).max(100),
    })
    .optional(),
});

export type ChatProgressEvent = z.output<typeof chatProgressEventSchema>;

export const chatToolStatusEventSchema: Loose<{
  status: z.ZodEnum<{
    "tool-running": "tool-running";
    "tool-completed": "tool-completed";
    "tool-awaiting-approval": "tool-awaiting-approval";
    "tool-failed": "tool-failed";
  }>;
  toolName: z.ZodString;
  error: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  status: z.enum([
    "tool-running",
    "tool-completed",
    "tool-awaiting-approval",
    "tool-failed",
  ]),
  toolName: z.string().trim().min(1).max(256),
  error: z.string().max(4_096).optional(),
});

export type ChatToolStatusEvent = z.output<typeof chatToolStatusEventSchema>;
export type ChatToolStatusValue = ChatToolStatusEvent["status"];

/**
 * Version-1 wire events emitted by the Chat stream. These are transport and
 * server-owned lifecycle facts, not assembled UI messages or host view state.
 */
export const chatProtocolEventSchema: z.ZodDiscriminatedUnion<
  [
    Loose<{
      type: z.ZodLiteral<"start">;
      messageId: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{ type: z.ZodLiteral<"start-step"> }>,
    Loose<{ type: z.ZodLiteral<"finish-step"> }>,
    Loose<{
      type: z.ZodLiteral<"finish">;
      finishReason: z.ZodOptional<
        z.ZodEnum<{
          length: "length";
          error: "error";
          stop: "stop";
          "content-filter": "content-filter";
          "tool-calls": "tool-calls";
          other: "other";
        }>
      >;
    }>,
    Loose<{
      type: z.ZodLiteral<"abort">;
      reason: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{ type: z.ZodLiteral<"error">; errorText: z.ZodString }>,
    Loose<{ type: z.ZodLiteral<"text-start">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"text-delta">;
      id: z.ZodString;
      delta: z.ZodString;
    }>,
    Loose<{ type: z.ZodLiteral<"text-end">; id: z.ZodString }>,
    Loose<{ type: z.ZodLiteral<"reasoning-start">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"reasoning-delta">;
      id: z.ZodString;
      delta: z.ZodString;
    }>,
    Loose<{ type: z.ZodLiteral<"reasoning-end">; id: z.ZodString }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-start">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-delta">;
      toolCallId: z.ZodString;
      inputTextDelta: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-available">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      input: z.ZodUnknown;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-input-error">;
      toolCallId: z.ZodString;
      toolName: z.ZodString;
      input: z.ZodUnknown;
      errorText: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-approval-request">;
      playbookLabel: z.ZodOptional<z.ZodString>;
      approvalId: z.ZodString;
      toolCallId: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-available">;
      toolCallId: z.ZodString;
      output: z.ZodUnknown;
      preliminary: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-error">;
      toolCallId: z.ZodString;
      errorText: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"tool-output-denied">;
      toolCallId: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"source-url">;
      sourceId: z.ZodString;
      url: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"source-document">;
      sourceId: z.ZodString;
      mediaType: z.ZodString;
      title: z.ZodString;
      filename: z.ZodOptional<z.ZodString>;
    }>,
    Loose<{
      type: z.ZodLiteral<"file">;
      url: z.ZodString;
      mediaType: z.ZodString;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-progress">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatProgressEventSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-status">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatToolStatusEventSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-tool-result">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatToolResultSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-actions">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatActionsCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-sources">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatSourcesCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-asked-before">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof askedBeforeSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
    Loose<{
      type: z.ZodLiteral<"data-attachment">;
      id: z.ZodOptional<z.ZodString>;
      data: typeof chatAttachmentCardSchema;
      transient: z.ZodOptional<z.ZodBoolean>;
    }>,
  ],
  "type"
> = z.discriminatedUnion("type", [
  z.looseObject({
    type: z.literal("start"),
    messageId: chatIdSchema.optional(),
  }),
  z.looseObject({ type: z.literal("start-step") }),
  z.looseObject({ type: z.literal("finish-step") }),
  z.looseObject({
    type: z.literal("finish"),
    finishReason: z
      .enum([
        "length",
        "error",
        "stop",
        "content-filter",
        "tool-calls",
        "other",
      ])
      .optional(),
  }),
  z.looseObject({
    type: z.literal("abort"),
    reason: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("error"),
    errorText: z.string().max(20_000),
  }),
  z.looseObject({ type: z.literal("text-start"), id: chatIdSchema }),
  z.looseObject({
    type: z.literal("text-delta"),
    id: chatIdSchema,
    delta: z.string().max(1_000_000),
  }),
  z.looseObject({ type: z.literal("text-end"), id: chatIdSchema }),
  z.looseObject({
    type: z.literal("reasoning-start"),
    id: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("reasoning-delta"),
    id: chatIdSchema,
    delta: z.string().max(1_000_000),
  }),
  z.looseObject({
    type: z.literal("reasoning-end"),
    id: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("tool-input-start"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-input-delta"),
    toolCallId: chatIdSchema,
    inputTextDelta: z.string().max(1_000_000),
  }),
  z.looseObject({
    type: z.literal("tool-input-available"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    input: z.unknown(),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-input-error"),
    toolCallId: chatIdSchema,
    toolName: z.string().trim().min(1).max(256),
    input: z.unknown(),
    errorText: z.string().max(20_000),
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("tool-approval-request"),
    playbookLabel: z.string().optional(),
    approvalId: chatIdSchema,
    toolCallId: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("tool-output-available"),
    toolCallId: chatIdSchema,
    output: z.unknown(),
    preliminary: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("tool-output-error"),
    toolCallId: chatIdSchema,
    errorText: z.string().max(20_000),
  }),
  z.looseObject({
    type: z.literal("tool-output-denied"),
    toolCallId: chatIdSchema,
  }),
  z.looseObject({
    type: z.literal("source-url"),
    sourceId: chatIdSchema,
    url: chatLinkUrlSchema,
    title: z.string().max(4_096).optional(),
  }),
  z.looseObject({
    type: z.literal("source-document"),
    sourceId: chatIdSchema,
    mediaType: z.string().trim().min(1).max(255),
    title: z.string().max(4_096),
    filename: z.string().trim().min(1).max(255).optional(),
  }),
  z.looseObject({
    type: z.literal("file"),
    url: chatLinkUrlSchema,
    mediaType: z.string().trim().min(1).max(255),
  }),
  z.looseObject({
    type: z.literal("data-progress"),
    id: chatIdSchema.optional(),
    data: chatProgressEventSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-status"),
    id: chatIdSchema.optional(),
    data: chatToolStatusEventSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-tool-result"),
    id: chatIdSchema.optional(),
    data: chatToolResultSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-actions"),
    id: chatIdSchema.optional(),
    data: chatActionsCardSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-sources"),
    id: chatIdSchema.optional(),
    data: chatSourcesCardSchema,
    transient: z.boolean().optional(),
  }),
  // A published FAQ answered the visitor's question in the model's place.
  z.looseObject({
    type: z.literal("data-asked-before"),
    id: chatIdSchema.optional(),
    data: askedBeforeSchema,
    transient: z.boolean().optional(),
  }),
  z.looseObject({
    type: z.literal("data-attachment"),
    id: chatIdSchema.optional(),
    data: chatAttachmentCardSchema,
    transient: z.boolean().optional(),
  }),
]);

export type ChatProtocolEvent = z.output<typeof chatProtocolEventSchema>;

export const chatContextHandoffResponseSchema: Strict<{
  conversationId: z.ZodString;
}> = z.strictObject({
  conversationId: chatIdSchema,
});

export type ChatContextHandoffResponse = z.output<
  typeof chatContextHandoffResponseSchema
>;

// A private working copy, never conversation content or a saved entry.
export const chatCanvasLimit = 250_000;
export const chatCanvasSchema: Strict<{
  entityType: z.ZodString;
  id: z.ZodString;
  baseContentHash: z.ZodString;
  body: z.ZodString;
  folded: z.ZodBoolean;
  cursor: z.ZodNumber;
}> = z.strictObject({
  entityType: chatIdSchema,
  id: chatIdSchema,
  baseContentHash: chatIdSchema,
  body: z.string().max(chatCanvasLimit),
  folded: z.boolean(),
  cursor: z.number().int().min(0).max(chatCanvasLimit),
});
export const chatCanvasStateSchema: Strict<{
  revision: z.ZodString;
  value: z.ZodNullable<typeof chatCanvasSchema>;
}> = z.strictObject({
  revision: z.string().max(64),
  value: chatCanvasSchema.nullable(),
});
export const chatCanvasRequestSchema: Strict<{
  expectedUserId: z.ZodString;
  session: z.ZodString;
  canvas: z.ZodNullable<typeof chatCanvasStateSchema>;
}> = z.strictObject({
  expectedUserId: chatIdSchema,
  session: chatIdSchema,
  canvas: chatCanvasStateSchema.nullable(),
});
export const chatCanvasResponseSchema: Strict<{
  revision: z.ZodString;
  value: z.ZodNullable<typeof chatCanvasSchema>;
  conflict: z.ZodBoolean;
}> = chatCanvasStateSchema.extend({ conflict: z.boolean() });
export type ChatCanvas = z.output<typeof chatCanvasSchema>;
export type ChatCanvasState = z.output<typeof chatCanvasStateSchema>;
export type ChatCanvasRequest = z.output<typeof chatCanvasRequestSchema>;
export type ChatCanvasResponse = z.output<typeof chatCanvasResponseSchema>;

const draftText = z.string().max(32000);
type DraftSchema = Strict<{ text: z.ZodString; revision: z.ZodString }>;
export const chatContinuityRequestSchema: Strict<{
  expectedUserId: z.ZodString;
  session: z.ZodOptional<z.ZodNullable<z.ZodString>>;
  pin: z.ZodOptional<Strict<{ id: z.ZodString; pinned: z.ZodBoolean }>>;
  bookmark: z.ZodOptional<
    Strict<{
      conversationId: z.ZodString;
      messageId: z.ZodString;
      saved: z.ZodBoolean;
    }>
  >;
  read: z.ZodOptional<Strict<{ id: z.ZodString; at: z.ZodString }>>;
  draft: z.ZodOptional<DraftSchema>;
}> = z.strictObject({
  expectedUserId: chatIdSchema,
  // Omit for marks only; null explicitly selects the new-conversation draft.
  session: chatIdSchema.nullable().optional(),
  pin: z.strictObject({ id: chatIdSchema, pinned: z.boolean() }).optional(),
  bookmark: z
    .strictObject({
      conversationId: chatIdSchema,
      messageId: chatIdSchema,
      saved: z.boolean(),
    })
    .optional(),
  read: z
    .strictObject({
      id: chatIdSchema,
      at: z.string().datetime({ offset: true }),
    })
    .optional(),
  draft: z
    .strictObject({ text: draftText, revision: z.string().max(64) })
    .optional(),
});
export const chatContinuitySchema: Strict<{
  since: z.ZodNumber;
  pins: z.ZodArray<z.ZodString>;
  bookmarks: z.ZodOptional<
    z.ZodArray<z.ZodTuple<[z.ZodString, z.ZodString], null>>
  >;
  read: z.ZodArray<z.ZodTuple<[z.ZodString, z.ZodString], null>>;
  draft: DraftSchema;
  conflict: z.ZodBoolean;
}> = z.strictObject({
  since: z.number(),
  pins: z.array(chatIdSchema).max(500),
  bookmarks: z
    .array(z.tuple([chatIdSchema, chatIdSchema]))
    .max(500)
    .optional(),
  read: z.array(z.tuple([chatIdSchema, z.string()])).max(500),
  draft: z.strictObject({ text: draftText, revision: z.string() }),
  conflict: z.boolean(),
});
export type ChatContinuityRequest = z.output<
  typeof chatContinuityRequestSchema
>;
export type ChatContinuity = z.output<typeof chatContinuitySchema>;

export const branchChatSessionRequestSchema: Strict<{
  messageId: z.ZodString;
}> = z.strictObject({ messageId: chatIdSchema });

export const renameChatSessionRequestSchema: Strict<{
  title: z.ZodString;
}> = z
  .object({
    title: chatTitleSchema,
  })
  .strict();

export type RenameChatSessionRequest = z.output<
  typeof renameChatSessionRequestSchema
>;

export const renameChatSessionResponseSchema: z.ZodObject<{
  renamed: z.ZodBoolean;
  title: z.ZodString;
}> = z.object({
  renamed: z.boolean(),
  title: chatTitleSchema,
});

export type RenameChatSessionResponse = z.output<
  typeof renameChatSessionResponseSchema
>;

export const archiveChatSessionResponseSchema: z.ZodObject<{
  archived: z.ZodBoolean;
}> = z.object({
  archived: z.boolean(),
});

export type ArchiveChatSessionResponse = z.output<
  typeof archiveChatSessionResponseSchema
>;

export const deleteChatSessionResponseSchema: z.ZodObject<{
  deleted: z.ZodBoolean;
}> = z.object({
  deleted: z.boolean(),
});

export type DeleteChatSessionResponse = z.output<
  typeof deleteChatSessionResponseSchema
>;

export const chatActionRequestSchema: Strict<{
  conversationId: z.ZodString;
  action: typeof agentEventActionSchema;
}> = z
  .object({
    conversationId: chatIdSchema,
    action: agentEventActionSchema,
  })
  .strict();

export type ChatActionRequest = z.output<typeof chatActionRequestSchema>;

export const chatJobStatusSchema: Loose<{
  id: z.ZodString;
  status: typeof chatJobStatusValueSchema;
  message: z.ZodOptional<z.ZodString>;
}> = z.looseObject({
  id: chatIdSchema,
  status: chatJobStatusValueSchema,
  message: z.string().max(4_096).optional(),
});

export type ChatJobStatus = z.output<typeof chatJobStatusSchema>;

export const chatUploadResponseSchema: Loose<{
  id: z.ZodString;
  ref: typeof chatUploadRefSchema;
  filename: z.ZodString;
  mediaType: z.ZodString;
  sizeBytes: z.ZodNumber;
  createdAt: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodString;
}> = z
  .looseObject({
    id: chatUploadIdSchema,
    ref: chatUploadRefSchema,
    filename: z.string().trim().min(1).max(255),
    mediaType: z.string().trim().min(1).max(255),
    sizeBytes: z.number().int().nonnegative(),
    createdAt: chatTimestampSchema,
    url: chatRelativeUrlSchema,
    downloadUrl: chatRelativeUrlSchema,
  })
  .refine((upload) => upload.id === upload.ref.id, {
    path: ["ref", "id"],
    message: "Upload response ids must match",
  });

export type ChatUploadResponse = z.output<typeof chatUploadResponseSchema>;

export type ChatFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface ChatClientOptions {
  apiPath?: string | undefined;
  fetch?: ChatFetch | undefined;
  credentials?: RequestCredentials | undefined;
}

export interface ChatClient {
  getThread(conversationId: string): Promise<ChatMessagesResponse>;
  readonly version: typeof CHAT_API_VERSION;
  readonly paths: ChatApiPaths;
  /** Use a guest API base path. Establishes a credential, not a conversation. */
  openGuestSession(): Promise<GuestChatSessionResponse>;
  streamMessages(
    request: ChatMessageRequest,
    options?: { signal?: AbortSignal | undefined },
  ): Promise<Response>;
  listSessions(query?: ChatSessionListQuery): Promise<ChatSession[]>;
  syncChat(input: ChatContinuityRequest): Promise<ChatContinuity>;
  syncCanvas(input: ChatCanvasRequest): Promise<ChatCanvasResponse>;
  getMessages(conversationId: string): Promise<ChatHistoryMessage[]>;
  getGuestHistory(
    conversationId: string,
    submissionId: string,
  ): Promise<GuestChatHistoryResponse>;
  renameSession(
    conversationId: string,
    title: string,
  ): Promise<RenameChatSessionResponse>;
  branchSession(
    conversationId: string,
    messageId: string,
  ): Promise<ChatContextHandoffResponse>;
  archiveSession(conversationId: string): Promise<ArchiveChatSessionResponse>;
  deleteSession(conversationId: string): Promise<DeleteChatSessionResponse>;
  getJobStatus(jobId: string): Promise<ChatJobStatus>;
  openContextSession(
    request: ChatContextHandoffRequest,
  ): Promise<ChatContextHandoffResponse>;
  runAction(request: ChatActionRequest): Promise<ChatActionResponse>;
  upload(file: Blob, filename: string): Promise<ChatUploadResponse>;
  getUploadUrl(uploadId: string, download?: boolean): string;
  getDocumentAttachmentUrl(documentId: string, download?: boolean): string;
  getImageAttachmentUrl(imageId: string, download?: boolean): string;
}

export type ChatApiErrorKind = "http" | "invalid-response";

export class ChatApiError extends Error {
  public readonly operation: string;
  public readonly status: number;
  public readonly kind: ChatApiErrorKind;
  /** Validated duplicate-send status, so a lost first response can recover its locator. */
  public readonly guestSubmission: GuestChatSubmissionStatus | undefined;
  /** Validated reason a guest question was turned away, and when that ends if the brain said. */
  public readonly guestRefusal: GuestChatRefusal | undefined;

  public constructor(
    operation: string,
    status: number,
    kind: ChatApiErrorKind = "http",
    guestSubmission?: GuestChatSubmissionStatus,
    guestRefusal?: GuestChatRefusal,
  ) {
    super(`Chat API could not ${operation} (${status})`);
    this.name = "ChatApiError";
    this.operation = operation;
    this.status = status;
    this.kind = kind;
    this.guestRefusal = guestRefusal;
    // Recovery data is not routine error telemetry; keep its locator out of
    // ordinary error serialization while allowing explicit client recovery.
    Object.defineProperty(this, "guestSubmission", {
      value: guestSubmission,
      enumerable: false,
      writable: false,
    });
  }
}

function parseChatProtocolLine(line: string): ChatProtocolEvent | undefined {
  const normalized = line.endsWith("\r") ? line.slice(0, -1) : line;
  if (!normalized.startsWith("data:")) return undefined;
  const payload = normalized.slice(5).trimStart();
  if (payload.length === 0 || payload === "[DONE]") return undefined;

  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }
  const parsed = chatProtocolEventSchema.safeParse(value);
  if (!parsed.success) {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }
  return parsed.data;
}

/** Decode the versioned SSE protocol without assembling host-owned UI state. */
export async function* readChatProtocolEvents(
  response: Response,
): AsyncGenerator<ChatProtocolEvent> {
  if (!response.ok) {
    throw new ChatApiError("read stream", response.status);
  }
  if (!response.body) {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }

  // Read through the reader rather than iterating the body: this contract also
  // runs in browsers that do not async-iterate a ReadableStream.
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let finished = false;
  try {
    while (!finished) {
      const { value, done } = await reader.read();
      finished = done;
      buffered += decoder.decode(value, { stream: !done });
      // Everything before the last newline is a complete line; the tail is not.
      const lines = buffered.split("\n");
      buffered = lines.pop() ?? "";
      for (const line of lines) {
        const event = parseChatProtocolLine(line);
        if (event) yield event;
      }
    }
    if (buffered.length > 0) {
      const event = parseChatProtocolLine(buffered);
      if (event) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}

export function createChatClient(options: ChatClientOptions = {}): ChatClient {
  const paths = createChatApiPaths(options.apiPath);
  const fetchFn = options.fetch ?? globalThis.fetch;
  const credentials = options.credentials ?? "include";

  async function requestJson<T>(
    operation: string,
    url: string,
    schema: z.ZodType<T>,
    init?: RequestInit,
  ): Promise<T> {
    const response = await fetchFn(url, {
      ...init,
      credentials,
    });
    if (!response.ok) {
      throw new ChatApiError(operation, response.status);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ChatApiError(operation, 502, "invalid-response");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ChatApiError(operation, 502, "invalid-response");
    }
    return parsed.data;
  }

  function withId(path: string, id: string): string {
    const parsedId = chatIdSchema.parse(id);
    return `${path}?id=${encodeURIComponent(parsedId)}`;
  }

  function withDownload(path: string, id: string, download: boolean): string {
    const base = withId(path, id);
    return download ? `${base}&download=1` : base;
  }

  function getThread(conversationId: string): Promise<ChatMessagesResponse> {
    return requestJson(
      "load messages",
      withId(paths.messages, conversationId),
      chatMessagesResponseSchema,
    );
  }

  return {
    version: CHAT_API_VERSION,
    paths,
    getThread,
    async openGuestSession(): Promise<GuestChatSessionResponse> {
      return requestJson(
        "open guest session",
        `${paths.stream}/session`,
        guestChatSessionResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
    },
    async streamMessages(
      request: ChatMessageRequest,
      streamOptions: { signal?: AbortSignal | undefined } = {},
    ): Promise<Response> {
      const body = chatMessageRequestSchema.parse(request);
      const response = await fetchFn(paths.stream, {
        method: "POST",
        credentials,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...(streamOptions.signal ? { signal: streamOptions.signal } : {}),
      });
      if (!response.ok) {
        let submission: GuestChatSubmissionStatus | undefined;
        let refusal: GuestChatRefusal | undefined;
        if ([409, 429, 503].includes(response.status)) {
          try {
            const body: unknown = await response.json();
            const status = guestChatSubmissionStatusSchema.safeParse(body);
            const refused = guestChatRefusalSchema.safeParse(body);
            if (response.status === 409 && status.success)
              submission = status.data;
            if (response.status !== 409 && refused.success)
              refusal = refused.data;
          } catch {
            // Non-JSON refusals remain ordinary HTTP errors; never expose raw bodies.
          }
        }
        throw new ChatApiError(
          "send messages",
          response.status,
          "http",
          submission,
          refusal,
        );
      }
      return response;
    },
    async listSessions(
      options: ChatSessionListQuery = {},
    ): Promise<ChatSession[]> {
      const query = chatSessionListQuerySchema.parse(options);
      const params = new URLSearchParams();
      if (query.query) params.set("q", query.query);
      if (query.archived) params.set("archived", "true");
      if (query.offset) params.set("offset", String(query.offset));
      if (query.limit !== 25) params.set("limit", String(query.limit));
      const suffix = params.size ? `?${params.toString()}` : "";
      const response = await requestJson(
        "list sessions",
        `${paths.sessions}${suffix}`,
        chatSessionsResponseSchema,
      );
      return response.sessions;
    },
    async getMessages(conversationId: string): Promise<ChatHistoryMessage[]> {
      return (await getThread(conversationId)).messages;
    },
    async getGuestHistory(
      conversationId: string,
      submissionId: string,
    ): Promise<GuestChatHistoryResponse> {
      return requestJson(
        "check guest history",
        `${withId(paths.messages, conversationId)}&submissionId=${encodeURIComponent(guestChatSubmissionIdSchema.parse(submissionId))}`,
        guestChatHistoryResponseSchema,
      );
    },
    async renameSession(
      conversationId: string,
      title: string,
    ): Promise<RenameChatSessionResponse> {
      const body = renameChatSessionRequestSchema.parse({ title });
      return requestJson(
        "rename session",
        withId(paths.sessions, conversationId),
        renameChatSessionResponseSchema,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    },
    syncCanvas(input: ChatCanvasRequest): Promise<ChatCanvasResponse> {
      const body = JSON.stringify(chatCanvasRequestSchema.parse(input));
      return requestJson(
        "sync canvas",
        paths.continuity,
        chatCanvasResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive:
            input.canvas !== null &&
            new TextEncoder().encode(body).length < 60000,
        },
      );
    },
    syncChat(input: ChatContinuityRequest): Promise<ChatContinuity> {
      return requestJson("sync chat", paths.continuity, chatContinuitySchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatContinuityRequestSchema.parse(input)),
      });
    },
    async branchSession(
      conversationId: string,
      messageId: string,
    ): Promise<ChatContextHandoffResponse> {
      return requestJson(
        "branch session",
        withId(paths.sessions, conversationId),
        chatContextHandoffResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            branchChatSessionRequestSchema.parse({ messageId }),
          ),
        },
      );
    },
    async archiveSession(
      conversationId: string,
    ): Promise<ArchiveChatSessionResponse> {
      return requestJson(
        "archive session",
        withId(paths.sessionArchive, conversationId),
        archiveChatSessionResponseSchema,
        { method: "PUT" },
      );
    },
    async deleteSession(
      conversationId: string,
    ): Promise<DeleteChatSessionResponse> {
      return requestJson(
        "delete session",
        withId(paths.sessions, conversationId),
        deleteChatSessionResponseSchema,
        { method: "DELETE" },
      );
    },
    getJobStatus(jobId: string): Promise<ChatJobStatus> {
      return requestJson(
        "load job status",
        withId(paths.jobStatus, jobId),
        chatJobStatusSchema,
      );
    },
    openContextSession(
      request: ChatContextHandoffRequest,
    ): Promise<ChatContextHandoffResponse> {
      return requestJson(
        "open context session",
        paths.contextSessions,
        chatContextHandoffResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chatContextHandoffRequestSchema.parse(request)),
        },
      );
    },
    runAction(request: ChatActionRequest): Promise<ChatActionResponse> {
      const body = chatActionRequestSchema.parse(request);
      return requestJson(
        "run action",
        paths.actions,
        chatActionResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    },
    async upload(file: Blob, filename: string): Promise<ChatUploadResponse> {
      const normalizedFilename = z
        .string()
        .trim()
        .min(1)
        .max(255)
        .parse(filename);
      const form = new FormData();
      form.set("file", file, normalizedFilename);
      return requestJson(
        "upload file",
        paths.uploads,
        chatUploadResponseSchema,
        {
          method: "POST",
          body: form,
        },
      );
    },
    getUploadUrl(uploadId: string, download = false): string {
      return withDownload(paths.uploads, uploadId, download);
    },
    getDocumentAttachmentUrl(documentId: string, download = false): string {
      return withDownload(paths.documentAttachments, documentId, download);
    },
    getImageAttachmentUrl(imageId: string, download = false): string {
      return withDownload(paths.imageAttachments, imageId, download);
    },
  };
}

export {
  ASK_SOURCES_EVENT,
  askSourcesDetailSchema,
  type AskSourcesDetail,
} from "./ask-box";
