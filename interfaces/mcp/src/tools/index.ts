import type {
  ToolResponse,
  InterfaceRuntime,
  ChatContext,
  Tool,
} from "@brains/sdk/internal/interface-runtime";
import { randomUUID } from "node:crypto";
import { actorRefKey } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** What the tools ask: the brain's agent, a turn and the answer to an approval. */
export interface MCPToolHost {
  readonly agent: Pick<
    InterfaceRuntime["agent"],
    "chat" | "confirmPendingAction"
  >;
}
import { agentResponseToToolResponse } from "./agent-response-adapter";
import { sha256Hex } from "@brains/utils/hash";

const chatInputSchema = z.object({
  message: z.string().min(1),
  conversationId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Use data.conversationId from a reply or args.conversationId from a confirmation request. Omit it to start a new conversation.",
    ),
});

const conversationReply = z.object({
  text: z.string(),
  conversationId: z.string(),
  approvalState: z.enum(["approved", "cancelled"]).optional(),
  readYourWrites: z
    .array(
      z.object({
        toolName: z.string(),
        entityType: z.string().optional(),
        entityId: z.string().optional(),
        jobId: z.string().optional(),
      }),
    )
    .optional(),
});

const confirmInputSchema = z.object({
  approvalId: z.string().min(1),
  confirmed: z.boolean(),
  conversationId: z
    .string()
    .min(1)
    .describe("Exact conversation handle returned by the chat confirmation."),
});

interface MCPConversationRef {
  /** Opaque handle returned to the MCP caller and reused on follow-ups. */
  handle: string;
  /** Subject-scoped id used by the brain conversation service. */
  internalId: string;
}

function getConversationRef(
  input: { conversationId?: string | undefined },
  actorKey: string,
  contextConversationId?: string,
  channelId?: string,
): MCPConversationRef {
  const handle =
    input.conversationId ??
    contextConversationId ??
    channelId ??
    `conversation-${randomUUID()}`;
  const subjectScope = sha256Hex(actorKey).slice(0, 16);
  return {
    handle,
    internalId: `mcp:${subjectScope}:${handle}`,
  };
}

function getChatContext(
  toolContext: Parameters<Tool["handler"]>[1],
): ChatContext {
  return {
    userPermissionLevel: toolContext.userPermissionLevel ?? "public",
    // A person's own token: the answer goes back to them alone.
    ...(toolContext.actor.kind === "user" && { onlyAskerReads: true }),
    isAnchor: toolContext.isAnchor ?? false,
    interfaceType: "mcp",
    ...(toolContext.channelId ? { channelId: toolContext.channelId } : {}),
    ...(toolContext.channelName
      ? { channelName: toolContext.channelName }
      : {}),
    actor: {
      identity: toolContext.actor,
      interfaceType: "mcp",
      role: "user",
      ...(toolContext.displayName
        ? { displayName: toolContext.displayName }
        : {}),
    },
  };
}

/**
 * Create MCP interface tools.
 *
 * The MCP interface owns the conversational adapters that route basic-mode
 * reads, mutations, and reasoned requests through the brain agent. Debug mode
 * may separately expose raw system tools to Admin operators.
 */
export function createMCPTools(context: MCPToolHost): Tool[] {
  return [
    {
      name: "chat",
      description:
        "Talk to the brain for any request, including searching or retrieving content, reasoning across content, and creating, updating, or deleting content.",
      inputSchema: chatInputSchema.shape,
      outputSchema: conversationReply,
      visibility: "public",
      sideEffects: "writes",
      agentTool: false,
      directMcpExposure: "basic",
      handler: async (rawInput, toolContext): Promise<ToolResponse> => {
        const input = chatInputSchema.parse(rawInput);
        const conversation = getConversationRef(
          input,
          actorRefKey(toolContext.actor),
          toolContext.conversationId,
          toolContext.channelId,
        );
        const chatContext = getChatContext(toolContext);
        const response = toolContext.signal
          ? await context.agent.chat(
              input.message,
              conversation.internalId,
              chatContext,
              toolContext.signal,
            )
          : await context.agent.chat(
              input.message,
              conversation.internalId,
              chatContext,
            );

        return agentResponseToToolResponse(response, {
          conversationId: conversation.handle,
        });
      },
    },
    {
      name: "confirm",
      description:
        "For needsConfirmation, show the user the summary and preview of each request, including additionalConfirmations. Call once per decision with that request's args.approvalId, args.conversationId and the user's confirmed boolean.",
      inputSchema: confirmInputSchema.shape,
      outputSchema: conversationReply,
      visibility: "public",
      sideEffects: "writes",
      agentTool: false,
      directMcpExposure: "basic",
      handler: async (rawInput, toolContext): Promise<ToolResponse> => {
        const input = confirmInputSchema.parse(rawInput);
        const conversation = getConversationRef(
          input,
          actorRefKey(toolContext.actor),
          toolContext.conversationId,
          toolContext.channelId,
        );
        const chatContext = getChatContext(toolContext);
        const response = toolContext.signal
          ? await context.agent.confirmPendingAction(
              conversation.internalId,
              input.confirmed,
              input.approvalId,
              chatContext,
              toolContext.signal,
            )
          : await context.agent.confirmPendingAction(
              conversation.internalId,
              input.confirmed,
              input.approvalId,
              chatContext,
            );

        return agentResponseToToolResponse(response, {
          conversationId: conversation.handle,
          approvalId: input.approvalId,
        });
      },
    },
  ];
}
