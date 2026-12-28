/**
 * How a turn starts: the checks it passes before anything is written, its
 * conversation and the caller it is attributed to, and the question it leaves.
 */

import { guestInterfaceType } from "@brains/contracts/chat";
import type { ProcessMessageInput } from "./agent-machine";
import type { ChatAttachment } from "./agent-types";
import {
  assertGuestPermission,
  requireGuestExecutionPolicy,
} from "./guest-execution";
import {
  guestMessageMetadata,
  type AgentConversationStore,
  type TurnMessageRecorder,
} from "./turn-message-recorder";
import type { AdmittedTurn } from "./turn-stages";

export interface TurnAdmissionDeps {
  conversationService: AgentConversationStore;
}

export class TurnAdmission {
  private readonly deps: TurnAdmissionDeps;
  private readonly messages: TurnMessageRecorder;

  constructor(deps: TurnAdmissionDeps, messages: TurnMessageRecorder) {
    this.deps = deps;
    this.messages = messages;
  }

  /**
   * Every check a turn passes before anything is written. A guest turn is
   * held to its execution limits, arrives in a conversation its admission
   * created, and carries no actor, source or attachments; other turns get
   * their conversation opened and their actor attributed.
   */
  public async admitTurn(input: ProcessMessageInput): Promise<AdmittedTurn> {
    const {
      conversationId,
      message,
      interfaceType,
      channelId,
      channelName,
      actor,
      source,
      attachments,
    } = input;
    const startedAt = new Date().toISOString();
    const guest = interfaceType === guestInterfaceType;
    assertGuestPermission(input);
    const guestExecution = requireGuestExecutionPolicy(input);
    if (
      guestExecution &&
      (!message.trim() ||
        message.length > guestExecution.limits.messageCharacters)
    )
      throw new Error("Guest input limit exceeded");
    if (guest) {
      if (actor || source || attachments.length)
        throw new Error("Guest execution denied");
      const stored =
        await this.deps.conversationService.getConversation(conversationId);
      if (stored?.interfaceType !== guestInterfaceType || stored.personId) {
        throw new Error("Guest conversation unavailable");
      }
    }
    const attributedActor = guest
      ? null
      : await this.messages.enrichActor(actor);

    // Ensure conversation exists. Conversation-service currently requires a
    // channelId for storage compatibility; do not reuse this fallback for tool
    // provenance, where absent channelId must remain absent.
    const storageChannelId = channelId ?? conversationId;
    // Guest admission must pre-create ownership. Never recreate a deleted guest.
    if (!guest)
      await this.deps.conversationService.startConversation({
        sessionId: conversationId,
        interfaceType,
        channelId: storageChannelId,
        metadata: {
          channelName,
          interfaceType,
          channelId: storageChannelId,
        },
      });
    return { input, guest, guestExecution, attributedActor, startedAt };
  }

  public async recordQuestion(
    turn: AdmittedTurn,
    message: string,
    attachments: ChatAttachment[],
  ): Promise<void> {
    const { conversationId, source, userPermissionLevel, sharedPlace } =
      turn.input;
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "user",
      content: message,
      ...(turn.guest
        ? guestMessageMetadata({})
        : await this.messages.memberMessageMetadata({
            actor: turn.attributedActor,
            source,
            userPermissionLevel,
            sharedPlace,
            attachments,
            actorAlreadyEnriched: true,
          })),
    });
  }
}
