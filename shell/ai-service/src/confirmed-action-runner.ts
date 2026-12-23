/**
 * The execution of a confirmed approval-gated action: the tool runs for the
 * caller who asked, its outcome is recorded whether or not anyone waits for
 * it, and a successful run may get a short follow-up reply. A cancelled
 * action's reply is recorded here too.
 */

import { guestInterfaceType, isPeerMessageTool } from "@brains/contracts/chat";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { emptyUsage } from "./agent-machine";
import {
  runToolAtPlaceLevel,
  type IMCPService,
  type ToolContext,
} from "@brains/mcp-service";
import type {
  AgentConfig,
  AgentResponse,
  BrainAgent,
  ChatContext,
} from "./agent-types";
import type { ExecuteActionInput } from "./agent-machine";
import { buildAsyncGenerationFallback } from "./attachment-intake";
import {
  buildAgentContextInstructions,
  buildModelMessages,
  filterConversationHistoryForPermission,
} from "./conversation-messages";
import { extractToolResults } from "./agent-results";
import {
  buildAgentContactCandidates,
  buildEntityMemoryRefs,
} from "./entity-memory-refs";
import { buildConfirmedActionResult } from "./confirmed-action";
import { composeConfirmationReply } from "./confirmation-reply";
import { toTokenUsage } from "./generation-options";
import type { SharedPlace } from "./shared-place";
import { fetchAgentContext } from "./agent-context-fetch";
import type {
  AgentConversationStore,
  TurnMessageRecorder,
} from "./turn-message-recorder";

export interface ConfirmedActionRunnerDeps {
  logger: Logger;
  conversationService: AgentConversationStore;
  mcpService: IMCPService;
  getAgent: (interfaceType: string) => BrainAgent;
  agentContextProvider: AgentConfig["agentContextProvider"];
  entityLinks: AgentConfig["entityLinks"];
}

interface PostConfirmationFollowUpParams {
  playbookStep?: string | undefined;
  conversationId: string;
  resultText: string;
  interfaceType: string;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  sharedPlace: SharedPlace | undefined;
  isAnchor: boolean;
  signal: AbortSignal | undefined;
}

export class ConfirmedActionRunner {
  private readonly deps: ConfirmedActionRunnerDeps;
  private readonly messages: TurnMessageRecorder;

  constructor(deps: ConfirmedActionRunnerDeps, messages: TurnMessageRecorder) {
    this.deps = deps;
    this.messages = messages;
  }

  public async persistCancelledAction(
    conversationId: string,
    response: AgentResponse,
    context: {
      channelId: string | undefined;
      channelName: string | undefined;
      userPermissionLevel: ChatContext["userPermissionLevel"];
    },
  ): Promise<void> {
    const channelName =
      context.channelName ?? context.channelId ?? conversationId;
    await this.messages.saveAssistantMessage({
      conversationId,
      content: response.text,
      channelId: context.channelId,
      channelName,
      userPermissionLevel: context.userPermissionLevel ?? "public",
      cards: response.cards ?? [],
    });
  }

  public async executeConfirmedAction(
    input: ExecuteActionInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    if (input.interfaceType === guestInterfaceType)
      throw new Error("Guest execution denied");
    const {
      conversationId,
      pendingConfirmation,
      interfaceType,
      interfaceId,
      channelId,
      channelName,
      userPermissionLevel,
      sharedPlace,
      isAnchor,
      actor,
    } = input;
    const attributedActor = await this.messages.enrichActor(actor);

    const tools = this.deps.mcpService.listAgentToolsForPermissionLevel(
      userPermissionLevel,
      sharedPlace?.actorPermissionLevel,
    );
    const tool = tools.find(
      (t) => t.tool.name === pendingConfirmation.toolName,
    );

    const peer = isPeerMessageTool(pendingConfirmation.toolName);
    let result: unknown;
    if (!tool) {
      result = {
        success: false,
        error: `Tool '${pendingConfirmation.toolName}' not found.`,
      };
    } else {
      const context: ToolContext = {
        interfaceType,
        ...(interfaceId ? { interfaceId } : {}),
        actor:
          attributedActor?.identity ??
          this.messages.getAssistantActor().identity,
        ...(attributedActor?.displayName
          ? { displayName: attributedActor.displayName }
          : {}),
        conversationId,
        ...(channelId ? { channelId } : {}),
        channelName,
        userPermissionLevel,
        ...(sharedPlace && {
          actorPermissionLevel: sharedPlace.actorPermissionLevel,
        }),
        ...(pendingConfirmation.playbookStep
          ? { playbookStep: pendingConfirmation.playbookStep }
          : {}),
        // The confirmed run acts for the same caller the request did.
        isAnchor,
        ...(signal ? { signal } : {}),
      };

      // A disconnect may prevent dispatch. Once dispatched, the outcome must
      // reach conversation history even if nobody is waiting for the reply.
      signal?.throwIfAborted();
      try {
        result = await runToolAtPlaceLevel(
          tool.tool,
          pendingConfirmation.args,
          context,
        );
      } catch (error) {
        result = {
          success: false,
          error: peer
            ? "No reply received. Delivery couldn't be verified."
            : getErrorMessage(error),
        };
      }
    }
    const outcome = buildConfirmedActionResult(pendingConfirmation, result);
    const failed = outcome.cards.some(
      (card) => card.kind === "tool-approval" && card.state === "output-error",
    );
    // A peer reply is already an answer. Don't interpolate it into a
    // follow-up prompt or invite the model to send a second message.
    const saveOnly =
      pendingConfirmation.playbookLabel && !pendingConfirmation.playbookStep;
    const response =
      failed || peer || saveOnly || signal?.aborted
        ? undefined
        : await this.followUpAfterConfirmedAction({
            conversationId,
            toolName: pendingConfirmation.toolName,
            playbookStep: pendingConfirmation.playbookStep,
            resultText: outcome.resultText,
            interfaceType,
            channelId,
            channelName,
            userPermissionLevel,
            sharedPlace,
            isAnchor,
            signal,
          });
    const fallbackText = buildAsyncGenerationFallback(
      pendingConfirmation.toolName,
      result,
    );
    const confirmationFollowUp = response?.text.trim();
    const responseText = confirmationFollowUp
      ? `${outcome.resultText}\n\n${confirmationFollowUp}`
      : fallbackText
        ? `${outcome.resultText}\n\n${fallbackText}`
        : outcome.resultText;
    const cards = [...outcome.cards, ...(response?.cards ?? [])];
    const toolResults = [outcome.toolResult, ...(response?.toolResults ?? [])];
    const followUpEntityMemoryRefs = response
      ? buildEntityMemoryRefs(response.toolResults ?? [])
      : [];
    const entityMemoryRefs = [
      ...outcome.entityMemoryRefs,
      ...followUpEntityMemoryRefs,
    ];

    await this.messages.saveAssistantMessage({
      conversationId,
      content: responseText,
      channelId,
      channelName,
      userPermissionLevel,
      sharedPlace,
      cards,
      entityMemoryRefs,
      ...(peer &&
        !failed && {
          agentContactCandidates: buildAgentContactCandidates(toolResults),
        }),
    });

    return {
      text: responseText,
      ...(confirmationFollowUp ? { confirmationFollowUp } : {}),
      toolResults,
      cards,
      ...(response?.pendingConfirmations
        ? { pendingConfirmations: response.pendingConfirmations }
        : {}),
      usage: response?.usage ?? {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      },
    };
  }

