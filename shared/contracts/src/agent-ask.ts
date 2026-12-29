import { z } from "@brains/utils/zod";
import { AgentResponseSchema } from "./agent-response";
import { defineBusContract, type BusContract } from "./bus-contract";

type AskerSchema = z.ZodObject<{
  userId: z.ZodString;
  personId: z.ZodString;
  displayName: z.ZodString;
  permissionLevel: z.ZodEnum<{
    admin: "admin";
    trusted: "trusted";
    public: "public";
  }>;
  isAnchor: z.ZodBoolean;
  canonicalId: z.ZodOptional<z.ZodString>;
}>;

/** Who is asking, as the way in authenticated them. */
export const askerSchema: AskerSchema = z.object({
  userId: z.string().min(1),
  personId: z.string().min(1),
  displayName: z.string(),
  permissionLevel: z.enum(["admin", "trusted", "public"]),
  isAnchor: z.boolean(),
  canonicalId: z.string().min(1).optional(),
});

export type Asker = z.output<AskerSchema>;

type AskedEntrySchema = z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  title: z.ZodString;
  content: z.ZodString;
}>;

/** The longest conversation or approval id a turn names. */
export const ASK_ID_MAX_LENGTH = 200;

/** The longest text of an open entry handed to a turn. */
export const ASKED_ENTRY_MAX_LENGTH = 100_000;

/**
 * The entry the person has open, as they may read it: read by the way in,
 * at their scope, so the turn is about what they see.
 */
export const askedEntrySchema: AskedEntrySchema = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  title: z.string(),
  content: z.string().max(ASKED_ENTRY_MAX_LENGTH),
});

export type AskedEntry = z.output<AskedEntrySchema>;

type AgentAskRequestSchema = z.ZodObject<{
  asker: AskerSchema;
  /** The way in, named as conversations name their interface. */
  interfaceType: z.ZodString;
  channelName: z.ZodString;
  question: z.ZodString;
  conversationId: z.ZodOptional<z.ZodString>;
  entry: z.ZodOptional<AskedEntrySchema>;
}>;

/**
 * One turn with the brain's agent for a person who reached the brain some
 * way that holds no agent of its own, such as their notes app through the
 * drive. The interface that holds the agent runs it as that person, in the
 * conversation named or a new one, and answers with what the agent said.
 * What the agent would change waits for their approval, as in any chat.
 */
export const agentAskRequestSchema: AgentAskRequestSchema = z.object({
  asker: askerSchema,
  interfaceType: z.string().min(1),
  channelName: z.string().min(1),
  question: z.string().min(1).max(8_000),
  /** The conversation to continue; a new one when absent. */
  conversationId: z.string().min(1).max(ASK_ID_MAX_LENGTH).optional(),
  entry: askedEntrySchema.optional(),
});

export type AgentAskRequest = z.output<AgentAskRequestSchema>;

type AgentAskResponseSchema = z.ZodObject<{
  conversationId: z.ZodString;
  response: typeof AgentResponseSchema;
}>;

export const agentAskResponseSchema: AgentAskResponseSchema = z.object({
  /** The conversation the turn was in, to name for the next one. */
  conversationId: z.string().min(1),
  response: AgentResponseSchema,
});

export type AgentAskResponse = z.output<AgentAskResponseSchema>;

export const agentAskContract: BusContract<
  AgentAskRequestSchema,
  AgentAskResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent:ask",
  request: agentAskRequestSchema,
  response: agentAskResponseSchema,
  delivery: "request",
});

type AgentAskConfirmRequestSchema = z.ZodObject<{
  asker: AskerSchema;
  interfaceType: z.ZodString;
  channelName: z.ZodString;
  conversationId: z.ZodString;
  approvalId: z.ZodString;
  confirmed: z.ZodBoolean;
}>;

/** The person's yes or no to a change the agent is waiting to make. */
export const agentAskConfirmRequestSchema: AgentAskConfirmRequestSchema =
  z.object({
    asker: askerSchema,
    interfaceType: z.string().min(1),
    channelName: z.string().min(1),
    conversationId: z.string().min(1).max(ASK_ID_MAX_LENGTH),
    approvalId: z.string().min(1).max(ASK_ID_MAX_LENGTH),
    confirmed: z.boolean(),
  });

export type AgentAskConfirmRequest = z.output<AgentAskConfirmRequestSchema>;

type AgentAskConfirmResponseSchema = z.ZodObject<{
  response: typeof AgentResponseSchema;
}>;

export const agentAskConfirmResponseSchema: AgentAskConfirmResponseSchema =
  z.object({ response: AgentResponseSchema });

export const agentAskConfirmContract: BusContract<
  AgentAskConfirmRequestSchema,
  AgentAskConfirmResponseSchema,
  "request"
> = defineBusContract({
  channel: "agent:ask-confirm",
  request: agentAskConfirmRequestSchema,
  response: agentAskConfirmResponseSchema,
  delivery: "request",
});
