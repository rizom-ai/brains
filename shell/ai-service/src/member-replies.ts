/**
 * The reply a member gets, and what it leaves in the conversation: an answer
 * with its sources and turn facts, or the approvals it waits for.
 */

import type { AgentContextItem } from "@brains/contracts";
import { isPeerMessageTool } from "@brains/contracts/chat";
import { groupRecordsOf } from "@brains/conversation-service";
import { isRecord } from "@brains/utils/is-record";
import type { Logger } from "@brains/utils/logger";
import { fetchAgentContext } from "./agent-context-fetch";
import {
  buildToolErrorFallback,
  buildToolResultPromptFallback,
} from "./agent-results";
import type {
  AgentConfig,
  AgentResponse,
  StructuredChatCard,
} from "./agent-types";
import { answerLevelOf } from "./answer-level";
import { buildSourcesCardFromContextItems } from "./answer-sources";
import { composeConfirmationReply } from "./confirmation-reply";
import {
  buildAgentContactCandidates,
  buildEntityMemoryRefs,
} from "./entity-memory-refs";
import { aiProviderDeclinedMessage } from "./errors";
import { toTokenUsage } from "./generation-options";
import { isPeerReviewer } from "./peer-reviewer";
import { groupRecordsRead } from "./shared-place";
import type { TurnMessageRecorder } from "./turn-message-recorder";
import {
  assistantTurnOf,
  type AdmittedTurn,
  type ExtractedToolResults,
  type GenerateResult,
  type PreparedTurn,
} from "./turn-stages";

export interface MemberRepliesDeps {
  logger: Logger;
  agentContextProvider: AgentConfig["agentContextProvider"];
}

/** Bind the choice to the server's pending action, not the model's input or a later client response. */
function offerPlaybookSave(
  pending: ExtractedToolResults["pendingConfirmations"],
  cards: StructuredChatCard[],
  items: AgentContextItem[] | undefined,
): void {
  const offers = (items ?? []).flatMap((item) =>
    item.source === "active-playbook" && item.writeApproval
      ? [item.writeApproval]
      : [],
  );
  for (const action of pending) {
    const args = action.args;
    if (!isRecord(args)) continue;
    const [offer, another] = offers.filter(({ targets }) =>
      targets.some(
        (target) =>
          target.toolName === action.toolName &&
          target.entityType === args["entityType"] &&
          (!target.id || target.id === args["id"]),
      ),
    );
    // One button cannot stand for two guides: then the save is only a save.
    if (!offer || another) continue;
    const card = cards.find(
      (item) => item.kind === "tool-approval" && item.id === action.id,
    );
    if (card?.kind !== "tool-approval" || card.state !== "approval-requested")
      continue;
    action.playbookStep = offer.step;
    action.playbookLabel = card.playbookLabel = offer.label;
  }
}

export class MemberReplies {
  private readonly deps: MemberRepliesDeps;
  private readonly messages: TurnMessageRecorder;

  constructor(deps: MemberRepliesDeps, messages: TurnMessageRecorder) {
    this.deps = deps;
    this.messages = messages;
  }

  public async recordMemberResponse(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
    result: GenerateResult,
    {
      toolResults,
      pendingConfirmations,
      totalToolCalls,
      cards,
    }: ExtractedToolResults,
  ): Promise<AgentResponse> {
    const { conversationId, channelId, channelName, userPermissionLevel } =
      turn.input;
    // The SDK sees an identity, not the transport's role and bot flag. Never
    // persist or queue a review that its original speaker cannot resolve.
    const blockedPeer =
      pendingConfirmations.some(({ toolName }) =>
        isPeerMessageTool(toolName),
      ) &&
      (!isPeerReviewer(turn.input.actor) ||
        turn.input.actor?.interfaceType !== turn.input.interfaceType);
    if (blockedPeer) {
      pendingConfirmations = pendingConfirmations.filter(
        ({ toolName }) => !isPeerMessageTool(toolName),
      );
      cards = cards.filter(
        (card) =>
          card.kind !== "tool-approval" || !isPeerMessageTool(card.toolName),
      );
    }
    const awaitingConfirmation = pendingConfirmations.length > 0;
    if (awaitingConfirmation && userPermissionLevel === "admin") {
      // A guide may have started or advanced in this very turn.
      const items = toolResults.some(
        (result) => result.toolName === "playbook_manage",
      )
        ? await fetchAgentContext(this.deps, {
            conversationId,
            channelId,
            channelName,
            userPermissionLevel,
            interfaceType: turn.input.interfaceType,
            message: turn.input.message,
          })
        : prepared.contextItems;
      offerPlaybookSave(pendingConfirmations, cards, items);
    }
    const sourcesCard = buildSourcesCardFromContextItems(prepared.contextItems);
    const responseCards = sourcesCard ? [...cards, sourcesCard] : cards;

    const answer = blockedPeer
      ? "Nothing sent. A personal account is required to review peer messages."
      : result.text;
    const responseText = awaitingConfirmation
      ? composeConfirmationReply(answer, pendingConfirmations)
      : answer.trim().length > 0
        ? answer
        : (buildToolResultPromptFallback(toolResults) ??
          buildToolErrorFallback(toolResults) ??
          result.text);
    // Only a completed reply carries turn facts; a reply awaiting
    // confirmation has not done what it proposes.
    const turnFacts = awaitingConfirmation
      ? {}
      : {
          entityMemoryRefs: buildEntityMemoryRefs(toolResults),
          agentContactCandidates: buildAgentContactCandidates(toolResults),
          assistantTurn: assistantTurnOf(turn, toolResults),
        };

    // An answer that builds on an earlier one stays with that one's groups.
    const groupRecords = groupRecordsRead(
      turn.input.groupReads,
      prepared.history.flatMap(groupRecordsOf),
    );

    // Save assistant response. When a tool requires confirmation, do not save
    // potentially misleading model completion text (e.g. "Deleted.") before
    // the action has actually been confirmed and executed.
    //
    // Store structured refs for entities this turn created/updated so their IDs
    // stay addressable next turn. These refs are injected into model history
    // from metadata only; visible assistant content stays clean.
    if (responseText.trim())
      await this.messages.saveAssistantMessage({
        conversationId,
        content: responseText,
        channelId,
        channelName,
        userPermissionLevel,
        sharedPlace: turn.input.sharedPlace,
        cards: responseCards,
        groupRecordsOf: groupRecords,
        // Only an admin's private answer can hold more than the team may see.
        ...(userPermissionLevel === "admin" && {
          answerLevel: answerLevelOf({
            steps: result.steps,
            contextItems: prepared.contextItems,
            history: prepared.history,
            attachments: prepared.effectiveAttachments,
          }),
        }),
        ...turnFacts,
      });

    this.deps.logger.debug("Chat completed", {
      conversationId,
      responseLength: responseText.length,
      toolCalls: totalToolCalls,
      stepCount: result.steps.length,
      usage: result.usage,
    });

    return {
      text: responseText,
      ...(result.declined && { error: aiProviderDeclinedMessage }),
      toolResults,
      ...(responseCards.length > 0 ? { cards: responseCards } : {}),
      usage: toTokenUsage(result.usage),
      ...(awaitingConfirmation ? { pendingConfirmations } : {}),
    };
  }
}
