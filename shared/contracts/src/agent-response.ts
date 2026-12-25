import { stripUndefinedDeep } from "@brains/utils/strip-undefined";
import { z } from "@brains/utils/zod";
import { httpUrlSchema } from "@brains/utils/http-url";
import {
  formatEntryAddress,
  parseEntryAddress,
} from "@brains/utils/entry-address";
import { sourceBrainSchema } from "./ask-box";
import {
  guestScreeningOutcomeSchema,
  guestTurnSettlementSchema,
} from "./guest-execution";

/**
 * What anyone who asked is told when a turn fails unexpectedly. The error
 * itself, which can name a provider account, a path or an address, is only
 * for the brain's log.
 */
export const agentTurnFailedMessage =
  "I could not answer this one because something went wrong. Send it again if it still matters.";

/** The same of an approved action that broke off: it may have run already. */
export const approvedActionFailedMessage =
  "Something went wrong while I was doing this, so I cannot say whether it was done. Check before you ask for it again.";

type PendingConfirmationSchema = z.ZodObject<{
  playbookStep: z.ZodOptional<z.ZodString>;
  playbookLabel: z.ZodOptional<z.ZodString>;
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  args: z.ZodUnknown;
}>;

export const PendingConfirmationSchema: PendingConfirmationSchema = z.object({
  playbookStep: z.string().optional(),
  playbookLabel: z.string().optional(),
  id: z.string(),
  toolCallId: z.string().optional(),
  toolName: z.string(),
  summary: z.string(),
  completionSummary: z.string().optional(),
  preview: z.string().optional(),
  args: z.unknown(),
});

export type PendingConfirmation = z.output<typeof PendingConfirmationSchema>;

type ToolApprovalCardStateSchema = z.ZodEnum<{
  "approval-requested": "approval-requested";
  "approval-responded": "approval-responded";
  "output-available": "output-available";
  "output-denied": "output-denied";
  "output-error": "output-error";
}>;

export const ToolApprovalCardStateSchema: ToolApprovalCardStateSchema = z.enum([
  "approval-requested",
  "approval-responded",
  "output-available",
  "output-denied",
  "output-error",
]);

export type ToolApprovalCardState = z.output<
  typeof ToolApprovalCardStateSchema
>;

type ToolApprovalCardSchema = z.ZodObject<{
  playbookLabel: z.ZodOptional<z.ZodString>;
  kind: z.ZodLiteral<"tool-approval">;
  id: z.ZodString;
  toolCallId: z.ZodOptional<z.ZodString>;
  toolName: z.ZodString;
  input: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  summary: z.ZodString;
  completionSummary: z.ZodOptional<z.ZodString>;
  preview: z.ZodOptional<z.ZodString>;
  state: ToolApprovalCardStateSchema;
  output: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<z.ZodString>;
}>;

export const ToolApprovalCardSchema: ToolApprovalCardSchema = z.object({
  playbookLabel: z.string().optional(),
  kind: z.literal("tool-approval"),
  id: z.string(),
  toolCallId: z.string().optional(),
  toolName: z.string(),
  input: z.record(z.string(), z.unknown()).optional(),
  summary: z.string(),
  completionSummary: z.string().optional(),
  preview: z.string().optional(),
  state: ToolApprovalCardStateSchema,
  output: z.unknown().optional(),
  error: z.string().optional(),
});

export type ToolApprovalCard = z.output<typeof ToolApprovalCardSchema>;

type AttachmentCardSourceSchema = z.ZodObject<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  attachmentType: z.ZodOptional<z.ZodString>;
}>;

export const AttachmentCardSourceSchema: AttachmentCardSourceSchema = z.object({
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  attachmentType: z.string().optional(),
});

export type AttachmentCardSource = z.output<typeof AttachmentCardSourceSchema>;

type AttachmentCardDataSchema = z.ZodObject<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<AttachmentCardSourceSchema>;
}>;

export const AttachmentCardDataSchema: AttachmentCardDataSchema = z.object({
  mediaType: z.string().min(1),
  url: z.string().min(1),
  downloadUrl: z.string().min(1).optional(),
  previewUrl: z.string().min(1).optional(),
  filename: z.string().min(1).optional(),
  sizeBytes: z.number().nonnegative().optional(),
  source: AttachmentCardSourceSchema.optional(),
});

export type AttachmentCardData = z.output<typeof AttachmentCardDataSchema>;

type AttachmentCardSchema = z.ZodObject<{
  kind: z.ZodLiteral<"attachment">;
  id: z.ZodString;
  jobId: z.ZodOptional<z.ZodString>;
  title: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  attachment: AttachmentCardDataSchema;
}>;

export const AttachmentCardSchema: AttachmentCardSchema = z.object({
  kind: z.literal("attachment"),
  id: z.string(),
  jobId: z.string().optional(),
  title: z.string(),
  description: z.string().optional(),
  attachment: AttachmentCardDataSchema,
});

export type AttachmentCard = z.output<typeof AttachmentCardSchema>;