  /**
   * The follow-up reply to an action that already ran and succeeded. A reply
   * that fails leaves the turn with the action's own success result instead
   * of reporting the action as failed. The caller can stop this reply, not
   * the recording of the action that already finished.
   */
  private async followUpAfterConfirmedAction(
    params: PostConfirmationFollowUpParams & { toolName: string },
  ): Promise<AgentResponse | undefined> {
    try {
      return await this.generatePostConfirmationFollowUp(params);
    } catch (error) {
      if (params.signal?.aborted) return undefined;
      this.deps.logger.warn("Follow-up reply after confirmed action failed", {
        conversationId: params.conversationId,
        toolName: params.toolName,
        error: getErrorMessage(error),
      });
      return undefined;
    }
  }

  private async generatePostConfirmationFollowUp(
    params: PostConfirmationFollowUpParams,
  ): Promise<AgentResponse | undefined> {
    params.signal?.throwIfAborted();
    if (!this.deps.agentContextProvider) return undefined;

    // The receipt is already shown. This is a handoff, not a new user turn:
    // the next user message gets the ordinary tools and execution context.
    const followUpPrompt = `The approved action succeeded. The user will see this receipt: ${params.resultText}
Do not repeat the receipt. Write just one short question offering concrete options for the guide's immediate next step. Leave all further work for the user's next message.
For a successful save, use the saved item as the starting point. Never ask the user to paste, upload, save or confirm it again. Do not discuss tools or access, or claim that an unattempted action succeeded or failed.`;
    const contextItems = await fetchAgentContext(this.deps, {
      phase: "confirmation",
      conversationId: params.conversationId,
      message: followUpPrompt,
      interfaceType: params.interfaceType,
      channelId: params.channelId,
      channelName: params.channelName,
      userPermissionLevel: params.userPermissionLevel,
    });
    params.signal?.throwIfAborted();
    const receipt = contextItems?.find(
      (item) =>
        item.source === "playbook-receipt" && item.id === params.playbookStep,
    );
    if (receipt) return { text: receipt.content, usage: emptyUsage };
    // A memory match is not a request for another turn. Without an explicit
    // handoff, the successful action's receipt is the complete reply.
    const handoff = contextItems?.filter(
      (item) => item.source === "active-playbook",
    );
    if (!handoff?.length) return undefined;

    const storedHistoryMessages =
      await this.deps.conversationService.getMessages(params.conversationId, {
        limit: 50,
      });
    const historyMessages = filterConversationHistoryForPermission(
      storedHistoryMessages,
      params.userPermissionLevel,
      params.sharedPlace?.groupId,
    );
    const messages = buildModelMessages(historyMessages, followUpPrompt);
    const agentContextInstructions = buildAgentContextInstructions(handoff);
    const result = await this.deps.getAgent(params.interfaceType).generate({
      messages,
      options: {
        userPermissionLevel: params.userPermissionLevel,
        ...(params.sharedPlace && { sharedPlace: params.sharedPlace }),
        isAnchor: params.isAnchor,
        conversationId: params.conversationId,
        ...(params.channelId ? { channelId: params.channelId } : {}),
        channelName: params.channelName,
        interfaceType: params.interfaceType,
        ...(agentContextInstructions ? { agentContextInstructions } : {}),
        disableTools: true,
      },
      ...(params.signal ? { abortSignal: params.signal } : {}),
    });
    params.signal?.throwIfAborted();

    const { toolResults, pendingConfirmations, cards } = extractToolResults(
      result.steps,
      result.text,
      this.deps.entityLinks,
    );
    return {
      text:
        pendingConfirmations.length > 0
          ? composeConfirmationReply(result.text, pendingConfirmations)
          : result.text,
      toolResults,
      ...(cards.length > 0 ? { cards } : {}),
      ...(pendingConfirmations.length > 0 ? { pendingConfirmations } : {}),
      usage: toTokenUsage(result.usage),
    };
  }
}
