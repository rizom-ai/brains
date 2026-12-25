import type { ChatContext } from "./agent-types";
import type { BrainCallOptions } from "./brain-agent";

/**
 * Assemble per-call agent options from typed runtime context only.
 * Natural-language routing belongs in the model's typed tool arguments, not in
 * host-side message-text heuristics.
 */
export function buildBrainCallOptions(params: {
  hasAccessibleUploads: boolean;
  userText?: string;
  precedingMessage?: string | undefined;
  guestExecution?: ChatContext["guestExecution"];
  guestScreening?: ChatContext["guestScreening"];
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  sharedPlace?: BrainCallOptions["sharedPlace"];
  groupReads?: BrainCallOptions["groupReads"];
  isAnchor?: boolean;
  conversationId: string;
  channelId: string | undefined;
  channelName: string;
  interfaceType: string;
  interfaceId?: string | undefined;
  actor?: ChatContext["actor"];
  agentContextInstructions?: string;
  hasPriorResponseCandidate?: boolean;
}): BrainCallOptions {
  return {
    userPermissionLevel: params.userPermissionLevel,
    ...(params.userText && { userText: params.userText }),
    ...(params.precedingMessage && {
      precedingMessage: params.precedingMessage,
    }),
    ...(params.sharedPlace ? { sharedPlace: params.sharedPlace } : {}),
    ...(params.groupReads ? { groupReads: params.groupReads } : {}),
    ...(params.isAnchor !== undefined ? { isAnchor: params.isAnchor } : {}),
    conversationId: params.conversationId,
    ...(params.channelId ? { channelId: params.channelId } : {}),
    channelName: params.channelName,
    interfaceType: params.interfaceType,
    ...(params.interfaceId ? { interfaceId: params.interfaceId } : {}),
    ...(params.guestExecution ? { guestExecution: params.guestExecution } : {}),
    ...(params.guestScreening ? { guestScreening: params.guestScreening } : {}),
    ...(params.actor
      ? {
          actor: params.actor.identity,
          ...(params.actor.displayName
            ? { displayName: params.actor.displayName }
            : {}),
        }
      : {}),
    ...(params.hasAccessibleUploads
      ? {
          enableCreateUpload: true,
          enableCreateTransform: true,
        }
      : {}),
    ...(params.hasPriorResponseCandidate !== undefined
      ? { hasPriorResponseCandidate: params.hasPriorResponseCandidate }
      : {}),
    ...(params.agentContextInstructions
      ? { agentContextInstructions: params.agentContextInstructions }
      : {}),
  };
}