type SourceCitationSchema = z.ZodObject<{
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  source: z.ZodString;
  url: z.ZodCatch<z.ZodOptional<z.ZodURL>>;
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  excerpt: z.ZodOptional<z.ZodString>;
  provenance: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  brain: z.ZodOptional<typeof sourceBrainSchema>;
  address: z.ZodOptional<z.ZodString>;
}>;

/** Whether text is the address of another brain's entry: `@yeehaa.io/post/x`. */
function isOtherBrainAddress(written: string): boolean {
  return parseEntryAddress(written)?.brain !== undefined;
}

export const SourceCitationSchema: SourceCitationSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  source: z.string().min(1),
  /**
   * The source's web page. Clients link it as it stands, so an address that
   * is not an absolute http(s) URL (`javascript:`, `data:`, a bare path) is
   * dropped and the source is shown without a link.
   */
  url: httpUrlSchema.optional().catch(undefined),
  entityType: z.string().min(1).optional(),
  entityId: z.string().min(1).optional(),
  excerpt: z.string().min(1).optional(),
  provenance: z.record(z.string(), z.unknown()).optional(),
  /** The brain whose published piece this is, when it is not this brain's own. */
  brain: sourceBrainSchema.optional(),
  /**
   * The address of the entry, `@yeehaa.io/post/x`, when it is another
   * brain's: the editors open it as they open a link to that entry.
   */
  address: z
    .string()
    .refine(isOtherBrainAddress, "Not an address of another brain's entry")
    .optional(),
});

export type SourceCitation = z.output<typeof SourceCitationSchema>;

/**
 * A source a peer cited, with the address of its entry: the peer's domain
 * and the type and id the peer reported, or the address the peer gave. It
 * is named by that address too, so it is never taken for an entry of this
 * brain with the same type and id. A source the peer said is another
 * brain's without an address, or one that names no entry, gets none, as
 * does a type or id an address cannot hold.
 */
export function addressedPeerSource(
  domain: string,
  source: SourceCitation,
): SourceCitation {
  if (source.address !== undefined) return { ...source, id: source.address };
  if (source.brain !== undefined) return source;
  const { entityType: type, entityId: id } = source;
  if (type === undefined || id === undefined) return source;
  const brain = domain.toLowerCase();
  const address = formatEntryAddress({ brain, type, id });
  const read = parseEntryAddress(address);
  const exact =
    read?.brain === brain &&
    read.type === type &&
    read.id === id &&
    read.heading === undefined;
  return exact ? { ...source, id: address, address } : source;
}

type SourcesCardSchema = z.ZodObject<{
  kind: z.ZodLiteral<"sources">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  sources: z.ZodArray<SourceCitationSchema>;
}>;

export const SourcesCardSchema: SourcesCardSchema = z.object({
  kind: z.literal("sources"),
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  sources: z.array(SourceCitationSchema).min(1),
});

export type SourcesCard = z.output<typeof SourcesCardSchema>;

type PromptChatActionSchema = z.ZodObject<{
  type: z.ZodLiteral<"prompt">;
  id: z.ZodString;
  label: z.ZodString;
  prompt: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
}>;

export const PromptChatActionSchema: PromptChatActionSchema = z.object({
  type: z.literal("prompt"),
  id: z.string().min(1),
  label: z.string().min(1),
  prompt: z.string().min(1),
  description: z.string().min(1).optional(),
});

export type PromptChatAction = z.output<typeof PromptChatActionSchema>;

type EventChatActionSchema = z.ZodObject<{
  type: z.ZodLiteral<"event">;
  id: z.ZodString;
  label: z.ZodString;
  event: z.ZodString;
  fromState: z.ZodOptional<z.ZodString>;
  description: z.ZodOptional<z.ZodString>;
}>;

export const EventChatActionSchema: EventChatActionSchema = z.object({
  type: z.literal("event"),
  id: z.string().min(1),
  label: z.string().min(1),
  event: z.string().min(1),
  /** State id the action was rendered for; echoed back so stale clicks can be rejected. */
  fromState: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
});

export type EventChatAction = z.output<typeof EventChatActionSchema>;

type ChatActionSchema = z.ZodDiscriminatedUnion<
  [PromptChatActionSchema, EventChatActionSchema]
>;

export const ChatActionSchema: ChatActionSchema = z.discriminatedUnion("type", [
  PromptChatActionSchema,
  EventChatActionSchema,
]);

export type ChatAction = z.output<typeof ChatActionSchema>;

type ActionsCardSchema = z.ZodObject<{
  kind: z.ZodLiteral<"actions">;
  id: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  defaultOpen: z.ZodOptional<z.ZodBoolean>;
  actions: z.ZodArray<ChatActionSchema>;
}>;

export const ActionsCardSchema: ActionsCardSchema = z.object({
  kind: z.literal("actions"),
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  defaultOpen: z.boolean().optional(),
  actions: z.array(ChatActionSchema).min(1),
});

export type ActionsCard = z.output<typeof ActionsCardSchema>;

type StructuredChatCardSchema = z.ZodDiscriminatedUnion<
  [
    ToolApprovalCardSchema,
    AttachmentCardSchema,
    SourcesCardSchema,
    ActionsCardSchema,
  ]
>;

