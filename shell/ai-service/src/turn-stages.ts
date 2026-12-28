/**
 * What a turn is at each stage: admitted, prepared for the model, answered.
 */

import type { AgentContextItem, AssistantTurn } from "@brains/contracts";
import type { GuestExecutionPolicy } from "@brains/contracts/chat";
import type {
  ConversationMessageActor,
  Message,
} from "@brains/conversation-service";
import type { ProcessMessageInput } from "./agent-machine";
import { buildTurnToolCalls, type extractToolResults } from "./agent-results";
import type { BrainAgent, ChatAttachment } from "./agent-types";
import type { filterLiveUploadRefs } from "./attachment-intake";
import type {
  buildAgentContextInstructions,
  buildModelMessages,
} from "./conversation-messages";
import { buildRetrievedEntityRefs } from "./entity-memory-refs";

/** A turn that passed admission: who is asking, and under which limits. */
export interface AdmittedTurn {
  input: ProcessMessageInput;
  guest: boolean;
  guestExecution: GuestExecutionPolicy | undefined;
  /** The caller, canonically attributed; always null for a guest. */
  attributedActor: ConversationMessageActor | null;
  /** When the turn was admitted, before any of its tools ran. */
  startedAt: string;
}

/** What the model is given for a turn, and what the response needs back. */
export interface PreparedTurn {
  effectiveMessage: string;
  effectiveAttachments: ChatAttachment[];
  uploadRefs: Awaited<ReturnType<typeof filterLiveUploadRefs>>;
  hasPriorResponseCandidate: boolean;
  contextItems: AgentContextItem[] | undefined;
  messages: ReturnType<typeof buildModelMessages>;
  agentContextInstructions: ReturnType<typeof buildAgentContextInstructions>;
  /** The earlier messages the model is given. */
  history: Message[];
}

export type GenerateResult = Awaited<ReturnType<BrainAgent["generate"]>>;
export type ExtractedToolResults = ReturnType<typeof extractToolResults>;

export function assistantTurnOf(
  turn: AdmittedTurn,
  toolResults: ExtractedToolResults["toolResults"],
): AssistantTurn {
  return {
    startedAt: turn.startedAt,
    retrieved: buildRetrievedEntityRefs(toolResults),
    toolCalls: buildTurnToolCalls(toolResults),
  };
}
