import { z } from "@brains/utils/zod";
import { agentContextPermissionLevelSchema } from "./agent-context";
import { assistantTurnSchema } from "./assistant-turn";
import { defineBusContract, type BusContract } from "./bus-contract";

type ReplyDraftRequestSchema = z.ZodObject<{
  conversationId: z.ZodString;
  userPermissionLevel: typeof agentContextPermissionLevelSchema;
  question: z.ZodString;
  precedingMessage: z.ZodOptional<z.ZodString>;
  reply: z.ZodString;
  turn: typeof assistantTurnSchema;
}>;

export const replyDraftRequestSchema: ReplyDraftRequestSchema = z.object({
  conversationId: z.string().min(1),
  /** The level of everyone who will read the answer. */
  userPermissionLevel: agentContextPermissionLevelSchema,
  question: z.string(),
  /** What the assistant said just before the question. */
  precedingMessage: z.string().optional(),
  reply: z.string().min(1),
  /** The facts the host will save with the reply. */
  turn: assistantTurnSchema,
});

export type ReplyDraftRequest = z.output<typeof replyDraftRequestSchema>;

type ReplyDraftResponseSchema = z.ZodObject<{
  missing: z.ZodNullable<z.ZodString>;
}>;

export const replyDraftResponseSchema: ReplyDraftResponseSchema = z.object({
  /** What the request asked for and the draft leaves out; null when nothing. */
  missing: z.string().min(1).nullable(),
});

/**
 * Ask, before a reply is saved or shown, whether it delivers what was asked.
 * Read-only: an answer may improve the reply, but never records an outcome.
 */
export const replyDraftContract: BusContract<
  ReplyDraftRequestSchema,
  ReplyDraftResponseSchema,
  "collect"
> = defineBusContract({
  channel: "agent:reply-draft:check",
  request: replyDraftRequestSchema,
  response: replyDraftResponseSchema,
  delivery: "collect",
});