export const StructuredChatCardSchema: StructuredChatCardSchema =
  z.discriminatedUnion("kind", [
    ToolApprovalCardSchema,
    AttachmentCardSchema,
    SourcesCardSchema,
    ActionsCardSchema,
  ]);

export type StructuredChatCard = z.output<typeof StructuredChatCardSchema>;

type ToolResultErrorDataSchema = z.ZodObject<{
  message: z.ZodString;
  code: z.ZodOptional<z.ZodString>;
}>;

type ToolResultDataSchema = z.ZodObject<{
  toolName: z.ZodString;
  args: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  jobId: z.ZodOptional<z.ZodString>;
  data: z.ZodOptional<z.ZodUnknown>;
  error: z.ZodOptional<ToolResultErrorDataSchema>;
}>;

export const ToolResultDataSchema: ToolResultDataSchema = z.object({
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()).optional(),
  jobId: z.string().optional(),
  data: z.unknown().optional(),
  error: z
    .object({
      message: z.string(),
      code: z.string().optional(),
    })
    .optional(),
});

export type ToolResultData = z.output<typeof ToolResultDataSchema>;
export type ToolResultErrorData = z.output<ToolResultErrorDataSchema>;

type AgentResponseUsageSchema = z.ZodObject<{
  promptTokens: z.ZodNumber;
  completionTokens: z.ZodNumber;
  totalTokens: z.ZodNumber;
}>;

type AgentResponseSchema = z.ZodObject<{
  text: z.ZodString;
  confirmationFollowUp: z.ZodOptional<z.ZodString>;
  error: z.ZodOptional<z.ZodString>;
  toolResults: z.ZodOptional<z.ZodArray<ToolResultDataSchema>>;
  cards: z.ZodOptional<z.ZodArray<StructuredChatCardSchema>>;
  pendingConfirmations: z.ZodOptional<z.ZodArray<PendingConfirmationSchema>>;
  approvalState: z.ZodOptional<
    z.ZodEnum<{ expired: "expired"; waiting: "waiting" }>
  >;
  usage: AgentResponseUsageSchema;
  guestSettlement: z.ZodOptional<typeof guestTurnSettlementSchema>;
  guestScreening: z.ZodOptional<typeof guestScreeningOutcomeSchema>;
  askedBefore: z.ZodOptional<AskedBeforeSchema>;
}>;

type AskedBeforeSchema = z.ZodObject<{ faqId: z.ZodString }>;

/** A published FAQ answered the turn in the model's place. */
export const askedBeforeSchema: AskedBeforeSchema = z.object({
  faqId: z.string().min(1),
});

export type AskedBefore = z.output<typeof askedBeforeSchema>;

export const AgentResponseSchema: AgentResponseSchema = z.object({
  text: z.string(),
  /** Already included in text. Keep it when a native card replaces the receipt. */
  confirmationFollowUp: z.string().optional(),
  // Explicit failure metadata; transports must not infer failure from prose.
  error: z.string().optional(),
  toolResults: z.array(ToolResultDataSchema).optional(),
  cards: z.array(StructuredChatCardSchema).optional(),
  pendingConfirmations: z.array(PendingConfirmationSchema).optional(),
  /**
   * Set when an answer to an approval neither ran nor declined it: it is gone,
   * or it still waits for someone who may answer it. The text says so without
   * what the approval was for, which not everyone there may see any more.
   */
  approvalState: z.enum(["expired", "waiting"]).optional(),
  usage: z.object({
    promptTokens: z.number(),
    completionTokens: z.number(),
    totalTokens: z.number(),
  }),
  /** A guest turn's provider usage and settled cost; never set for owners. */
  guestSettlement: guestTurnSettlementSchema.optional(),
  /** What screening did with a guest turn's question; never set for owners. */
  guestScreening: guestScreeningOutcomeSchema.optional(),
  /** Set when a published FAQ answered a visitor's question before the model. */
  askedBefore: askedBeforeSchema.optional(),
});

export type AgentResponse = z.output<typeof AgentResponseSchema>;
export type AgentResponseUsage = z.output<AgentResponseUsageSchema>;

const responseWithCardsSchema = z.looseObject({ cards: z.array(z.unknown()) });

/** Cards accompany an answer: a malformed card is left out, never the answer. */
function withValidCards(value: unknown): unknown {
  const parsed = responseWithCardsSchema.safeParse(value);
  if (!parsed.success) return value;
  return {
    ...parsed.data,
    cards: parsed.data.cards.filter(
      (card) => StructuredChatCardSchema.safeParse(card).success,
    ),
  };
}

type AgentResponseAnswerSchema = z.ZodPreprocess<AgentResponseSchema>;

/**
 * An agent response read the way transports read it: undefined fields are
 * dropped and a malformed card is left out, never the answer.
 */
export const agentResponseAnswerSchema: AgentResponseAnswerSchema =
  z.preprocess(
    (value) => withValidCards(stripUndefinedDeep(value)),
    AgentResponseSchema,
  );

export function parseAgentResponse(value: unknown): AgentResponse {
  return agentResponseAnswerSchema.parse(value);
}
