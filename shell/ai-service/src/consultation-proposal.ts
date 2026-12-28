import { runToolAtPlaceLevel, type IMCPService } from "@brains/mcp-service";
import { emptyUsage, type ProcessMessageInput } from "./agent-machine";
import { confirmationFrom } from "./agent-results";
import type { AgentResponse } from "./agent-types";
import { isPeerReviewer } from "./peer-reviewer";
import type {
  AgentConversationStore,
  TurnMessageRecorder,
} from "./turn-message-recorder";

export interface ConsultationProposalDeps {
  mcpService: IMCPService;
  conversationService: AgentConversationStore;
}

/** An explicit account request, never a guest tool or a general member
 * turn. No model, private context, history, attachments or extra tools.
 * Leave dispatch to the ordinary requester-bound confirmation machine. */
export async function proposeConsultation(
  deps: ConsultationProposalDeps,
  messages: TurnMessageRecorder,
  input: ProcessMessageInput,
  signal?: AbortSignal,
): Promise<AgentResponse> {
  const {
    actor,
    interfaceType,
    conversationId,
    channelId,
    channelName,
    interfaceId,
  } = input;
  if (
    !actor ||
    !isPeerReviewer(actor) ||
    actor.identity.kind !== "user" ||
    actor.interfaceType !== interfaceType ||
    input.userPermissionLevel !== "public" ||
    input.isAnchor ||
    input.sharedPlace ||
    input.source ||
    input.attachments.length ||
    input.guestExecution ||
    !interfaceId ||
    channelId !== conversationId
  )
    throw new Error("Account review required");
  const tool = deps.mcpService
    .listAgentToolsForPermissionLevel("public")
    .find(({ tool }) => tool.name === "network_ask")?.tool;
  if (!tool || (tool.isAvailable && !(await tool.isAvailable("public"))))
    return { text: "Network unavailable.", usage: emptyUsage };
  signal?.throwIfAborted();
  const args = { question: input.message };
  const output = await runToolAtPlaceLevel(tool, args, {
    interfaceType,
    interfaceId,
    conversationId,
    channelId,
    channelName,
    actor: actor.identity,
    isAnchor: false,
    userPermissionLevel: "public",
    peerMessageReview: true,
    ...(signal && { signal }),
  });
  const requested = confirmationFrom({
    args,
    toolResult: {
      toolCallId: crypto.randomUUID(),
      toolName: tool.name,
      output,
    },
  });
  if (requested?.confirmation.toolName !== "network_ask")
    return { text: "Network unavailable.", usage: emptyUsage };
  await deps.conversationService.addMessage({
    conversationId,
    role: "user",
    content: input.message,
    ...(await messages.memberMessageMetadata({
      actor,
      source: null,
      userPermissionLevel: "public",
    })),
  });
  const text = "Review the message and recipients before sending.";
  await messages.saveAssistantMessage({
    conversationId,
    channelId,
    channelName,
    content: text,
    userPermissionLevel: "public",
    cards: [requested.card],
  });
  return {
    text,
    usage: emptyUsage,
    pendingConfirmations: [requested.confirmation],
    cards: [requested.card],
  };
}
