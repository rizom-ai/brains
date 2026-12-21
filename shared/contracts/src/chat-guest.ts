import { z } from "@brains/utils/zod";
import { askContentSchema } from "./ask-content";
import { chatSourcesCardSchema, type ChatCard } from "./chat-cards";
import { chatIdSchema, type Strict } from "./chat-field-schemas";
import { chatHistoryMessageSchema } from "./chat-history";

/** Server-owned conversation scope; never derive it from browser role claims. */
export const guestInterfaceType = "web-chat-guest";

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

/** Presentation projection, not authorization: callers must use guest-scoped
 * runtime results or owned guest history. Never pass arbitrary operator cards. */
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
